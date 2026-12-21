/**
 * MOCK API — mirrors the planned Spring Boot REST endpoints (/api/v1/...) so pages can be
 * built and tested before the backend exists. Only used when VITE_USE_MOCK=true.
 * Each method's comment names the real endpoint it stands in for.
 */
import { tokenStorage } from "../services/tokenStorage";
import { aiService } from "../services/aiService";
import { computeBudget, offerTotal } from "../utils/budget";
import { buildMaterialPlan } from "../utils/materialPlan";
import { distanceKm } from "../utils/location";
import { PLATFORMS } from "../utils/ecommercePlatforms";
import { matchScore, sampleOffersFor } from "./ecommerce";
import { liveShopService } from "../services/liveShopService";
import { DEFAULT_LABOUR_RATE, INTERIOR_STYLES, COLOUR_PALETTES } from "../utils/constants";
import { MockApiError, delay, getDb, resetMockDb, saveDb, uid } from "./mockDb";

const now = () => new Date().toISOString();
const publicUser = ({ password, ...user }) => user;

function currentUser() {
  const token = tokenStorage.token;
  const id = token?.startsWith("mock.") ? token.slice(5) : null;
  const user = getDb().users.find((u) => u.id === id && u.active);
  if (!user) throw new MockApiError(401, "Your session has expired. Please sign in again.");
  return user;
}

function requireAdmin() {
  const user = currentUser();
  if (user.role !== "ADMIN") throw new MockApiError(403, "Administrator access required.");
  return user;
}

function ownedProject(id) {
  const user = currentUser();
  const project = getDb().projects.find((p) => p.id === id);
  if (!project || (project.ownerId !== user.id && user.role !== "ADMIN")) throw new MockApiError(404, "Project not found.");
  return project;
}

function logActivity(type, text, projectId) {
  const db = getDb();
  db.activity.unshift({ id: uid("a"), userId: currentUser().id, type, text, projectId, at: now() });
  db.activity = db.activity.slice(0, 50);
}

const category = (id) => getDb().categories.find((c) => c.id === id);
const supplier = (id) => getDb().suppliers.find((s) => s.id === id);

function productWithPricing(product) {
  const db = getDb();
  const offers = db.offers.filter((o) => o.productId === product.id && supplier(o.supplierId)?.active);
  const inStock = offers.filter((o) => o.stock > 0);
  const prices = (inStock.length ? inStock : offers).map((o) => o.unitPrice);
  return {
    ...product,
    category: category(product.categoryId)?.name,
    supplierCount: offers.length,
    inStock: inStock.length > 0,
    priceFrom: prices.length ? Math.min(...prices) : null,
    priceTo: prices.length ? Math.max(...prices) : null,
    lastUpdated: offers.map((o) => o.updatedAt).sort().at(-1) || null,
    sample: true,
  };
}

function budgetFor(projectId) {
  const db = getDb();
  const project = db.projects.find((p) => p.id === projectId);
  const settings = { labourRate: DEFAULT_LABOUR_RATE, additionalCharges: 0, ...db.budgetSettings[projectId] };
  const items = db.budgetItems
    .filter((i) => i.projectId === projectId)
    .map((item) => {
      const room = project.rooms.find((r) => r.id === item.roomId);
      if (item.online) {
        // Bought online (Shop Online): price snapshot taken when it was added.
        return {
          ...item,
          roomName: room?.name || "Whole project",
          productName: item.online.title,
          brand: item.online.platformName,
          unit: item.online.unit,
          category: item.online.category,
          unitPrice: item.online.price,
          deliveryCharge: item.online.deliveryCharge,
          supplierId: `online:${item.online.platformId}`, // one delivery charge per platform
          supplierName: item.online.platformName,
          offers: [],
        };
      }
      const product = db.products.find((p) => p.id === item.productId);
      const offer = db.offers.find((o) => o.id === item.offerId);
      const offers = db.offers
        .filter((o) => o.productId === item.productId && supplier(o.supplierId)?.active)
        .map((o) => ({ ...o, supplierName: supplier(o.supplierId).name, total: offerTotal(o, item.quantity) }));
      return {
        ...item,
        roomName: room?.name || "Whole project",
        productName: product.name,
        brand: product.brand,
        unit: product.unit,
        category: category(product.categoryId).name,
        unitPrice: offer.unitPrice,
        deliveryCharge: offer.deliveryCharge,
        supplierId: offer.supplierId,
        supplierName: supplier(offer.supplierId).name,
        offers,
      };
    });
  const totals = computeBudget(items, settings);
  items.forEach((item, i) => (item.amount = totals.lineTotals[i]));
  const selectedDesigns = db.designs.filter((d) => d.projectId === projectId && d.selected);
  return {
    project: { id: project.id, name: project.name, budget: project.budget, rooms: project.rooms },
    selectedDesigns,
    settings,
    items,
    totals,
    withinBudget: project.budget ? totals.total <= project.budget : null,
  };
}

function projectSummary(project) {
  const db = getDb();
  const designs = db.designs.filter((d) => d.projectId === project.id);
  return {
    ...project,
    roomCount: project.rooms.length,
    designCount: designs.length,
    selectedDesign: designs.find((d) => d.selected) || null,
    estimatedTotal: budgetFor(project.id).totals.total,
  };
}

/** Catalogue view used by the material planner: products with category names and supplier offers. */
function planCatalogue() {
  const db = getDb();
  return {
    product(id) {
      const product = db.products.find((p) => p.id === id);
      if (!product) return null;
      return {
        ...product,
        category: category(product.categoryId)?.name,
        offers: db.offers.filter((o) => o.productId === id).map((o) => ({ ...o, supplier: supplier(o.supplierId) })),
      };
    },
  };
}

