/**
 * MOCK DATA: 500 fictional sample customers for the admin Customers page (VITE_USE_MOCK=true only).
 * Generated from a fixed seed, so every browser gets the same people. Emails use the reserved
 * example.com domain. Profile pictures are drawn at render time (PersonAvatar), not stored, so the
 * 500 accounts add only about 120 KB to the 5 MB browser storage.
 */

const FIRST = [
  "Aanya", "Aditi", "Advait", "Akash", "Ananya", "Anika", "Arjun", "Arnav", "Avni", "Bhavya",
  "Chetan", "Deepa", "Dev", "Diya", "Farhan", "Gauri", "Harsh", "Ira", "Ishaan", "Jaya",
  "Kabir", "Kavya", "Krish", "Lakshmi", "Manav", "Meera", "Mihir", "Naina", "Neel", "Nikita",
  "Om", "Pooja", "Pranav", "Priya", "Rahul", "Riya", "Rohit", "Saanvi", "Sahil", "Sana",
  "Shreya", "Siddharth", "Sneha", "Tanvi", "Tara", "Uday", "Vani", "Varun", "Yash", "Zoya",
];
const LAST = [
  "Agarwal", "Bhat", "Chatterjee", "Das", "Desai", "Fernandes", "Gill", "Gowda", "Iyer", "Jain",
  "Joshi", "Kapoor", "Khan", "Kulkarni", "Kumar", "Malhotra", "Menon", "Mishra", "Nair", "Naidu",
  "Pandey", "Patel", "Pillai", "Rao", "Reddy", "Saxena", "Sen", "Shah", "Sharma", "Shetty",
  "Singh", "Sinha", "Thomas", "Varma", "Verma",
];
const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Chennai", "Hyderabad", "Pune", "Kolkata", "Ahmedabad", "Jaipur", "Kochi", "Mysuru", "Chandigarh"];

/** Small seeded random number generator (mulberry32): same seed, same sequence. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const day = 86400000;

export const SAMPLE_CUSTOMER_COUNT = 500;

/** Approximate city centres and a few neighbourhoods, for project locations and the suppliers map. */
const PLACES = {
  Bengaluru: { lat: 12.9716, lng: 77.5946, areas: ["Indiranagar", "Koramangala", "Whitefield", "HSR Layout", "Jayanagar"] },
  Mumbai: { lat: 19.076, lng: 72.8777, areas: ["Andheri West", "Bandra", "Powai", "Thane", "Chembur"] },
  Delhi: { lat: 28.6139, lng: 77.209, areas: ["Dwarka", "Saket", "Vasant Kunj", "Rohini", "Lajpat Nagar"] },
  Chennai: { lat: 13.0827, lng: 80.2707, areas: ["Adyar", "Anna Nagar", "Velachery", "T. Nagar", "OMR"] },
  Hyderabad: { lat: 17.385, lng: 78.4867, areas: ["Gachibowli", "Banjara Hills", "Kondapur", "Madhapur", "Kukatpally"] },
  Pune: { lat: 18.5204, lng: 73.8567, areas: ["Baner", "Kothrud", "Viman Nagar", "Hinjewadi", "Wakad"] },
  Kolkata: { lat: 22.5726, lng: 88.3639, areas: ["Salt Lake", "New Town", "Ballygunge", "Behala", "Garia"] },
  Ahmedabad: { lat: 23.0225, lng: 72.5714, areas: ["Satellite", "Bopal", "Prahlad Nagar", "Navrangpura", "Thaltej"] },
  Jaipur: { lat: 26.9124, lng: 75.7873, areas: ["Malviya Nagar", "Vaishali Nagar", "Mansarovar", "C-Scheme", "Jagatpura"] },
  Kochi: { lat: 9.9312, lng: 76.2673, areas: ["Kakkanad", "Edappally", "Panampilly Nagar", "Vyttila", "Kaloor"] },
  Mysuru: { lat: 12.2958, lng: 76.6394, areas: ["Vijayanagar", "Kuvempunagar", "Gokulam", "Hebbal", "Saraswathipuram"] },
  Chandigarh: { lat: 30.7333, lng: 76.7794, areas: ["Sector 17", "Sector 35", "Sector 44", "Manimajra", "Sector 22"] },
};

