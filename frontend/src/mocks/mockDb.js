/**
 * In-browser mock database (MOCK MODE ONLY).
 * Persists to localStorage so created projects, designs and quotations survive a reload.
 * Use resetMockDb() (Admin dashboard → "Reset demo data") to restore the seed.
 */
import {
  SEED_ACTIVITY,
  SEED_BUDGET_ITEMS,
  SEED_CATEGORIES,
  SEED_DESIGNS,
  SEED_OFFERS,
  SEED_PRODUCTS,
  SEED_PROJECTS,
  SEED_QUOTATIONS,
  SEED_SUPPLIERS,
  SEED_USERS,
} from "./seed";
import { buildBulkCustomers, buildBulkProjects, buildSampleCustomers, buildSampleDesigns, buildSampleProjects, sampleRoomPhoto } from "./sampleCustomers";

const KEY = "nestai.mockdb.v1";

const fresh = () => {
  const samples = buildSampleCustomers();
  return structuredClone({
    users: [...SEED_USERS, ...samples],
    projects: [...SEED_PROJECTS, ...buildSampleProjects(samples)],
    designs: SEED_DESIGNS,
    categories: SEED_CATEGORIES,
    suppliers: SEED_SUPPLIERS,
    products: SEED_PRODUCTS,
    offers: SEED_OFFERS,
    budgetItems: SEED_BUDGET_ITEMS,
    budgetSettings: {},
    quotations: SEED_QUOTATIONS,
    activity: SEED_ACTIVITY,
    sequence: 42,
    sampleProjectsAdded: true,
  });
};

let db;

export function getDb() {
  if (!db) {
    try {
      db = JSON.parse(localStorage.getItem(KEY)) || fresh();
    } catch {
      db = fresh();
    }
    migrate(db);
    attachBulk(db);
    attachSampleDesigns(db);
  }
  return db;
}

/**
 * The 3,000 bulk customers and their 3,000 projects (9,000 rooms) are rebuilt here on every load: stored as
 * records they would need about 7 MB, more than the browser allows. Only changes are saved, in `bulkState`:
 * records that differ from how they were built (a deactivated account, an edited room) and deleted ids.
 */
let bulkDefaults = { users: new Map(), projects: new Map() }; // id -> JSON as built

function attachBulk(data) {
  const customers = buildBulkCustomers();
  const built = { users: customers, projects: buildBulkProjects(customers) };
  const state = data.bulkState || {};
  bulkDefaults = { users: new Map(), projects: new Map() };
  for (const key of ["users", "projects"]) {
    const changed = state[key]?.changed || {};
    const deleted = new Set(state[key]?.deleted || []);
    const present = new Set(data[key].map((x) => x.id));
    for (const record of built[key]) {
      bulkDefaults[key].set(record.id, JSON.stringify(record));
      if (deleted.has(record.id) || present.has(record.id)) continue;
      data[key].push(changed[record.id] || record);
    }
  }
}

/**
 * Sample design concepts (3 per sample room, about 4,300) are rebuilt here on every load instead of being
 * stored: as records they would take most of the 5 MB browser store. Only what people change is saved,
 * in `sampleDesignState`: deleted ids, and selected / favourite flags that differ from the default.
 */
let sampleDefaults = new Map(); // id -> { selected, favourite } as generated

function attachSampleDesigns(data) {
  const state = data.sampleDesignState || {};
  const deleted = new Set(state.deleted || []);
  const changed = state.changed || {};
  const present = new Set(data.designs.map((d) => d.id));
  sampleDefaults = new Map();
  for (const design of buildSampleDesigns(data.projects)) {
    sampleDefaults.set(design.id, { selected: design.selected, favourite: design.favourite });
    if (deleted.has(design.id) || present.has(design.id)) continue;
    // A room whose design a person picked keeps only that pick, not the sample default too.
    Object.assign(design, changed[design.id]);
    data.designs.push(design);
  }
  // A real (non-sample) design selected for a room overrides the sample default selection.
  const pickedRooms = new Set(data.designs.filter((d) => !d.sample && d.selected).map((d) => d.roomId));
  for (const d of data.designs) if (d.sample && pickedRooms.has(d.roomId) && !changed[d.id]) d.selected = false;
}

