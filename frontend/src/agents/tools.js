/**
 * Agent tools: the actions an agent may take. Each one wraps a feature NestAI already has, through the same
 * service layer the pages use, so an agent can never do more than the signed-in person could do by hand.
 *
 * approval: true  = the person must confirm first (it changes data or may cost AI credits).
 * label(args)     = the plain-words line shown in the chat while the step runs.
 *
 * A real AI brain (Claude, OpenAI or Gemini) would receive these names and descriptions as its tool list;
 * the demo brain (demoBrain.js) picks them by rules instead.
 */
import { adminService, aiService, budgetService, dashboardService, designService, ecommerceService, liveShopService, productService, projectService } from "../services";
import { COLOUR_PALETTES } from "../utils/constants";
import { getSavedLocation, requestBrowserLocation } from "../utils/location";
import { reverseGeocode } from "../utils/geocode";

const paletteName = (id) => COLOUR_PALETTES.find((p) => p.id === id)?.name || "the room's palette";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Starts a design job for one room and follows it until it finishes (demo concepts take seconds; real AI up to a minute). */
async function designRoom(a) {
  const job = await designService.generate({ projectId: a.projectId, roomId: a.roomId, mode: "dimension", style: a.style, palette: a.palette, instructions: a.instructions || "", materials: [] });
  for (let i = 0; i < 120; i++) {
    const state = await designService.job(job.jobId);
    if (state.status === "COMPLETED") return { designs: state.designs || [], live: job.live };
    if (state.status === "FAILED") throw new Error(state.error || "Design generation failed.");
    await sleep(1000);
  }
  throw new Error("The designs are taking longer than expected. Check the Design Studio in a minute.");
}