/** Project templates: name, property type, budget range (INR) and the rooms it usually covers. */
const PROJECT_TEMPLATES = [
  { name: "2BHK Apartment Interiors", type: "Apartment", min: 400000, max: 900000, rooms: ["Living Room", "Bedroom", "Kitchen"] },
  { name: "3BHK Apartment Makeover", type: "Apartment", min: 700000, max: 1600000, rooms: ["Living Room", "Bedroom", "Bedroom", "Kitchen"] },
  { name: "Modular Kitchen Upgrade", type: "Apartment", min: 150000, max: 450000, rooms: ["Kitchen"] },
  { name: "Master Bedroom Refresh", type: "Apartment", min: 120000, max: 350000, rooms: ["Bedroom"] },
  { name: "Villa Renovation", type: "Villa", min: 1500000, max: 4500000, rooms: ["Living Room", "Dining Room", "Bedroom", "Kitchen"] },
  { name: "Independent House Interiors", type: "Independent House", min: 900000, max: 2500000, rooms: ["Living Room", "Bedroom", "Kitchen", "Bathroom"] },
  { name: "Studio Apartment Setup", type: "Studio", min: 200000, max: 500000, rooms: ["Living Room", "Kitchen"] },
  { name: "Home Office Setup", type: "Apartment", min: 100000, max: 300000, rooms: ["Office"] },
  { name: "Office Fit-out", type: "Office", min: 800000, max: 3000000, rooms: ["Office", "Office", "Other"] },
  { name: "Boutique Store Interiors", type: "Retail Space", min: 600000, max: 2000000, rooms: ["Other"] },
  { name: "Bathroom Remodel", type: "Independent House", min: 80000, max: 250000, rooms: ["Bathroom"] },
  { name: "Living and Dining Revamp", type: "Apartment", min: 250000, max: 700000, rooms: ["Living Room", "Dining Room"] },
];
const ROOM_SIZES = {
  "Living Room": [14, 22, 12, 18],
  Bedroom: [11, 16, 10, 14],
  Kitchen: [8, 14, 7, 11],
  Bathroom: [6, 9, 5, 8],
  "Dining Room": [10, 14, 9, 12],
  Office: [10, 30, 9, 24],
  Other: [15, 40, 12, 30],
};
const ROOM_NAMES = { "Living Room": "Living Room", Bedroom: "Bedroom", Kitchen: "Kitchen", Bathroom: "Bathroom", "Dining Room": "Dining", Office: "Work Area", Other: "Shop Floor" };
const STYLES = ["Modern", "Contemporary", "Minimalist", "Luxury", "Scandinavian", "Traditional", "Industrial"];
const PALETTES = ["warm-neutrals", "earthy-greens", "monochrome", "soft-pastels", "bold-contrast", "terracotta"];
const DESCRIPTIONS = [
  "Warm, practical interiors with plenty of storage.",
  "A fresh look on a sensible budget.",
  "Bright, airy spaces with natural materials.",
  "Clean lines and easy-care finishes for a busy family.",
  "Rework the layout and update all finishes.",
  "Comfortable, durable furniture and better lighting.",
];
/**
 * The sample room picture for a room type and colour palette: one of 42 photo-style JPEGs in
 * public/sample-rooms (about 44 KB each). Rooms store only this short link, not the picture.
 */
export function sampleRoomPhoto(type, colour) {
  const slug = (type || "Other").toLowerCase().replace(/\s+/g, "-");
  return `/sample-rooms/${slug}-${PALETTES.includes(colour) ? colour : "warm-neutrals"}.jpg`;
}

// ---------------------------------------------------------------- 3,000 bulk customers (load-test set)

export const BULK_CUSTOMER_COUNT = 3000;
/** Fixed date the bulk set is built from, so it is identical on every load (only changes to it are stored). */
const BULK_EPOCH = Date.UTC(2026, 11, 4);
const BULK_ROOMS = [
  { name: "Master Bedroom", type: "Bedroom", l: [14, 17], w: [12, 14] },
  { name: "Children's Bedroom", type: "Bedroom", l: [11, 13], w: [10, 12] },
  { name: "Kitchen", type: "Kitchen", l: [10, 13], w: [8, 10] },
];