/** What gets written to storage: everything except the rebuilt sample designs, plus the changes made to them. */
function storable(data) {
  const kept = new Set();
  const changed = {};
  for (const d of data.designs) {
    if (!d.sample) continue;
    kept.add(d.id);
    const base = sampleDefaults.get(d.id);
    if (base && (base.selected !== d.selected || base.favourite !== d.favourite)) changed[d.id] = { selected: d.selected, favourite: d.favourite };
  }
  const deleted = [...sampleDefaults.keys()].filter((id) => !kept.has(id));
  const bulkState = {};
  const rest = {};
  for (const key of ["users", "projects"]) {
    const changedBulk = {};
    const keptBulk = new Set();
    for (const x of data[key]) {
      if (!x.bulk) continue;
      keptBulk.add(x.id);
      if (bulkDefaults[key].get(x.id) !== JSON.stringify(x)) changedBulk[x.id] = x;
    }
    bulkState[key] = { changed: changedBulk, deleted: [...bulkDefaults[key].keys()].filter((id) => !keptBulk.has(id)) };
    rest[key] = data[key].filter((x) => !x.bulk);
  }
  return { ...data, ...rest, designs: data.designs.filter((d) => !d.sample), sampleDesignState: { deleted, changed }, bulkState };
}

/** Adds catalogue items introduced after this browser's data was created, keeping the user's own data. */
function migrate(data) {
  let changed = false;
  for (const [key, seed] of [
    ["products", SEED_PRODUCTS],
    ["offers", SEED_OFFERS],
  ]) {
    const ids = new Set(data[key].map((x) => x.id));
    for (const item of seed) {
      if (!ids.has(item.id)) {
        data[key].push(structuredClone(item));
        changed = true;
      }
    }
  }
  // Suppliers: add new ones, and fill fields added later (map location, opening hours) on existing ones.
  for (const seed of SEED_SUPPLIERS) {
    const existing = data.suppliers.find((s) => s.id === seed.id);
    if (!existing) {
      data.suppliers.push(structuredClone(seed));
      changed = true;
    } else {
      for (const field of ["lat", "lng", "hours"]) {
        if (existing[field] == null && seed[field] != null) {
          existing[field] = seed[field];
          changed = true;
        }
      }
    }
  }
  // Sample projects: add coordinates introduced for maps, only where the user hasn't set any.
  for (const seed of SEED_PROJECTS) {
    const existing = data.projects.find((p) => p.id === seed.id);
    if (existing && existing.locationLat == null && seed.locationLat != null && existing.location === seed.location) {
      existing.locationLat = seed.locationLat;
      existing.locationLng = seed.locationLng;
      changed = true;
    }
  }
  // The 500 sample customers for the admin Customers page: add any this browser doesn't have yet.
  const userIds = new Set(data.users.map((u) => u.id));
  for (const sample of buildSampleCustomers()) {
    if (!userIds.has(sample.id)) {
      data.users.push(sample);
      changed = true;
    }
  }
  // Their sample projects, built from the customers as stored here (same join dates); added once.
  if (!data.sampleProjectsAdded) {
    const samples = data.users.filter((u) => u.id.startsWith("u-sample-")).sort((a, b) => a.id.localeCompare(b.id));
    const projectIds = new Set(data.projects.map((p) => p.id));
    for (const project of buildSampleProjects(samples)) {
      if (!projectIds.has(project.id)) data.projects.push(project);
    }
    data.sampleProjectsAdded = true;
    changed = true;
  }
  // Sample rooms get their sample picture (a link to public/sample-rooms). Rooms with an uploaded
  // photo, or whose photo was removed (null), are left alone.
  for (const project of data.projects) {
    if (!project.sample) continue;
    for (const room of project.rooms) {
      if (room.photo === undefined) {
        room.photo = sampleRoomPhoto(room.type, room.colour);
        changed = true;
      }
    }
  }
  // Quotations were removed from the customer app: retire their status and activity entries.
  for (const p of data.projects) {
    if (p.status === "Quotation Ready") {
      p.status = "Design Generated";
      changed = true;
    }
  }
  const activity = data.activity.filter((a) => a.type !== "quotation");
  if (activity.length !== data.activity.length) {
    data.activity = activity;
    changed = true;
  }
  if (changed) {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      // Storage full: keep the upgraded data in memory for this visit; the app still opens.
    }
  }
}

export function saveDb() {
  try {
    localStorage.setItem(KEY, JSON.stringify(storable(db)));
  } catch (err) {
    // The browser's ~5 MB store is full (stress test: about 5,600 projects). Say so instead of failing silently.
    if (err?.name === "QuotaExceededError" || err?.code === 22) {
      throw new MockApiError(507, "Browser storage is full, so this change was not saved. Remove some photos or old projects, or reset the demo data.");
    }
    throw err;
  }
}

export function resetMockDb() {
  db = fresh();
  attachBulk(db);
  attachSampleDesigns(db);
  saveDb();
}

export const uid = (prefix) => `${prefix}-${Math.random().toString(36).slice(2, 9)}`;

/** Simulated network latency so loading states are visible. */
export const delay = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms + Math.random() * 200));

export class MockApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