export const TOOLS = {
  // ---------------------------------------------------------------- customer: projects and designs
  listProjects: {
    description: "List the signed-in customer's projects with their rooms.",
    label: () => "Reading your projects",
    run: () => projectService.list(),
  },
  getProject: {
    description: "One project with its rooms and design concepts.",
    label: (a) => `Opening “${a.name}”`,
    run: (a) => projectService.get(a.id),
  },
  listDesigns: {
    description: "Design concepts for a project or room.",
    label: (a) => `Looking up designs for ${a.roomName || "the project"}`,
    run: (a) => designService.list({ projectId: a.projectId, roomId: a.roomId }),
  },
  generateDesigns: {
    description: "Create 3 design concepts (Signature, Soft, Statement) for one room. Uses the AI image service when it is set up.",
    approval: true,
    label: (a) => `Create 3 design concepts for ${a.roomName}: ${a.style}, ${paletteName(a.palette)}`,
    run: (a) => designRoom(a),
  },
  designAllRooms: {
    description: "Create 3 design concepts for every room of a project (each uses its room's budget).",
    approval: true,
    // No style named: each room keeps its own style and colours (as saved on the room).
    label: (a) =>
      (a.rooms.length === 1 ? `Create 3 design concepts for ${a.rooms[0].name} in “${a.projectName}”: ` : `Create 3 design concepts for each of the ${a.rooms.length} rooms in “${a.projectName}” (${a.rooms.map((r) => r.name).join(", ")}): `) +
      (a.style ? `${a.style}, ${paletteName(a.palette || "warm-neutrals")}` : "each room's own style and colours"),
    run: async (a) => {
      const results = [];
      for (const r of a.rooms) {
        try {
          const style = a.style || r.style || "Modern";
          const palette = a.palette || r.colour || "warm-neutrals";
          results.push({ room: r, ...(await designRoom({ projectId: a.projectId, roomId: r.id, style, palette, instructions: a.instructions })) });
        } catch (err) {
          results.push({ room: r, designs: [], error: err.message });
        }
      }
      return results;
    },
  },
  addAllRoomsToBudget: {
    description:
      "Put every room of a project in the budget: a room's chosen design is used; a room with designs but none chosen gets the best-fit one (cheapest that fits its budget) chosen; a room with no designs gets 3 new ones first. One confirmation for the whole project.",
    approval: true,
    label: (a) =>
      `Add all ${a.plan.length} rooms of “${a.projectName}” to the budget: ` +
      a.plan
        .map((p) => (p.design ? `${p.room.name} (“${p.design.title}”)` : p.designs.length ? `${p.room.name} (I'll choose the best-fit design)` : `${p.room.name} (I'll create 3 designs and choose the best fit)`))
        .join(", ") +
      ". Each room's current budget items are replaced.",
    run: async (a) => {
      const rows = [];
      let budget = null;
      for (const p of a.plan) {
        try {
          let design = p.design;
          let how = "chosen design";
          if (!design) {
            let designs = p.designs;
            if (!designs.length) {
              designs = (await designRoom({ projectId: a.projectId, roomId: p.room.id, style: p.room.style || "Modern", palette: p.room.colour || "warm-neutrals", instructions: "" })).designs;
              how = "new designs, best fit chosen";
            } else how = "best fit chosen";
            if (!designs.length) throw new Error("no designs could be made");
            // Best fit: the cheapest that fits the room budget, else the cheapest.
            const priced = [];
            for (const d of designs.slice(0, 3)) priced.push({ d, plan: await designService.materials(d.id) });
            const fits = priced.filter((x) => !x.plan.roomBudget || x.plan.withinBudget);
            design = (fits.length ? fits : priced).sort((x, y) => x.plan.totals.total - y.plan.totals.total)[0].d;
            await designService.select(design.id);
          }
          const res = await designService.applyMaterials(design.id);
          budget = res.budget || budget;
          rows.push({ room: p.room, design, how, added: res.added, replaced: res.replaced });
        } catch (err) {
          rows.push({ room: p.room, error: err.message });
        }
      }
      return { rows, budget };
    },
  },
  createProject: {
    description: "Create a new project and add its rooms.",
    approval: true,
    label: (a) => `Create project “${a.name}”${a.location ? ` in ${a.location}` : ""} with ${a.rooms.length} rooms: ${a.rooms.map((r) => r.name).join(", ")}${a.budget ? `, budget ₹${Number(a.budget).toLocaleString("en-IN")}` : ""}`,
    run: async (a) => {
      const project = await projectService.create({ name: a.name, location: a.location || "", propertyType: a.propertyType, description: a.description || "", budget: a.budget || "", startDate: "" });
      const rooms = [];
      for (const { sizeGiven, ...room } of a.rooms) rooms.push(await projectService.addRoom(project.id, room)); // sizeGiven is only for the reply
      return { ...project, rooms };
    },
  },
  renameProject: {
    description: "Change a project's name (everything else stays).",
    approval: true,
    label: (a) => `Rename “${a.oldName}” to “${a.newName}”`,
    run: (a) => projectService.update(a.projectId, { name: a.newName }),
  },
  updateProject: {
    description: "Change a project's details (budget, location).",
    approval: true,
    label: (a) => a.summary,
    run: (a) => projectService.update(a.projectId, a.changes),
  },
  updateRoom: {
    description: "Change a room's details (name, size, budget).",
    approval: true,
    label: (a) => a.summary,
    run: (a) => projectService.updateRoom(a.projectId, a.roomId, a.changes),
  },
  deleteRoom: {
    description: "Remove a room from a project, with its designs and budget items.",
    approval: true,
    label: (a) => `Remove ${a.roomName} from “${a.projectName}” (its designs and budget items go too)`,
    run: (a) => projectService.deleteRoom(a.projectId, a.roomId),
  },
  addRooms: {
    description: "Add rooms to an existing project.",
    approval: true,
    label: (a) => `Add ${a.rooms.map((r) => r.name).join(", ")} to “${a.projectName}”${a.total ? ` (budget ₹${Number(a.total).toLocaleString("en-IN")})` : ""}`,
    run: async (a) => {
      const rooms = [];
      for (const { sizeGiven, ...room } of a.rooms) rooms.push(await projectService.addRoom(a.projectId, room));
      return rooms;
    },
  },
  selectDesign: {
    description: "Mark one design concept as the chosen design for its room.",
    approval: true,
    label: (a) => `Choose “${a.title}” as the design for ${a.roomName}`,
    run: (a) => designService.select(a.id),
  },

  // ---------------------------------------------------------------- customer: budget and shopping
  getBudget: {
    description: "The project's budget: items, totals with labour, delivery and GST, and whether it fits the budget.",
    label: (a) => `Working out the budget for “${a.name}”`,
    run: (a) => budgetService.get(a.projectId),
  },
  designMaterials: {
    description: "The priced shopping list (materials and quantities) for one design concept.",
    label: (a) => `Pricing the materials for “${a.title}”`,
    run: (a) => designService.materials(a.id),
  },
  applyMaterials: {
    description: "Copy a design's shopping list into the project budget for that room (replaces that room's items).",
    approval: true,
    label: (a) => `Add the shopping list for “${a.title}” to the budget (replaces ${a.roomName}'s current items)`,
    run: (a) => designService.applyMaterials(a.id),
  },
  shopSearch: {
    description: "Search online stores (sample listings) for a product.",
    label: (a) => `Searching online stores for “${a.q}”`,
    run: (a) => ecommerceService.search({ q: a.q, platforms: [] }),
  },
  liveStoreSearch: {
    description: "Live Amazon.in and Flipkart listings (official partner APIs, through the server) with real product photos. Empty until partner keys are set.",
    label: (a) => `Searching Amazon and Flipkart live for “${a.q}”`,
    run: async (a) => {
      try {
        const res = await liveShopService.search(a.q);
        const results = res?.results || [];
        return {
          listings: results.flatMap((r) => (r.listings || []).map((l) => ({ ...l, platformName: r.platformName }))),
          notConfigured: results.length > 0 && results.every((r) => r.status === "not_configured"),
          messages: results.filter((r) => !(r.listings || []).length).map((r) => `${r.platformName}: ${r.message || r.status}`),
        };
      } catch (err) {
        return { listings: [], notConfigured: false, messages: [`Live store search failed: ${err.message}`] };
      }
    },
  },
  nearbySuppliers: {
    description: "Suppliers near a location that stock a product.",
    label: (a) => `Finding suppliers near ${a.place || "the project site"}`,
    // ?? not ||: radiusKm 0 means "any distance" and must not turn back into 25.
    run: (a) => productService.nearbySuppliers({ lat: a.lat, lng: a.lng, radiusKm: a.radiusKm ?? 25, q: a.q || "" }),
  },
  myLocation: {
    description: "Where the customer is now: the browser's location (asks permission), else the location saved on Materials Near Me, else the project site.",
    label: () => "Finding your current location",
    run: async (a) => {
      const short = (address) => (address || "").split(",").slice(0, 3).join(",").trim();
      try {
        const loc = await requestBrowserLocation({ timeout: 15000 });
        let name = "your current location";
        try {
          const found = await reverseGeocode(loc);
          if (found?.address) name = `your current location (${short(found.address)})`;
        } catch {
          /* the place name is optional */
        }
        return { lat: loc.lat, lng: loc.lng, name, source: "gps" };
      } catch (err) {
        const saved = getSavedLocation();
        if (saved) return { lat: saved.lat, lng: saved.lng, name: `your saved location (${saved.label || "Materials Near Me"})`, source: "saved", why: err.message };
        if (Number.isFinite(a.project?.locationLat)) {
          return { lat: a.project.locationLat, lng: a.project.locationLng, name: `your project site, ${a.project.location}`, source: "project", why: err.message };
        }
        return null;
      }
    },
  },
  dashboard: {
    description: "The customer's dashboard summary.",
    label: () => "Reading your dashboard",
    run: () => dashboardService.get(),
  },

  // ---------------------------------------------------------------- admin
  adminDashboard: {
    description: "Admin totals: customers, projects, products, suppliers, stale prices.",
    label: () => "Reading the admin dashboard",
    run: () => adminService.dashboard(),
  },
  staleOffers: {
    description: "Supplier prices not updated for 7 days or more.",
    label: () => "Finding supplier prices older than 7 days",
    run: () => adminService.staleOffers({ days: 7 }),
  },
  adminProducts: {
    description: "All catalogue products with supplier counts and prices.",
    label: () => "Reading the product catalogue",
    run: () => adminService.products({}),
  },
  updateOfferPrices: {
    description: "Update supplier prices (admin). Each change: { offerId, unitPrice }.",
    approval: true,
    label: (a) => `Update ${a.changes.length} supplier price${a.changes.length === 1 ? "" : "s"} to the proposed values`,
    run: (a) => adminService.updateOfferPrices(a.changes),
  },
  serverHealth: {
    description: "Check that the server answers, and how fast.",
    label: () => "Checking the server like a new visitor",
    run: async () => {
      const t0 = performance.now();
      try {
        const ai = await aiService.status();
        const ms = Math.round(performance.now() - t0);
        return { up: true, ms, ai };
      } catch (err) {
        return { up: false, ms: Math.round(performance.now() - t0), error: err.message };
      }
    },
  },
  storageUsage: {
    description: "How full the browser's 5 MB storage box is.",
    label: () => "Measuring browser storage",
    run: async () => {
      let chars = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        chars += k.length + (localStorage.getItem(k) || "").length;
      }
      const usedKb = Math.round((chars * 2) / 1024); // browsers count about 2 bytes per character
      return { usedKb, limitKb: 5120, percent: Math.round((usedKb / 5120) * 100) };
    },
  },
};