/** 3,000 fictional customers (ids u-bulk-0001 to u-bulk-3000), password Sample@123. */
export function buildBulkCustomers() {
  const rand = seeded(20261206);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  return Array.from({ length: BULK_CUSTOMER_COUNT }, (_, i) => {
    const n = String(i + 1).padStart(4, "0");
    const first = pick(FIRST);
    const last = pick(LAST);
    return {
      id: `u-bulk-${n}`,
      fullName: `${first} ${last}`,
      email: `${first}.${last}.b${n}@example.com`.toLowerCase(),
      mobile: `${6 + Math.floor(rand() * 4)}${String(Math.floor(rand() * 1e9)).padStart(9, "0")}`,
      password: "Sample@123",
      role: "CUSTOMER",
      city: pick(CITIES),
      active: rand() > 0.05,
      createdAt: new Date(BULK_EPOCH - Math.floor(rand() * 365 * day)).toISOString(),
      bulk: true,
    };
  });
}

/**
 * One project per bulk customer, each with three rooms: Master Bedroom, Children's Bedroom and Kitchen.
 * Every room has a photo (the room's sample picture: in the load test a 24 MB original was shrunk to
 * 1,536 px by the browser before upload) and gets 3 design concepts from buildSampleDesigns.
 */
export function buildBulkProjects(customers) {
  const rand = seeded(20261207);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const between = (lo, hi) => lo + rand() * (hi - lo);
  const types = ["Apartment", "Apartment", "Independent House", "Villa"];
  return customers.map((c) => {
    const n = c.id.slice(7);
    const place = PLACES[c.city] || PLACES.Bengaluru;
    const joined = new Date(c.createdAt).getTime();
    const created = joined + rand() * Math.max(day, BULK_EPOCH - joined);
    const updated = created + rand() * Math.max(0, BULK_EPOCH - created);
    const budget = Math.round(between(600000, 2500000) / 10000) * 10000;
    const cut = rand();
    const shares = [0.42, 0.28, 0.3];
    const id = `p-bulk-${n}`;
    return {
      id,
      ownerId: c.id,
      name: "Family Home Interiors",
      location: `${pick(place.areas)}, ${c.city}`,
      locationLat: Number((place.lat + between(-0.06, 0.06)).toFixed(4)),
      locationLng: Number((place.lng + between(-0.06, 0.06)).toFixed(4)),
      propertyType: pick(types),
      description: "Master bedroom, children's bedroom and kitchen, designed together.",
      budget,
      startDate: new Date(created + between(3, 30) * day).toISOString().slice(0, 10),
      status: STATUS_CUTS.find(([limit]) => cut < limit)[1],
      createdAt: new Date(created).toISOString(),
      updatedAt: new Date(updated).toISOString(),
      rooms: BULK_ROOMS.map((r, j) => {
        const style = pick(STYLES);
        const colour = pick(PALETTES);
        return {
          id: `r-bulk-${n}-${j + 1}`,
          name: r.name,
          type: r.type,
          length: Math.round(between(r.l[0], r.l[1])),
          width: Math.round(between(r.w[0], r.w[1])),
          height: 10,
          unit: "ft",
          style,
          colour,
          budget: Math.round((budget * shares.at(j)) / 1000) * 1000,
          photo: sampleRoomPhoto(r.type, colour),
        };
      }),
      bulk: true,
    };
  });
}

/** The three design concepts every room gets, as in the backend's DesignPromptBuilder. */
const CONCEPTS = [
  { key: "signature", label: "Signature", summary: "The full look: tailored curtains, layered warm lighting and finishing decor in the room's palette." },
  { key: "soft", label: "Soft", summary: "A lighter, calmer take: paler tones, airy fabrics, a soft rug and diffused daylight." },
  { key: "statement", label: "Statement", summary: "A bold feature wall in the accent colour, a deeper floor and brass pendant lights." },
];

/**
 * Three sample design concepts (Signature, Soft, Statement) for every sample room, each with one of the
 * 126 concept pictures in public/sample-designs. These are drawn renders, NOT AI output: `sample: true`
 * makes the app label them "Sample concept". They are rebuilt on load rather than stored (mockDb).
 * Projects already at "Design Generated" or "Completed" have their Signature concept selected.
 */
export function buildSampleDesigns(projects) {
  const designs = [];
  for (const p of projects) {
    if (!p.sample && !p.bulk) continue;
    const decided = p.status === "Design Generated" || p.status === "Completed";
    for (const room of p.rooms) {
      if (!room.id.startsWith("r-sample-") && !room.id.startsWith("r-bulk-")) continue;
      const slug = (room.type || "Other").toLowerCase().replace(/\s+/g, "-");
      const palette = PALETTES.includes(room.colour) ? room.colour : "warm-neutrals";
      for (const c of CONCEPTS) {
        designs.push({
          id: `d-${room.id.slice(2)}-${c.key}`,
          projectId: p.id,
          roomId: room.id,
          title: `${c.label} ${room.style} ${room.type}`,
          style: room.style,
          palette,
          mode: "dimension",
          variant: c.key,
          favourite: false,
          selected: decided && c.key === "signature",
          imageUrl: `/sample-designs/${slug}-${palette}-${c.key}.jpg`,
          source: "Sample concept picture (not AI)",
          createdAt: p.updatedAt,
          summary: c.summary,
          sample: true,
        });
      }
    }
  }
  return designs;
}