/** Priced material plan for a design, using the room's current dimensions and the project's budget settings. */
function planFor(design) {
  const db = getDb();
  const project = db.projects.find((p) => p.id === design.projectId);
  const room = project?.rooms.find((r) => r.id === design.roomId);
  if (!room) return null;
  const settings = { labourRate: DEFAULT_LABOUR_RATE, ...db.budgetSettings[project.id], additionalCharges: 0 };
  return buildMaterialPlan(room, design, planCatalogue(), settings);
}

// Generation jobs: simulated (demo) or mirrored from the real AI server (remoteId set).
const jobs = new Map();

/** Maps an AI-server job update for the page and, once complete, saves the real images as designs. */
function applyRemote(job, remote) {
  const base = {
    id: job.id,
    status: remote.status,
    progress: remote.progress,
    error: remote.error,
    warning: remote.warning,
    live: true,
    model: remote.model,
    variants: (remote.variants || []).map((v) => ({ ...v, palette: job.request.palette })),
  };
  if (remote.status !== "COMPLETED") return { ...base, designs: [] };
  if (!job.saved) {
    const { request } = job;
    const project = ownedProject(request.projectId);
    const room = project.rooms.find((r) => r.id === request.roomId);
    job.designs = (remote.designs || []).map((d) => ({
      id: uid("d"),
      projectId: project.id,
      roomId: room.id,
      title: d.title,
      style: d.style,
      palette: request.palette,
      mode: request.mode,
      favourite: false,
      selected: false,
      demo: false,
      imageUrl: d.imageUrl,
      variant: d.variant,
      preferences: request.materials || [],
      source: `${remote.provider} ${remote.model}`,
      createdAt: now(),
      summary: d.summary + (request.instructions ? ` Your notes: “${request.instructions.slice(0, 80)}”.` : ""),
    }));
    getDb().designs.push(...job.designs);
    if (["Draft", "In Progress"].includes(project.status)) project.status = "Design Generated";
    project.updatedAt = now();
    logActivity("design", `Generated ${job.designs.length} AI design concepts for ${room.name}`, project.id);
    saveDb();
    job.saved = true;
  }
  return { ...base, designs: job.designs };
}

// Demo timeline (ms after start) so the live UI behaves as with the real AI: each concept starts,
// shows two previews, then finishes — staggered, like parallel generation.
const DEMO_VARIANTS = [
  { key: "signature", label: "Signature" },
  { key: "soft", label: "Soft" },
  { key: "statement", label: "Statement" },
];
const demoTimes = (i) => ({ start: 900 + i * 350, p1: 2200 + i * 450, p2: 3700 + i * 500, done: 5000 + i * 650 });
const DEMO_TOTAL = demoTimes(2).done;

/** Current state of a simulated (demo-mode) job; creates the sample designs when it completes. */
function demoState(job) {
  const elapsed = Date.now() - job.startedAt;
  const { request } = job;
  const styles = [request.style, ...INTERIOR_STYLES.filter((s) => s !== request.style)];
  const palettes = [request.palette, ...COLOUR_PALETTES.map((p) => p.id).filter((p) => p !== request.palette)];
  const failing = /\bfail\b/i.test(request.instructions || "");

  const variants = DEMO_VARIANTS.map((v, i) => {
    const t = demoTimes(i);
    const stage = elapsed >= t.done ? 3 : elapsed >= t.p2 ? 2 : elapsed >= t.p1 ? 1 : 0;
    const status = elapsed < t.start ? "WAITING" : stage === 3 ? "DONE" : "RENDERING";
    return {
      key: v.key,
      title: `${v.label} ${i === 0 ? request.style : styles[i]}`,
      status,
      stage,
      totalStages: 3,
      previewUrl: null,
      palette: i === 2 ? palettes[1] : palettes[0],
      demo: true,
    };
  });
  const progressOf = () =>
    Math.min(97, Math.round(5 + (92 * variants.reduce((s, v) => s + (v.status === "WAITING" ? 0 : v.status === "DONE" ? 1 : 0.1 + (0.8 * v.stage) / 3), 0)) / 3));

  if (elapsed < 900) return { id: job.id, status: "QUEUED", progress: 2, variants, live: false, designs: [] };
  // Typing "fail" in the instructions simulates a failed job, to preview the error state.
  if (failing && elapsed > 2600) {
    job.status = "FAILED";
    return { id: job.id, status: "FAILED", progress: 0, variants, live: false, designs: [], error: "The design service could not process this request (simulated failure)." };
  }
  if (elapsed < DEMO_TOTAL) return { id: job.id, status: "PROCESSING", progress: progressOf(), variants, live: false, designs: [] };

  if (job.status !== "COMPLETED") {
    const project = ownedProject(request.projectId);
    const room = project.rooms.find((r) => r.id === request.roomId);
    job.designs = variants.map((v, i) => ({
      id: uid("d"),
      projectId: project.id,
      roomId: room.id,
      title: `${v.title} ${room.type}`,
      style: i === 0 ? request.style : styles[i],
      palette: v.palette,
      mode: request.mode,
      favourite: false,
      selected: false,
      demo: true,
      variant: v.key,
      preferences: request.materials || [],
      createdAt: now(),
      summary:
        i === 0
          ? `Follows your brief closely${request.instructions ? `: “${request.instructions.slice(0, 80)}”` : ""}.`
          : i === 1
            ? "A softer interpretation with lighter materials and more open floor space."
            : "A bolder alternative with a feature wall and contrasting accents.",
    }));
    getDb().designs.push(...job.designs);
    if (["Draft", "In Progress"].includes(project.status)) project.status = "Design Generated";
    project.updatedAt = now();
    logActivity("design", `Generated 3 design concepts for ${room.name}`, project.id);
    saveDb();
    job.status = "COMPLETED";
  }
  return { id: job.id, status: "COMPLETED", progress: 100, variants, live: false, designs: job.designs };
}