/** Draft 20%, In Progress 40%, Design Generated 25%, Completed 15%. */
const STATUS_CUTS = [
  [0.2, "Draft"],
  [0.6, "In Progress"],
  [0.85, "Design Generated"],
  [1, "Completed"],
];

/**
 * Builds 0 to 3 sample projects (with 1 to 4 rooms each) for each sample customer.
 * Each project starts after its owner joined. About 650 projects, about 0.5 MB of browser storage.
 */
export function buildSampleProjects(customers, now = Date.now()) {
  const rand = seeded(20261205);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const between = (lo, hi) => lo + rand() * (hi - lo);
  const projects = [];
  for (const c of customers) {
    const r = rand();
    const count = r < 0.2 ? 0 : r < 0.65 ? 1 : r < 0.9 ? 2 : 3;
    const joined = new Date(c.createdAt).getTime();
    for (let k = 1; k <= count; k++) {
      const t = pick(PROJECT_TEMPLATES);
      const place = PLACES[c.city] || PLACES.Bengaluru;
      const budget = Math.round(between(t.min, t.max) / 10000) * 10000;
      const created = joined + rand() * Math.max(day, now - joined);
      const updated = created + rand() * Math.max(0, now - created);
      const cut = rand();
      const status = STATUS_CUTS.find(([limit]) => cut < limit)[1];
      const id = `p-${c.id.replace("u-", "")}-${k}`;
      const shares = t.rooms.map(() => 0.6 + rand());
      const total = shares.reduce((s, x) => s + x, 0);
      const seen = {};
      projects.push({
        id,
        ownerId: c.id,
        name: t.name,
        location: `${pick(place.areas)}, ${c.city}`,
        locationLat: Number((place.lat + between(-0.06, 0.06)).toFixed(4)),
        locationLng: Number((place.lng + between(-0.06, 0.06)).toFixed(4)),
        propertyType: t.type,
        description: pick(DESCRIPTIONS),
        budget,
        startDate: new Date(created + between(3, 30) * day).toISOString().slice(0, 10),
        status,
        createdAt: new Date(created).toISOString(),
        updatedAt: new Date(updated).toISOString(),
        rooms: t.rooms.map((type, j) => {
          const [l1, l2, w1, w2] = ROOM_SIZES[type];
          seen[type] = (seen[type] || 0) + 1;
          const style = pick(STYLES);
          const colour = pick(PALETTES);
          return {
            id: `r-${id.slice(2)}-${j + 1}`,
            name: seen[type] > 1 ? `${ROOM_NAMES[type]} ${seen[type]}` : ROOM_NAMES[type],
            type,
            length: Math.round(between(l1, l2)),
            width: Math.round(between(w1, w2)),
            height: 10,
            unit: "ft",
            style,
            colour,
            budget: Math.round((budget * shares.at(j)) / total / 1000) * 1000,
            photo: sampleRoomPhoto(type, colour),
          };
        }),
        sample: true,
      });
    }
  }
  return projects;
}

/** Builds the sample customers. `now` fixes the join dates relative to when the data is created. */
export function buildSampleCustomers(now = Date.now()) {
  const rand = seeded(20261204);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  return Array.from({ length: SAMPLE_CUSTOMER_COUNT }, (_, i) => {
    const n = String(i + 1).padStart(3, "0");
    const first = pick(FIRST);
    const last = pick(LAST);
    return {
      id: `u-sample-${n}`,
      fullName: `${first} ${last}`,
      email: `${first}.${last}.${n}@example.com`.toLowerCase(),
      mobile: `${6 + Math.floor(rand() * 4)}${String(Math.floor(rand() * 1e9)).padStart(9, "0")}`,
      password: "Sample@123",
      role: "CUSTOMER",
      city: pick(CITIES),
      active: rand() > 0.08,
      createdAt: new Date(now - Math.floor(rand() * 365 * day) - Math.floor(rand() * day)).toISOString(),
      sample: true,
    };
  });
}