export const mockApi = {
  // ---------------------------------------------------------------- auth
  auth: {
    /** POST /api/v1/auth/login */
    async login({ email, password }) {
      await delay(500);
      const user = getDb().users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
      if (!user || user.password !== password) throw new MockApiError(401, "Incorrect email or password.");
      if (!user.active) throw new MockApiError(403, "This account has been deactivated. Contact support.");
      return { token: `mock.${user.id}`, user: publicUser(user) };
    },
    /** POST /api/v1/auth/register */
    async register({ fullName, email, mobile, password }) {
      await delay(600);
      const db = getDb();
      if (db.users.some((u) => u.email.toLowerCase() === email.trim().toLowerCase()))
        throw new MockApiError(409, "An account with this email already exists.");
      const user = { id: uid("u"), fullName: fullName.trim(), email: email.trim().toLowerCase(), mobile, password, role: "CUSTOMER", city: "", active: true, createdAt: now() };
      db.users.push(user);
      saveDb();
      return { token: `mock.${user.id}`, user: publicUser(user) };
    },
    /** GET /api/v1/auth/me */
    async me() {
      await delay(150);
      return publicUser(currentUser());
    },
    /** POST /api/v1/auth/forgot-password — always succeeds so account existence isn't revealed. */
    async forgotPassword() {
      await delay(700);
      return { message: "If an account exists for this email, a reset link has been sent." };
    },
  },

  // ---------------------------------------------------------------- dashboard
  dashboard: {
    /** GET /api/v1/notifications */
    async notifications() {
      await delay(100);
      const user = currentUser();
      return getDb()
        .activity.filter((a) => a.userId === user.id)
        .slice(0, 4)
        .map((a) => ({ id: a.id, text: a.text, at: a.at, to: a.projectId ? `/projects/${a.projectId}` : "/dashboard" }));
    },
    /** GET /api/v1/dashboard */
    async get() {
      await delay();
      const user = currentUser();
      const db = getDb();
      const projects = db.projects.filter((p) => p.ownerId === user.id).map(projectSummary);
      const ids = new Set(projects.map((p) => p.id));
      const designs = db.designs.filter((d) => ids.has(d.projectId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const quotations = db.quotations.filter((q) => ids.has(q.projectId));
      const byStatus = {};
      projects.forEach((p) => (byStatus[p.status] = (byStatus[p.status] || 0) + 1));
      return {
        stats: {
          totalProjects: projects.length,
          activeProjects: projects.filter((p) => p.status !== "Completed").length,
          designsGenerated: designs.length,
          pendingQuotations: quotations.filter((q) => q.status === "Draft").length,
          savedQuotations: quotations.length,
          totalEstimatedBudget: projects.reduce((sum, p) => sum + p.estimatedTotal, 0),
        },
        byStatus,
        recentProjects: [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4),
        recentDesigns: designs.slice(0, 4).map((d) => ({ ...d, projectName: db.projects.find((p) => p.id === d.projectId)?.name, room: db.projects.find((p) => p.id === d.projectId)?.rooms.find((r) => r.id === d.roomId) })),
        activity: db.activity.filter((a) => a.userId === user.id).slice(0, 6),
      };
    },
  },

  // ---------------------------------------------------------------- projects & rooms
  projects: {
    /** GET /api/v1/projects */
    async list({ q = "", status = "" } = {}) {
      await delay();
      const user = currentUser();
      return getDb()
        .projects.filter((p) => p.ownerId === user.id)
        .filter((p) => !status || p.status === status)
        .filter((p) => !q || `${p.name} ${p.location}`.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map(projectSummary);
    },
    /** GET /api/v1/projects/{id} */
    async get(id) {
      await delay();
      const project = ownedProject(id);
      return { ...projectSummary(project), designs: getDb().designs.filter((d) => d.projectId === id) };
    },
    /** POST /api/v1/projects */
    async create(data) {
      await delay(500);
      const user = currentUser();
      const project = { id: uid("p"), ownerId: user.id, ...data, budget: Number(data.budget) || null, status: "Draft", rooms: [], createdAt: now(), updatedAt: now() };
      getDb().projects.push(project);
      logActivity("project", `Created project ${project.name}`, project.id);
      saveDb();
      return projectSummary(project);
    },
    /** PUT /api/v1/projects/{id} */
    async update(id, data) {
      await delay(450);
      const project = ownedProject(id);
      Object.assign(project, data, { budget: data.budget === "" ? null : Number(data.budget ?? project.budget), updatedAt: now() });
      saveDb();
      return projectSummary(project);
    },
    /** DELETE /api/v1/projects/{id} */
    async remove(id) {
      await delay(400);
      ownedProject(id);
      const db = getDb();
      db.projects = db.projects.filter((p) => p.id !== id);
      db.designs = db.designs.filter((d) => d.projectId !== id);
      db.budgetItems = db.budgetItems.filter((b) => b.projectId !== id);
      db.quotations = db.quotations.filter((q) => q.projectId !== id);
      saveDb();
    },
    /** POST /api/v1/projects/{id}/rooms */
    async addRoom(projectId, room) {
      await delay(400);
      const project = ownedProject(projectId);
      const created = { id: uid("r"), ...room };
      project.rooms.push(created);
      project.updatedAt = now();
      if (project.status === "Draft") project.status = "In Progress";
      saveDb();
      return created;
    },
    /** PUT /api/v1/rooms/{id} */
    async updateRoom(projectId, roomId, room) {
      await delay(400);
      const project = ownedProject(projectId);
      const index = project.rooms.findIndex((r) => r.id === roomId);
      if (index < 0) throw new MockApiError(404, "Room not found.");
      project.rooms[index] = { ...project.rooms[index], ...room };
      project.updatedAt = now();
      saveDb();
      return project.rooms[index];
    },
    /**
     * PUT /api/v1/rooms/{id}/photo (multipart "photo"), or DELETE to remove it.
     * Mock: keeps the already-shrunk photo as a data URL in browser storage; null removes it.
     */
    async setRoomPhoto(projectId, roomId, file) {
      await delay(300);
      const project = ownedProject(projectId);
      const room = project.rooms.find((r) => r.id === roomId);
      if (!room) throw new MockApiError(404, "Room not found.");
      const previous = room.photo;
      room.photo = file
        ? await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new MockApiError(400, "This photo could not be read."));
            reader.readAsDataURL(file);
          })
        : null;
      try {
        saveDb();
      } catch (err) {
        room.photo = previous; // not saved: keep the screen and storage in step
        throw err;
      }
      return room;
    },
    /** DELETE /api/v1/rooms/{id} */
    async deleteRoom(projectId, roomId) {
      await delay(350);
      const project = ownedProject(projectId);
      project.rooms = project.rooms.filter((r) => r.id !== roomId);
      const db = getDb();
      db.designs = db.designs.filter((d) => d.roomId !== roomId);
      db.budgetItems = db.budgetItems.filter((b) => b.roomId !== roomId);
      saveDb();
    },
  },

  // ---------------------------------------------------------------- AI designs
  designs: {
    /** GET /api/v1/rooms/{id}/designs (here: all of the user's designs, optionally filtered) */
    async list({ projectId, roomId } = {}) {
      await delay(250);
      const user = currentUser();
      const db = getDb();
      const owned = new Set(db.projects.filter((p) => p.ownerId === user.id).map((p) => p.id));
      return db.designs
        .filter((d) => owned.has(d.projectId) && (!projectId || d.projectId === projectId) && (!roomId || d.roomId === roomId))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((d) => {
          const plan = planFor(d);
          return {
            ...d,
            estimatedTotal: plan?.totals.total ?? null,
            materialCount: plan?.lines.length ?? 0,
            // The individual materials this concept uses (full priced list: GET /designs/{id}/materials).
            materials: (plan?.lines || []).map((l) => ({ productId: l.productId, category: l.category, name: l.name, brand: l.brand, spec: l.spec, quantity: l.quantity, unit: l.unit })),
          };
        });
    },
    /** GET /api/v1/designs/{id}/materials — priced material list and automatic budget for one concept. */
    async materials(designId) {
      await delay(250);
      const design = getDb().designs.find((d) => d.id === designId);
      if (!design) throw new MockApiError(404, "Design not found.");
      ownedProject(design.projectId);
      const plan = planFor(design);
      if (!plan) throw new MockApiError(404, "The room for this design no longer exists.");
      return plan;
    },
    /**
     * POST /api/v1/designs/{id}/materials/apply — copies the plan into the project budget for this room,
     * replacing that room's current material lines. Prices are re-checked at this moment.
     */
    async applyMaterials(designId) {
      await delay(400);
      const db = getDb();
      const design = db.designs.find((d) => d.id === designId);
      if (!design) throw new MockApiError(404, "Design not found.");
      const project = ownedProject(design.projectId);
      const plan = planFor(design);
      if (!plan?.lines.length) throw new MockApiError(400, "This design has no materials to add.");
      const replaced = db.budgetItems.filter((b) => b.projectId === project.id && b.roomId === design.roomId).length;
      db.budgetItems = db.budgetItems.filter((b) => !(b.projectId === project.id && b.roomId === design.roomId));
      for (const line of plan.lines) {
        db.budgetItems.push({ id: uid("b"), projectId: project.id, roomId: design.roomId, productId: line.productId, offerId: line.offerId, quantity: line.quantity, fromDesignId: design.id });
      }
      project.updatedAt = now();
      logActivity("budget", `Added ${plan.lines.length} materials from “${design.title}” to the budget`, project.id);
      saveDb();
      return { added: plan.lines.length, replaced, budget: budgetFor(project.id) };
    },
    /**
     * POST /api/v1/rooms/{id}/designs/generate — returns a generation job.
     * If the AI server is running and configured, the brief (built from the stored room) is sent there
     * and real images are generated. Otherwise sample illustrations are produced and labelled as such.
     */
    async generate(request) {
      const project = ownedProject(request.projectId);
      const room = project.rooms.find((r) => r.id === request.roomId);
      if (!room) throw new MockApiError(400, "Choose a room in this project.");

      const ai = await aiService.status();
      if (ai.available) {
        const palette = COLOUR_PALETTES.find((p) => p.id === request.palette) || COLOUR_PALETTES[0];
        const dims = request.dimensions || {};
        const brief = {
          mode: request.mode,
          style: request.style,
          instructions: request.instructions || "",
          materials: request.materials || [],
          budget: request.budget ?? room.budget ?? null,
          palette: { name: palette.name, colors: palette.colors },
          room: {
            name: room.name,
            type: room.type,
            length: Number(dims.length ?? room.length),
            width: Number(dims.width ?? room.width),
            height: dims.height ?? room.height ?? null,
            unit: dims.unit || room.unit || "ft",
          },
        };
        const remote = await aiService.generate(room.id, brief, request.mode === "photo" ? request.photo : null);
        const job = { id: uid("job"), remoteId: remote.jobId, request, designs: [], status: remote.status };
        jobs.set(job.id, job);
        return { jobId: job.id, status: remote.status, live: true, model: ai.model };
      }

      await delay(300);
      const job = { id: uid("job"), status: "QUEUED", progress: 0, startedAt: Date.now(), request, designs: [], demoReason: ai.reason };
      jobs.set(job.id, job);
      return { jobId: job.id, status: job.status, live: false, reason: ai.reason };
    },
    /** GET /api/v1/generation-jobs/{id} */
    async job(jobId) {
      const job = jobs.get(jobId);
      if (!job) throw new MockApiError(404, "Generation job not found.");
      if (job.remoteId) return applyRemote(job, await aiService.job(job.remoteId));
      await delay(120);
      return demoState(job);
    },
    /**
     * GET /api/v1/generation-jobs/{id}/events — real-time updates. Calls onUpdate on every change
     * (live AI: pushed by the server, including partial previews). Returns an unsubscribe function.
     */
    subscribe(jobId, onUpdate, onError) {
      const job = jobs.get(jobId);
      if (!job) {
        onError?.(new MockApiError(404, "Generation job not found."));
        return () => {};
      }
      if (job.remoteId) {
        return aiService.subscribe(
          job.remoteId,
          (remote) => {
            try {
              onUpdate(applyRemote(job, remote));
            } catch (err) {
              onError?.(err);
            }
          },
          onError,
        );
      }
      const timer = setInterval(() => {
        const state = demoState(job);
        onUpdate(state);
        if (["COMPLETED", "FAILED"].includes(state.status)) clearInterval(timer);
      }, 250);
      onUpdate(demoState(job));
      return () => clearInterval(timer);
    },
    /** POST /api/v1/designs/{id}/select */
    async select(id) {
      await delay(300);
      const db = getDb();
      const design = db.designs.find((d) => d.id === id);
      if (!design) throw new MockApiError(404, "Design not found.");
      ownedProject(design.projectId);
      db.designs.filter((d) => d.roomId === design.roomId).forEach((d) => (d.selected = d.id === id));
      logActivity("design", `Selected “${design.title}” as preferred design`, design.projectId);
      saveDb();
      return design;
    },
    /** POST /api/v1/designs/{id}/favourite */
    async toggleFavourite(id) {
      await delay(200);
      const design = getDb().designs.find((d) => d.id === id);
      if (!design) throw new MockApiError(404, "Design not found.");
      ownedProject(design.projectId);
      design.favourite = !design.favourite;
      saveDb();
      return design;
    },
    /**
     * DELETE /api/v1/designs/{id} (one concept) or DELETE /api/v1/rooms/{roomId}/designs (all of a room's concepts).
     * Budget items already added from a design stay in the budget.
     */
    async remove({ id, roomId } = {}) {
      await delay(350);
      const db = getDb();
      const targets = id ? db.designs.filter((d) => d.id === id) : db.designs.filter((d) => d.roomId === roomId);
      if (!targets.length) throw new MockApiError(404, id ? "Design not found." : "This room has no designs.");
      const project = ownedProject(targets[0].projectId);
      const ids = new Set(targets.map((d) => d.id));
      db.designs = db.designs.filter((d) => !ids.has(d.id));
      if (project.status === "Design Generated" && !db.designs.some((d) => d.projectId === project.id)) {
        project.status = "In Progress";
      }
      project.updatedAt = now();
      logActivity("design", id ? `Deleted design “${targets[0].title}”` : `Deleted ${targets.length} design concepts`, project.id);
      saveDb();
      return { deleted: [...ids] };
    },
  },

  // ---------------------------------------------------------------- products & suppliers
  products: {
    /** GET /api/v1/categories */
    async categories() {
      await delay(150);
      return getDb().categories.filter((c) => c.active);
    },
    /** GET /api/v1/products */
    async list({ q = "", categoryId = "", brand = "", minPrice = "", maxPrice = "", sort = "popularity" } = {}) {
      await delay();
      currentUser();
      let items = getDb()
        .products.filter((p) => p.active)
        .map(productWithPricing)
        .filter((p) => !categoryId || p.categoryId === categoryId)
        .filter((p) => !brand || p.brand === brand)
        .filter((p) => !q || `${p.name} ${p.brand} ${p.category}`.toLowerCase().includes(q.toLowerCase()))
        .filter((p) => minPrice === "" || (p.priceFrom ?? 0) >= Number(minPrice))
        .filter((p) => maxPrice === "" || (p.priceFrom ?? Infinity) <= Number(maxPrice));
      const sorters = {
        popularity: (a, b) => b.popularity - a.popularity,
        "price-asc": (a, b) => (a.priceFrom ?? Infinity) - (b.priceFrom ?? Infinity),
        "price-desc": (a, b) => (b.priceFrom ?? 0) - (a.priceFrom ?? 0),
        name: (a, b) => a.name.localeCompare(b.name),
      };
      items = items.sort(sorters[sort] || sorters.popularity);
      return items;
    },
    /**
     * GET /api/v1/suppliers/nearby?lat&lng&radiusKm&categoryId&productId&q
     * Active stores sorted by distance, with the matching in-stock items and prices for what was asked.
     */
    async nearbySuppliers({ lat, lng, radiusKm = 0, categoryId = "", productId = "", q = "" } = {}) {
      await delay(250);
      currentUser();
      const db = getDb();
      const origin = { lat: Number(lat), lng: Number(lng) };
      const query = q.trim().toLowerCase();
      return db.suppliers
        .filter((s) => s.active && Number.isFinite(s.lat))
        .map((s) => {
          const items = db.offers
            .filter((o) => o.supplierId === s.id)
            .map((o) => ({ offer: o, product: db.products.find((p) => p.id === o.productId) }))
            .filter(({ product }) => product?.active)
            .filter(({ product }) => (!productId || product.id === productId) && (!categoryId || product.categoryId === categoryId))
            .filter(({ product }) => !query || `${product.name} ${product.brand} ${category(product.categoryId)?.name}`.toLowerCase().includes(query))
            .map(({ offer, product }) => ({
              productId: product.id,
              offerId: offer.id,
              name: product.name,
              brand: product.brand,
              category: category(product.categoryId)?.name,
              unit: product.unit,
              unitPrice: offer.unitPrice,
              stock: offer.stock,
              inStock: offer.stock > 0,
              deliveryDays: offer.deliveryDays,
              deliveryCharge: offer.deliveryCharge,
            }))
            .sort((a, b) => Number(b.inStock) - Number(a.inStock) || a.name.localeCompare(b.name));
          return {
            id: s.id,
            name: s.name,
            address: s.address,
            city: s.city,
            state: s.state,
            pinCode: s.pinCode,
            phone: s.phone,
            rating: s.rating,
            hours: s.hours,
            lat: s.lat,
            lng: s.lng,
            distanceKm: Math.round(distanceKm(origin, s) * 10) / 10,
            items,
            inStockCount: items.filter((i) => i.inStock).length,
            totalProducts: db.offers.filter((o) => o.supplierId === s.id).length,
          };
        })
        .filter((s) => (radiusKm ? s.distanceKm <= radiusKm : true))
        .filter((s) => (productId || categoryId || query ? s.items.length > 0 : true))
        .sort((a, b) => a.distanceKm - b.distanceKm);
    },
    /** GET /api/v1/products/brands */
    async brands() {
      await delay(100);
      return [...new Set(getDb().products.filter((p) => p.active).map((p) => p.brand))].sort();
    },
    /** GET /api/v1/products/{id} + GET /api/v1/products/{id}/suppliers */
    async get(id, quantity = 1) {
      await delay();
      currentUser();
      const product = getDb().products.find((p) => p.id === id);
      if (!product) throw new MockApiError(404, "Product not found.");
      const offers = getDb()
        .offers.filter((o) => o.productId === id && supplier(o.supplierId)?.active)
        .map((o) => ({ ...o, supplier: supplier(o.supplierId), total: offerTotal(o, Math.max(quantity, o.minOrderQty)) }))
        .sort((a, b) => a.total - b.total);
      const lowest = offers.find((o) => o.stock > 0);
      offers.forEach((o) => (o.lowest = o.id === lowest?.id));
      return { ...productWithPricing(product), offers };
    },
  },

  // ---------------------------------------------------------------- budget & quotations
  budget: {
    /** GET /api/v1/projects/{id}/budget */
    async get(projectId) {
      await delay();
      ownedProject(projectId);
      return budgetFor(projectId);
    },
    /** POST /api/v1/projects/{id}/budget/items — picks the lowest-total in-stock offer */
    async addItem(projectId, { productId, quantity, roomId, offerId }) {
      await delay(300);
      ownedProject(projectId);
      const db = getDb();
      const offers = db.offers.filter((o) => o.productId === productId && o.stock > 0 && supplier(o.supplierId)?.active);
      if (!offers.length) throw new MockApiError(400, "No supplier currently has this product in stock.");
      const best = offers.find((o) => o.id === offerId) || offers.sort((a, b) => offerTotal(a, quantity) - offerTotal(b, quantity))[0];
      db.budgetItems.push({ id: uid("b"), projectId, roomId: roomId || null, productId, offerId: best.id, quantity: Number(quantity) });
      saveDb();
      return budgetFor(projectId);
    },
    /** POST /api/v1/projects/{id}/budget/online-items — an item found in Shop Online (price snapshot). */
    async addOnlineItem(projectId, { offer, quantity, roomId, category: categoryName }) {
      await delay(300);
      ownedProject(projectId);
      if (offer.price == null) throw new MockApiError(400, "This listing has no fixed price — request a quote from the seller first.");
      const db = getDb();
      db.budgetItems.push({
        id: uid("b"),
        projectId,
        roomId: roomId || null,
        productId: offer.productId || null,
        offerId: null,
        quantity: Math.max(Number(quantity) || 1, offer.moq || 1),
        online: {
          platformId: offer.platformId,
          platformName: offer.platformName,
          title: offer.title,
          unit: offer.unit,
          category: categoryName,
          price: offer.price,
          deliveryCharge: offer.deliveryCharge,
          url: offer.url,
          sample: Boolean(offer.sample),
          addedAt: now(),
        },
      });
      logActivity("budget", `Added “${offer.title}” from ${offer.platformName} to the budget`, projectId);
      saveDb();
      return budgetFor(projectId);
    },
    /** PUT /api/v1/budget/items/{id} */
    async updateItem(projectId, itemId, changes) {
      await delay(200);
      ownedProject(projectId);
      const item = getDb().budgetItems.find((b) => b.id === itemId && b.projectId === projectId);
      if (!item) throw new MockApiError(404, "Budget item not found.");
      if (changes.quantity != null) item.quantity = Math.max(0.01, Number(changes.quantity));
      if (changes.offerId) item.offerId = changes.offerId;
      saveDb();
      return budgetFor(projectId);
    },
    /** DELETE /api/v1/budget/items/{id} */
    async removeItem(projectId, itemId) {
      await delay(200);
      ownedProject(projectId);
      const db = getDb();
      db.budgetItems = db.budgetItems.filter((b) => b.id !== itemId);
      saveDb();
      return budgetFor(projectId);
    },
    /** PUT /api/v1/projects/{id}/budget/settings */
    async updateSettings(projectId, settings) {
      await delay(200);
      ownedProject(projectId);
      const db = getDb();
      db.budgetSettings[projectId] = { ...db.budgetSettings[projectId], ...settings };
      saveDb();
      return budgetFor(projectId);
    },
  },

  // ---------------------------------------------------------------- e-commerce (Shop Online)
  ecommerce: {
    /** GET /api/v1/ecommerce/platforms — which platforms are live (official API) vs sample. */
    async platforms() {
      // Sample data everywhere, except stores whose official API is configured on the NestAI backend.
      const live = await liveShopService.platforms();
      const isLive = (id) => live.some((l) => l.id === id && l.status === "live");
      return PLATFORMS.map((p) => ({ id: p.id, name: p.name, kind: p.kind, status: isLive(p.id) ? "live" : "sample", liveApi: p.liveApi }));
    },
    /**
     * GET /api/v1/ecommerce/search?q&categoryId&productId&platforms&inStockOnly
     * Groups listings by catalogue product so the same item can be compared across platforms.
     */
    async search({ q = "", categoryId = "", productId = "", platforms = [], inStockOnly = false } = {}) {
      await delay(450);
      currentUser();
      const db = getDb();
      const products = db.products
        .filter((p) => p.active)
        .filter((p) => (productId ? p.id === productId : true))
        .filter((p) => (categoryId ? p.categoryId === categoryId : true))
        .map((p) => ({ p, score: productId ? 1 : matchScore(p, category(p.categoryId)?.name, q) }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((x) => x.p);
      const groups = (q.trim() || categoryId || productId ? products : [])
        .map((p) => {
          const categoryName = category(p.categoryId)?.name;
          let offers = sampleOffersFor(p, categoryName, platforms);
          if (inStockOnly) offers = offers.filter((o) => o.availability === "in_stock" || o.availability === "low");
          const partner = productWithPricing(p);
          return {
            product: { id: p.id, name: p.name, brand: p.brand, unit: p.unit, category: categoryName, specs: p.specs },
            partnerPriceFrom: partner.priceFrom,
            offers,
          };
        })
        .filter((g) => g.offers.length); // keeps relevance order
      return { query: q.trim(), groups, sample: true };
    },
  },

  // ---------------------------------------------------------------- admin
  admin: {
    /** GET /api/v1/admin/dashboard */
    async dashboard() {
      await delay();
      requireAdmin();
      const db = getDb();
      const customers = db.users.filter((u) => u.role === "CUSTOMER");
      return {
        stats: {
          customers: customers.length,
          activeCustomers: customers.filter((u) => u.active).length,
          projects: db.projects.length,
          products: db.products.length,
          activeProducts: db.products.filter((p) => p.active).length,
          suppliers: db.suppliers.length,
          activeSuppliers: db.suppliers.filter((s) => s.active).length,
          quotations: db.quotations.length,
          quotedValue: db.quotations.reduce((s, q) => s + q.total, 0),
          staleOffers: db.offers.filter((o) => Date.now() - new Date(o.updatedAt).getTime() > 7 * 86400000).length,
        },
        recentCustomers: [...customers].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5).map(publicUser),
        recentQuotations: [...db.quotations]
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 5)
          .map((q) => {
            const project = db.projects.find((p) => p.id === q.projectId);
            return { ...q, projectName: project?.name, customer: db.users.find((u) => u.id === project?.ownerId)?.fullName };
          }),
        projectsByStatus: db.projects.reduce((acc, p) => ({ ...acc, [p.status]: (acc[p.status] || 0) + 1 }), {}),
      };
    },
    /** GET /api/v1/admin/products */
    async products({ q = "", categoryId = "" } = {}) {
      await delay(250);
      requireAdmin();
      return getDb()
        .products.map(productWithPricing)
        .filter((p) => (!categoryId || p.categoryId === categoryId) && (!q || `${p.name} ${p.brand}`.toLowerCase().includes(q.toLowerCase())))
        .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    },
    /** POST /api/v1/admin/products */
    async createProduct(data) {
      await delay(500);
      requireAdmin();
      const db = getDb();
      const product = {
        id: uid("pr"),
        name: data.name.trim(),
        brand: data.brand.trim(),
        categoryId: data.categoryId,
        unit: data.unit,
        basePrice: Number(data.price),
        popularity: 50,
        specs: data.specs ? Object.fromEntries(data.specs.split("\n").map((l) => l.split(":")).filter((p) => p.length > 1).map(([k, ...v]) => [k.trim(), v.join(":").trim()])) : {},
        description: data.description || "",
        active: true,
        createdAt: now(),
      };
      db.products.push(product);
      if (data.supplierId) {
        db.offers.push({ id: uid("o"), productId: product.id, supplierId: data.supplierId, unitPrice: Number(data.price), stock: Number(data.stock || 0), minOrderQty: 1, deliveryCharge: Number(data.deliveryCharge || 0), deliveryDays: 5, updatedAt: now() });
      }
      saveDb();
      return productWithPricing(product);
    },
    /** PATCH /api/v1/admin/products/{id}/status */
    async setProductActive(id, active) {
      await delay(250);
      requireAdmin();
      const product = getDb().products.find((p) => p.id === id);
      if (!product) throw new MockApiError(404, "Product not found.");
      product.active = active;
      saveDb();
      return productWithPricing(product);
    },
    async suppliers() {
      await delay(150);
      requireAdmin();
      return getDb().suppliers;
    },
    async categories() {
      await delay(100);
      requireAdmin();
      return getDb().categories;
    },
    /**
     * GET /api/v1/admin/customers?q=&status=&city=&page=&size=
     * One page of customer accounts (paged: long lists froze the browser in the stress test).
     */
    async customers({ q = "", status = "", city = "", page = 1, size = 25 } = {}) {
      await delay(250);
      requireAdmin();
      const db = getDb();
      const all = db.users.filter((u) => u.role === "CUSTOMER");
      const needle = q.trim().toLowerCase();
      const matches = all
        .filter((u) => !needle || `${u.fullName} ${u.email} ${u.mobile} ${u.city}`.toLowerCase().includes(needle))
        .filter((u) => !status || (status === "active" ? u.active : !u.active))
        .filter((u) => !city || u.city === city)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const pages = Math.max(1, Math.ceil(matches.length / size));
      const current = Math.min(Math.max(1, Number(page) || 1), pages);
      const items = matches.slice((current - 1) * size, current * size).map((u) => {
        const projects = db.projects.filter((p) => p.ownerId === u.id);
        return { ...publicUser(u), projectCount: projects.length, lastActive: projects.reduce((latest, p) => (p.updatedAt > latest ? p.updatedAt : latest), u.createdAt) };
      });
      return {
        items,
        total: matches.length,
        page: current,
        pages,
        size,
        counts: { all: all.length, active: all.filter((u) => u.active).length },
        cities: [...new Set(all.map((u) => u.city).filter(Boolean))].sort(),
      };
    },
    /** GET /api/v1/admin/customers/{id}: the account plus its projects and quotations. */
    async customer(id) {
      await delay(250);
      requireAdmin();
      const db = getDb();
      const user = db.users.find((u) => u.id === id && u.role === "CUSTOMER");
      if (!user) throw new MockApiError(404, "Customer not found.");
      const projects = db.projects
        .filter((p) => p.ownerId === id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((p) => ({
          id: p.id,
          name: p.name,
          location: p.location,
          propertyType: p.propertyType,
          status: p.status,
          budget: p.budget,
          roomCount: p.rooms?.length || 0,
          cover: p.rooms?.find((r) => r.photo)?.photo || null,
          updatedAt: p.updatedAt,
          // Each room with its budget share, photo and design concepts (selected first).
          rooms: (p.rooms || []).map((r) => ({
            id: r.id,
            name: r.name,
            type: r.type,
            style: r.style,
            budget: r.budget ?? null,
            photo: r.photo || null,
            designs: db.designs
              .filter((d) => d.roomId === r.id)
              .sort((a, b) => Number(b.selected) - Number(a.selected))
              .map((d) => ({ id: d.id, title: d.title, variant: d.variant, palette: d.palette, imageUrl: d.imageUrl, selected: d.selected, sample: Boolean(d.sample) })),
          })),
        }));
      const projectIds = new Set(projects.map((p) => p.id));
      const quotations = db.quotations
        .filter((qt) => projectIds.has(qt.projectId))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((qt) => ({ ...qt, projectName: projects.find((p) => p.id === qt.projectId)?.name }));
      return {
        ...publicUser(user),
        projects,
        quotations,
        totals: {
          budget: projects.reduce((s, p) => s + (p.budget || 0), 0),
          rooms: projects.reduce((s, p) => s + p.rooms.length, 0),
          designs: projects.reduce((s, p) => s + p.rooms.reduce((t, r) => t + r.designs.length, 0), 0),
        },
      };
    },
    /** PATCH /api/v1/admin/customers/{id}/status: a deactivated customer can no longer sign in. */
    async setCustomerActive(id, active) {
      await delay(250);
      requireAdmin();
      const user = getDb().users.find((u) => u.id === id && u.role === "CUSTOMER");
      if (!user) throw new MockApiError(404, "Customer not found.");
      user.active = active;
      saveDb();
      return publicUser(user);
    },
    /**
     * PUT /api/v1/admin/customers/{id}/photo (multipart "photo"), or DELETE to remove it.
     * Mock: keeps the already-shrunk photo as a data URL in browser storage; null removes it.
     */
    async setCustomerPhoto(id, file) {
      await delay(250);
      requireAdmin();
      const user = getDb().users.find((u) => u.id === id && u.role === "CUSTOMER");
      if (!user) throw new MockApiError(404, "Customer not found.");
      const previous = user.photo;
      user.photo = file
        ? await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new MockApiError(400, "This photo could not be read."));
            reader.readAsDataURL(file);
          })
        : undefined;
      try {
        saveDb();
      } catch (err) {
        user.photo = previous; // not saved: keep the screen and storage in step
        throw err;
      }
      return publicUser(user);
    },
    /** GET /api/v1/admin/offers/stale?days=7: supplier prices not updated for `days` or more, oldest first. */
    async staleOffers({ days = 7 } = {}) {
      await delay(200);
      requireAdmin();
      const db = getDb();
      const cutoff = Date.now() - days * 86400000;
      return db.offers
        .filter((o) => new Date(o.updatedAt).getTime() < cutoff)
        .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
        .map((o) => {
          const product = db.products.find((p) => p.id === o.productId);
          return { id: o.id, productId: o.productId, productName: product?.name, brand: product?.brand, unit: product?.unit, basePrice: product?.basePrice, supplierName: supplier(o.supplierId)?.name, unitPrice: o.unitPrice, updatedAt: o.updatedAt };
        });
    },
    /** PATCH /api/v1/admin/offers/prices: [{ offerId, unitPrice }]; each price is re-dated to now. */
    async updateOfferPrices(changes) {
      await delay(300);
      requireAdmin();
      const db = getDb();
      let updated = 0;
      for (const { offerId, unitPrice } of changes) {
        const offer = db.offers.find((o) => o.id === offerId);
        if (!offer || !(Number(unitPrice) > 0)) continue;
        offer.unitPrice = Math.round(Number(unitPrice));
        offer.updatedAt = now();
        updated++;
      }
      saveDb();
      return { updated };
    },
    resetDemoData() {
      requireAdmin();
      resetMockDb();
    },
  },
};
