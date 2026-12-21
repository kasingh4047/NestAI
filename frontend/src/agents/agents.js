/**
 * The six NestAI agents. Each has a free "demo brain": rules that read the message, pick tools and write the
 * answer from the results. No AI key is needed and nothing is invented: every number comes from the app's data.
 * Swap `brain` for a real-AI brain later (see runtime.js); tools and screens stay the same.
 */
import { COLOUR_PALETTES, INTERIOR_STYLES } from "../utils/constants";
import { formatCurrency, formatDate } from "../utils/format";
import { computeBudget } from "../utils/budget";
import { directionsUrl } from "../utils/location";

// ---------------------------------------------------------------- reading the message

const has = (m, ...words) => words.some((w) => m.includes(w));
const words = (s) => (s || "").toLowerCase().split(/[^a-z0-9']+/).filter((w) => w.length > 2);

const ROOM_WORDS = { bedroom: "Bedroom", bed: "Bedroom", kitchen: "Kitchen", living: "Living Room", lounge: "Living Room", bath: "Bathroom", bathroom: "Bathroom", toilet: "Bathroom", dining: "Dining Room", office: "Office", study: "Office" };
const PALETTE_WORDS = [
  [["warm", "neutral", "beige", "cream"], "warm-neutrals"],
  [["green", "earthy", "sage", "natural"], "earthy-greens"],
  [["grey", "gray", "mono", "black and white", "white"], "monochrome"],
  [["pastel", "pink", "light blue", "soft colour", "soft color"], "soft-pastels"],
  [["bold", "contrast", "navy", "dark", "dramatic"], "bold-contrast"],
  [["terracotta", "orange", "rust", "clay", "sun"], "terracotta"],
];
const VARIANTS = ["signature", "soft", "statement"];

function pickRoom(project, m, memory) {
  const rooms = project?.rooms || [];
  const byName = rooms.find((r) => m.includes(r.name.toLowerCase()));
  if (byName) return byName;
  for (const [word, type] of Object.entries(ROOM_WORDS)) {
    if (m.includes(word)) {
      const byType = rooms.filter((r) => r.type === type);
      if (byType.length) return (m.includes("child") || m.includes("kid") ? byType.find((r) => /child|kid/i.test(r.name)) : null) || byType[0];
    }
  }
  return rooms.find((r) => r.id === memory.roomId) || rooms[0];
}

const pickStyle = (m, fallback) => INTERIOR_STYLES.find((s) => m.includes(s.toLowerCase())) || fallback || "Modern";
const pickPalette = (m, fallback) => PALETTE_WORDS.find(([keys]) => keys.some((k) => m.includes(k)))?.[1] || fallback || "warm-neutrals";
const paletteName = (id) => COLOUR_PALETTES.find((p) => p.id === id)?.name || id;
const pickVariant = (m) => VARIANTS.find((v) => m.includes(v));
const money = (n) => (n == null ? "—" : formatCurrency(n));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** The product words in a shopping question: "find cheaper vitrified tiles online" -> "vitrified tiles". */
function productQuery(m) {
  const stop = new Set(
    // Location words ("near my site", "close to home") are about where, not what.
    "find search cheaper cheapest cheap online buy price prices of for the a an me my can get where near nearby show compare best some any want need look looking store stores shop shops please this that these those available availability stock sell sells sold who which there here from what whats tell know does have has get buying purchase how much cost costs will would size sized rate rates rupees estimate estimated estimation estimates approx approximately roughly site project home house location current close around office place area shape shaped offline off line in-store instore physical showroom outlet store picture pictures photo photos image images pic pics look looks like see view show only just all every any kind kinds type types different master bedroom bedrooms room rooms living hall lounge guest children kids child bathroom".split(" "),
  );
  return words(m).filter((w) => !stop.has(w)).join(" ");
}

/**
 * Finds the project AND room the message is about, looking at every project's rooms first:
 * "my bedroom" should find the room "Master Bedroom", not a project that happens to be called "Guest Bedroom".
 * Returns { project, room } where room is null if the message names no room.
 */
function locate(projects, m, memory) {
  let best = null;
  let bestScore = 0;
  for (const p of projects) {
    const projectWords = words(p.name).filter((w) => m.includes(w)).length;
    for (const r of p.rooms || []) {
      let score = 0;
      if (m.includes(r.name.toLowerCase())) score += 5;
      for (const [word, type] of Object.entries(ROOM_WORDS)) if (m.includes(word) && r.type === type) score = Math.max(score, 3);
      if (score && /child|kid/.test(m) && /child|kid/i.test(r.name)) score += 2;
      if (score) score += projectWords + (p.id === memory.projectId ? 0.5 : 0);
      if (score > bestScore) [best, bestScore] = [{ project: p, room: r }, score];
    }
  }
  if (best) return best;
  const named = projects.map((p) => ({ p, s: words(p.name).filter((w) => m.includes(w)).length })).sort((a, b) => b.s - a.s)[0];
  const project = (named.s > 0 && named.p) || projects.find((p) => p.id === memory.projectId) || projects.find((p) => p.rooms?.length) || projects[0];
  return { project, room: null };
}

async function withProject(act, m, ctx) {
  const projects = await act("listProjects");
  if (!projects.length) return { projects, project: null, room: null };
  const { project, room } = locate(projects, m, ctx.memory);
  ctx.memory.projectId = project.id;
  if (room) ctx.memory.roomId = room.id;
  return { projects, project, room };
}

const NO_PROJECTS = { text: "You don't have any projects yet. Create one in **My Projects** (add its rooms), then ask me again.", suggestions: [] };

// ---------------------------------------------------------------- design knowledge (used by the demo brain)

/** A question asks for advice; anything else is a request to do something. */
const isQuestion = (msg) => /\?\s*$/.test(msg) || /^(what|which|how|should|can|could|is|are|why|do|does|will|would|suggest|recommend|tell me|give me|any)\b/i.test(msg.trim());

const adviceKey = (room) => (/child|kid/i.test(room.name) ? "Kids" : room.type);
const STYLE_ADVICE = {
  "Living Room": { styles: ["Modern", "Contemporary"], palettes: ["warm-neutrals", "bold-contrast"], why: "A living room is used by everyone, so a calm base with one bold accent (a feature wall or rug) works well." },
  Bedroom: { styles: ["Scandinavian", "Minimalist"], palettes: ["earthy-greens", "warm-neutrals"], why: "Bedrooms should feel restful: soft, natural colours and little clutter help you sleep." },
  Kids: { styles: ["Scandinavian", "Modern"], palettes: ["soft-pastels", "earthy-greens"], why: "For children, choose washable paint, rounded furniture edges and storage they can reach." },
  Kitchen: { styles: ["Modern", "Minimalist"], palettes: ["monochrome", "warm-neutrals"], why: "Kitchens work hard: handle-less cabinets and easy-clean surfaces keep them looking new." },
  Bathroom: { styles: ["Minimalist", "Modern"], palettes: ["monochrome", "soft-pastels"], why: "Use anti-skid floor tiles and good ventilation; light colours make a small bathroom feel larger." },
  "Dining Room": { styles: ["Contemporary", "Scandinavian"], palettes: ["terracotta", "warm-neutrals"], why: "Warm colours make meals feel welcoming; a pendant light over the table sets the mood." },
  Office: { styles: ["Industrial", "Modern"], palettes: ["earthy-greens", "bold-contrast"], why: "Greens are easy on the eyes for long work; plan task lighting and cable management." },
  Other: { styles: ["Contemporary", "Modern"], palettes: ["warm-neutrals", "bold-contrast"], why: "A neutral base keeps the focus on what the space is for." },
};
const sizeNote = (area, unit) => {
  const small = unit === "m" ? 10 : 110;
  const large = unit === "m" ? 23 : 250;
  if (!area) return "";
  if (area < small) return "That's a small room: keep furniture light and use built-in storage.";
  if (area > large) return "That's a large room: you can create zones and use statement pieces.";
  return "That's a comfortable, medium-sized room.";
};
const CONCEPT_TEXT =
  "Every design request makes **3 concepts**:\n• **Signature** follows your brief closely: the full look.\n• **Soft** is lighter and calmer, and usually the **cheapest**.\n• **Statement** is bolder, with a feature wall and contrasting accents.";
/**
 * Common Indian furniture sizes (feet: width x depth) and the walking space each needs around it.
 * clear = [sides, front/foot]: beds need room on both sides (for two people) and at the foot.
 */
const FURNITURE = {
  bed: {
    noun: "bed",
    clear: [2, 2],
    options: [
      { key: "single", name: "Single", w: 3, d: 6.5, sleeps: 1 },
      { key: "double", name: "Double", w: 4.5, d: 6.25, sleeps: 2 },
      { key: "queen", name: "Queen", w: 5, d: 6.5, sleeps: 2 },
      { key: "king", name: "King", w: 6, d: 6.5, sleeps: 2 },
    ],
  },
  sofa: {
    noun: "sofa",
    clear: [1, 3],
    options: [
      { key: "2-seater", name: "2-seater", w: 5, d: 3, seats: 2 },
      { key: "3-seater", name: "3-seater", w: 7, d: 3, seats: 3 },
      { key: "l-shape", name: "L-shaped", w: 8, d: 6, seats: 5 },
    ],
  },
  dining: {
    noun: "dining table",
    clear: [2.5, 5], // chairs on all sides: 2.5 ft each side, 2.5 ft at each end
    options: [
      { key: "4", name: "4-seater", w: 4, d: 3, seats: 4 },
      { key: "6", name: "6-seater", w: 6, d: 3, seats: 6 },
      { key: "8", name: "8-seater", w: 8, d: 3.5, seats: 8 },
    ],
  },
  wardrobe: {
    noun: "wardrobe",
    clear: [0, 2.5],
    options: [
      { key: "2-door", name: "2-door", w: 3, d: 2 },
      { key: "3-door", name: "3-door", w: 4.5, d: 2 },
      { key: "4-door", name: "4-door", w: 6, d: 2 },
    ],
  },
  desk: {
    noun: "desk",
    clear: [1, 3],
    options: [
      { key: "small", name: "Small (4 ft)", w: 4, d: 2 },
      { key: "large", name: "Large (5 ft)", w: 5, d: 2.5 },
    ],
  },
};
const FURNITURE_WORDS = [
  [["bed", "queen", "king size", "king-size", "cot", "mattress"], "bed"],
  [["sofa", "couch", "sectional"], "sofa"],
  [["dining table", "dinner table", "table for", "seater table"], "dining"],
  [["wardrobe", "almirah", "cupboard"], "wardrobe"],
  [["desk", "study table", "work table"], "desk"],
];
// Whole words only: "bed" must not match "bedroom".
const whichFurniture = (m) => FURNITURE_WORDS.find(([keys]) => keys.some((k) => new RegExp(`\\b${k.replace(/[-]/g, "\\-")}\\b`).test(m)))?.[1];

/** Does a piece fit the room with its walking space? Tries both ways round. Returns how much floor is left. */
function fitCheck(room, piece, clear) {
  const toFt = room.unit === "m" ? 3.281 : 1;
  const L = Number(room.length) * toFt;
  const W = Number(room.width) * toFt;
  const needW = piece.w + 2 * clear[0];
  const needD = piece.d + clear[1];
  const fits = (needW <= L && needD <= W) || (needW <= W && needD <= L);
  const tight = !fits && ((piece.w + clear[0] <= L && piece.d + clear[1] / 2 <= W) || (piece.w + clear[0] <= W && piece.d + clear[1] / 2 <= L));
  const leftPct = Math.round((1 - (needW * needD) / (L * W)) * 100);
  return { fits, tight, leftPct, L, W };
}

const clearTextFor = (kind, f) =>
  kind === "bed" ? "2 ft of walking space on both sides and at the foot" : kind === "dining" ? "2.5 ft all round for pulling out chairs" : `${f.clear[1]} ft of space in front${f.clear[0] ? ` and ${f.clear[0]} ft at the sides` : ""}`;

function furnitureAdvice(room, m, kind) {
  const f = FURNITURE[kind];
  const people = Number((m.match(/\b(\d+)\s*(people|persons|person|adults|members|of us)\b/) || [])[1]) || (has(m, "couple", "two of us", "two people", "both of us") ? 2 : null);
  const asked = f.options.filter((o) => m.includes(o.key) || m.includes(o.name.toLowerCase()));
  const options = asked.length >= 1 ? asked : f.options;
  const checked = options.map((o) => ({ o, ...fitCheck(room, o, f.clear) }));
  const good = checked.filter((c) => c.fits && c.leftPct >= 40);
  const ok = checked.filter((c) => c.fits);
  // Biggest piece that still leaves at least 40% of the floor free; else the biggest that fits at all.
  const biggest = (list) => [...list].sort((a, b) => b.o.w * b.o.d - a.o.w * a.o.d)[0];
  let pick = biggest(good.length ? good : ok);
  let alternative = null;
  if (!pick) {
    // None of the sizes asked about fits: suggest the largest size of any kind that does.
    const all = f.options.map((o) => ({ o, ...fitCheck(room, o, f.clear) })).filter((c) => c.fits);
    alternative = biggest(all);
    pick = [...checked].sort((a, b) => a.o.w * a.o.d - b.o.w * b.o.d)[0];
    if (alternative && !checked.some((c) => c.o.key === alternative.o.key)) checked.push(alternative);
  }
  const label = (o) => `${o.name.toLowerCase().replace(/^l-/, "L-")} ${f.noun}`;
  const article = (o) => (/^[aeiou8]/i.test(o.name) || /^l-/i.test(o.name) ? "an" : "a");
  const dims = `${Math.round(checked[0].L * 10) / 10} × ${Math.round(checked[0].W * 10) / 10} ft`;

  const rows = checked.map((c) => [
    `${c.o.name} ${f.noun} (${c.o.w} × ${c.o.d} ft)`,
    c.fits ? (c.leftPct >= 40 ? `fits well, ${c.leftPct}% floor free` : `fits, but only ${c.leftPct}% floor free`) : c.tight ? "tight: little walking space" : "too big for this room",
  ]);
  // Yes/no question about one size ("Will a king bed fit?") -> answer yes or no first, nothing extra.
  const yesNo = asked.length === 1 && /^(will|can|does|would|could|is|do)\b/.test(m.trim());
  if (yesNo) {
    const c = checked[0];
    const size = `${c.o.w} × ${c.o.d} ft`;
    const text = c.fits
      ? `**Yes.** ${article(c.o) === "an" ? "An" : "A"} ${label(c.o)} (${size}) fits in **${room.name}** (${dims}) with ${clearTextFor(kind, f)}, leaving about **${c.leftPct}%** of the floor free${c.leftPct < 40 ? ", so the room will feel quite full" : ""}.`
      : `**No.** ${article(c.o) === "an" ? "An" : "A"} ${label(c.o)} (${size}) is too big for **${room.name}** (${dims}) once you leave ${clearTextFor(kind, f)}.` +
        (alternative ? ` ${article(alternative.o) === "an" ? "An" : "A"} **${label(alternative.o)}** would fit.` : "");
    const note = kind === "bed" && room.type !== "Bedroom" ? ` (Note: ${room.name} is a ${room.type.toLowerCase()}, not a bedroom.)` : "";
    return { text: text + note, cards: [{ type: "rows", title: `Will it fit ${room.name}?`, rows }], suggestions: [`Where can I buy ${article(c.o)} ${label(c.o)}?`, `Which ${f.noun} suits my ${room.name.toLowerCase()}?`] };
  }

  let why = "";
  if (kind === "bed" && room.type !== "Bedroom") why += ` (Note: ${room.name} is a ${room.type.toLowerCase()}, not a bedroom.)`;
  if (alternative) why += ` ${article(alternative.o) === "an" ? "An" : "A"} **${label(alternative.o)}** fits instead${alternative.leftPct >= 40 ? ", with room to spare" : ", but it fills most of the room"}.`;
  // Talk about two sleepers only when the person mentioned people, or compared queen and king.
  else if (kind === "bed" && pick.o.sleeps >= 2 && (people >= 2 || (asked.some((o) => o.key === "queen") && asked.some((o) => o.key === "king")))) {
    const per = (o) => Math.round((o.w * 12) / 2);
    why += ` For 2 people a ${pick.o.name.toLowerCase()} bed gives each person about **${per(pick.o)} inches** of width` + (pick.o.key === "king" ? " (a queen gives 30), so you won't disturb each other." : pick.o.key === "queen" ? " (a king would give 36, but needs more room)." : ".");
  } else if (kind === "bed" && people >= 2 && pick.o.sleeps < 2) {
    why += ` A ${pick.o.name.toLowerCase()} bed sleeps one person; for ${people} people the room needs space for a double or larger.`;
  } else if (people && pick.o.seats) {
    why += pick.o.seats >= people ? ` It seats ${pick.o.seats}, enough for ${people}.` : ` It seats only ${pick.o.seats}; for ${people} people you'd need a bigger room.`;
  }
  const clearText = clearTextFor(kind, f);
  return {
    text:
      (pick.fits
        ? `For **${room.name}** (${dims}) I'd choose ${article(pick.o)} **${label(pick.o)}**.`
        : `${article(pick.o) === "an" ? "An" : "A"} ${label(pick.o)} is too big for **${room.name}** (${dims}) once you leave walking space.`) +
      why +
      ` I allowed ${clearText}.`,
    cards: [{ type: "rows", title: `Which ${f.noun} fits ${room.name}?`, rows }],
    suggestions: [`Where can I buy ${article((alternative || pick).o)} ${label((alternative || pick).o)}?`, `What style suits my ${room.name.toLowerCase()}?`],
  };
}

const TIPS = [
  { keys: ["storage", "clutter", "space saving", "cupboard", "wardrobe"], text: "Storage tips: use full-height wardrobes, beds with hydraulic storage, wall shelves above desks, and drawers under window seats. Closed storage looks tidier than open shelves." },
  { keys: ["lighting", "light", "lamp", "bright", "dark"], text: "Lighting tips: mix three kinds: ceiling light for the whole room, task light (desk, kitchen counter, reading), and warm accent light (lamps, LED strips). Warm white (2700–3000 K) feels cosy; cool white suits kitchens and study areas." },
  { keys: ["small", "tiny", "compact"], text: "Small-room tips: light colours, one large mirror, furniture on legs (you see more floor), built-in storage, and one strong accent instead of many small ones." },
  { keys: ["kid", "child", "children", "baby"], text: "Kids' room tips: washable matt paint, rounded furniture edges, storage at their height, a soft rug, and furniture that can grow with them." },
  { keys: ["save", "cheap", "low cost", "affordable", "economical"], text: "Money-saving tips: choose the Soft concept (usually cheapest), laminate instead of veneer, paint instead of wallpaper, and buy in one order per supplier to save on delivery." },
  { keys: ["plant", "green", "nature"], text: "Plant tips: snake plants and pothos are easy and like indirect light; group 2–3 plants of different heights for a natural look." },
  { keys: ["floor", "tile", "flooring"], text: "Flooring tips: vitrified tiles are tough and cheap for living areas; anti-skid tiles for bathrooms; engineered wood or SPC vinyl feel warmer in bedrooms." },
  { keys: ["paint", "wall", "wallpaper"], text: "Wall tips: matt or satin emulsion hides marks; one feature wall in a deeper colour adds interest; use a primer coat first for an even finish." },
];

// ---------------------------------------------------------------- 1. Design assistant

/** "Add design for all rooms", "design every room", "create designs for the whole house". */
const isDesignAll = (m) =>
  has(m, "design", "concept") &&
  (/\b(all|every|each|whole|entire)\s+(the\s+|my\s+|of\s+the\s+)?(rooms?|project|house|home|flat|apartment|villa)\b/.test(m) || /\ball\s+(the\s+)?rooms\b/.test(m)) &&
  !has(m, "shopping list", "estimat", "cost", "price", "budget");

/**
 * Design cards, one per room, with a "Choose" button under each concept. The button sends
 * Choose "<design>" for "<room>" in "<project>", so choosing still asks for confirmation first.
 */
const designCardsWithChoice = (project, results) =>
  results
    .filter((r) => r.designs.length)
    .map((r) => ({
      type: "designs",
      title: `${r.room.name}${r.room.budget ? ` · budget ${money(r.room.budget)}` : ""}`,
      designs: r.designs,
      roomType: r.room.type,
      choose: r.designs.map((d) => `Choose "${d.title}" for "${r.room.name}" in "${project.name}"`),
    }));

async function designAllReply(msg, ctx, act) {
  const m = msg.toLowerCase();
  const { project } = await withProject(act, m, ctx);
  if (!project) return NO_PROJECTS;
  // A project named in full wins ("design all rooms in "Farm House"").
  const projects = await act("listProjects");
  const target = projects.filter((p) => m.includes(p.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0] || project;
  if (!target.rooms?.length) return { text: `**${target.name}** has no rooms yet. Add rooms first, for example *Add a kitchen and 2 bedrooms to "${target.name}"*.` };
  // A style or colour named in the message is used for every room; otherwise each room keeps its own.
  const style = INTERIOR_STYLES.find((s) => m.includes(s.toLowerCase())) || null;
  const palette = PALETTE_WORDS.find(([keys]) => keys.some((k) => m.includes(k)))?.[1] || null;
  const results = await act("designAllRooms", { projectId: target.id, projectName: target.name, rooms: target.rooms, style, palette: style || palette ? palette || "warm-neutrals" : null, instructions: msg });
  ctx.memory.projectId = target.id;
  const made = results.reduce((s, r) => s + r.designs.length, 0);
  const failed = results.filter((r) => r.error);
  const live = results.some((r) => r.live);
  return {
    text:
      `Created **${made} design concepts** for **${target.name}**: ` +
      (results.length - failed.length === 1 ? `3 for ${results.find((r) => !r.error).room.name}` : `3 for each of ${results.length - failed.length} rooms`) +
      (style ? `, all ${style}` : ", each in its room's own style") +
      ". " +
      (live ? "" : "The AI image service isn't set up, so these are **sample illustrations**, not AI pictures. ") +
      (failed.length ? `${failed.map((r) => r.room.name).join(", ")} could not be designed: ${failed[0].error} ` : "") +
      "\n**Now choose one design for each room:** tap **Choose** under the one you like. I'll ask you to confirm each choice before saving it.",
    cards: designCardsWithChoice(target, results),
    suggestions: ["Which design should I choose?", "Add to budget", "Give me the estimation"],
  };
}

/**
 * "Which rooms are pending for design?", "design status", "rooms without a design".
 * Not for costs: "pending budget" stays with the Budget assistant.
 */
const isDesignStatus = (m) =>
  has(m, "design", "concept") &&
  (/\b(pending|remaining|left|status|progress|not (yet )?(chosen|selected|designed|done)|without (a |any )?designs?|still (to|need)|yet to)\b/.test(m) ||
    /\bwhich rooms?\b.*\b(designs?|chosen|choose|selected)\b/.test(m) ||
    /\brooms?\b.*\b(have|has|got)\s+(no|a)\s+designs?\b/.test(m)) &&
  !has(m, "estimat", "cost", "price", "budget", "shopping");

/** "Design the pending rooms", "create designs for the remaining rooms": a request to do, not a question. */
const isDesignPendingAction = (m) => /^(please\s+)?(design|create|make|add|generate|do)\b/.test(m.trim()) && /\b(pending|remaining|rest|other|left)\b/.test(m) && !isQuestion(m);

const isDesignPending = (m) => isDesignStatus(m) || (isDesignPendingAction(m) && has(m, "design", "concept") && /\brooms?\b/.test(m));

/** Each room's design state: chosen (with the design), waiting for a choice, or no designs yet. */
async function designStatusOf(project, act) {
  const all = await act("listDesigns", { projectId: project.id });
  return project.rooms.map((room) => {
    const designs = all.filter((d) => d.roomId === room.id);
    const chosen = designs.find((d) => d.selected) || null;
    return { room, designs, chosen, state: chosen ? "chosen" : designs.length ? "choose" : "none" };
  });
}

async function designStatusReply(msg, ctx, act) {
  const m = msg.toLowerCase();
  const { projects, project } = await withProject(act, m, ctx);
  if (!project) return NO_PROJECTS;
  const target = projects.filter((p) => m.includes(p.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0] || project;
  ctx.memory.projectId = target.id;
  if (!target.rooms?.length) return { text: `**${target.name}** has no rooms yet. Add rooms first, for example *Add a kitchen and 2 bedrooms to "${target.name}"*.` };
  const q = (s) => `"${s}"`;
  let status = await designStatusOf(target, act);

  // "Design the pending rooms" -> 3 concepts for each room that has none yet (asks first).
  if (isDesignPendingAction(m)) {
    const none = status.filter((s) => s.state === "none").map((s) => s.room);
    if (!none.length) {
      const toChoose = status.filter((s) => s.state === "choose");
      return {
        text: toChoose.length
          ? `Every room in **${target.name}** already has designs. Still to choose: **${toChoose.map((s) => s.room.name).join(", ")}**. Tap **Choose** under a design.`
          : `Every room in **${target.name}** already has a chosen design.`,
        cards: designCardsWithChoice(target, toChoose.map((s) => ({ room: s.room, designs: s.designs.slice(0, 3) }))),
        suggestions: ["Add to budget", "Give me the estimation"],
      };
    }
    const results = await act("designAllRooms", { projectId: target.id, projectName: target.name, rooms: none, style: null, palette: null, instructions: msg });
    const made = results.reduce((s, r) => s + r.designs.length, 0);
    return {
      text: `Created **${made} design concepts** for the pending rooms of **${target.name}**: ${results.filter((r) => r.designs.length).map((r) => r.room.name).join(", ")}.\n**Now choose one design for each room:** tap **Choose** under the one you like.`,
      cards: designCardsWithChoice(target, results),
      suggestions: [`Which rooms are pending for design in ${q(target.name)}?`, "Add to budget"],
    };
  }

  const chosen = status.filter((s) => s.state === "chosen");
  const toChoose = status.filter((s) => s.state === "choose");
  const none = status.filter((s) => s.state === "none");
  const pendingCount = toChoose.length + none.length;
  const LABEL = { chosen: "✓ Chosen", choose: "Choose a design", none: "No designs yet" };
  const card = {
    type: "rows",
    title: `Design status · ${target.name}`,
    rows: status.map((s) => [
      s.room.name,
      LABEL[s.state],
      s.state === "chosen" ? s.chosen.title : s.state === "choose" ? `${s.designs.length} design${s.designs.length === 1 ? "" : "s"} ready, none chosen` : "Pending: design this room first",
    ]),
    rowActions: status.map((s) => (s.state === "none" ? { label: `Design ${s.room.name}`, send: `Design my ${s.room.name.toLowerCase()} in ${q(target.name)}`, tone: "go" } : null)),
    actions: none.length > 1 ? [{ label: "Design all pending rooms", send: `Design the pending rooms in ${q(target.name)}` }] : [],
  };
  const text = !pendingCount
    ? `${status.length === 1 ? `The only room in **${target.name}** has` : `All **${status.length}** rooms in **${target.name}** have`} a chosen design. Nothing is pending. Say *"Add to budget"* to put their shopping lists in the budget.`
    : `**${target.name}**: ${chosen.length} of ${status.length} rooms ${chosen.length === 1 ? "has" : "have"} a chosen design. **${pendingCount} pending:**\n` +
      (toChoose.length ? `• **Choose a design** for: ${toChoose.map((s) => s.room.name).join(", ")} (tap **Choose** below)\n` : "") +
      (none.length ? `• **No designs yet**: ${none.map((s) => s.room.name).join(", ")}` : "");
  return {
    text: text.trimEnd(),
    cards: [card, ...designCardsWithChoice(target, toChoose.map((s) => ({ room: s.room, designs: s.designs.slice(0, 3) })))],
    suggestions: [
      ...(none.length ? [`Design the pending rooms in ${q(target.name)}`] : []),
      ...(!pendingCount ? ["Add to budget"] : []),
      ...projects.filter((p) => p.id !== target.id).slice(0, 1).map((p) => `Which rooms are pending for design in ${q(p.name)}?`),
    ],
  };
}

const designAssistant = {
  id: "design",
  name: "Design assistant",
  audience: "customer",
  intro: "Ask me for ideas or tell me what to design. For example: *\"What style suits my bedroom?\"* or *\"Design my kitchen, modern, warm colours\"*.",
  suggestions: ["Show my rooms", "What style suits my bedroom?", "Design my living room, modern, warm colours", "Which design should I choose?"],
  keywords: ["design", "style", "colour", "color", "palette", "concept", "decor", "theme", "redesign", "look", "furniture", "tips", "lighting", "storage", "fit", "suit", "size", "big", "room", "bed", "sofa", "wardrobe", "desk", "idea"],
  async brain(msg, ctx, act) {
    const m = msg.toLowerCase();
    if (/^(hi|hello|hey|namaste|good (morning|afternoon|evening))\b/.test(m) || has(m, "what can you do", "help me", "who are you", "what do you do")) {
      return {
        text:
          "Hello! I'm your NestAI Assistant. I can:\n" +
          "• **create and change projects**: name, budget, location, add or remove rooms\n" +
          "• **design** a room (3 concepts), suggest a style and colours, and help you **choose**\n" +
          "• give the **estimate** for every room, check your **budget**, make a **shopping list**\n" +
          "• find **prices** and **where to buy** materials and furniture near you\n" +
          "• **plan** your project with dates, and give **tips**",
        suggestions: ["Create a new project", "Give me the estimation", "Design my master bedroom", "Plan my project"],
      };
    }
    // "Which rooms are pending for design?" -> each room's state; "Design the pending rooms" -> designs for those without any.
    if (isDesignPending(m)) return designStatusReply(msg, ctx, act);
    // "Add design for all rooms" -> 3 concepts for every room (asks first), then a Choose button under each.
    if (isDesignAll(m)) return designAllReply(msg, ctx, act);
    // "Create a project with 3 bedrooms" belongs to the Project planner.
    if (isCreateProject(m)) return { fallback: true, text: "" };
    // Whole-project budget questions, and where-to-buy questions, belong to the Budget & shopping assistant.
    if (has(m, "within budget", "over budget", "my budget", "total budget", "project budget")) return { fallback: true, text: "" };
    if (has(m, "available", "availability", "in stock", "who sells", "buy ", "purchase", "cheaper") || (m.includes("where") && has(m, "get", "find", "shop", "store", "sell", "plywood", "tile", "paint"))) {
      return { fallback: true, text: "" };
    }
    // Pictures of a product belong to Budget & shopping: "show me the picture of sofa", "show me beds",
    // even "bed pictures for my master bedroom". Only room designs ("show me the designs") stay here.
    // Whole words, plurals allowed: "bed"/"beds" count, "bedroom" does not.
    if (
      has(m, "picture", "photo", "image", "pic", "show me", "look like", "looks like") &&
      (PRODUCT_WORDS.some((w) => new RegExp(`\\b${w}(s|es)?\\b`).test(m)) || specOf(m)) &&
      !has(m, "design", "concept")
    ) {
      return { fallback: true, text: "" };
    }
    // Shopping lists and adding to the budget belong to Budget & shopping.
    if (has(m, "shopping list", "materials list", "material list", "what to buy", "what do i need", "add it to", "add to my budget", "add to budget", "bill of materials")) return { fallback: true, text: "" };
    // Price of a product ("how much is a king size bed?") -> Budget & shopping, not this room's cost.
    if (has(m, "cost", "price", "how much", "rate") && (whichFurniture(m) || specOf(m)) && !has(m, "room cost", "my room")) return { fallback: true, text: "" };

    const { projects, project, room: named } = await withProject(act, m, ctx);
    if (!project) return NO_PROJECTS;
    const room = named || pickRoom(project, m, ctx.memory);

    if (has(m, "my rooms", "which rooms", "my projects", "list my", "list rooms")) {
      return {
        text: `You have **${projects.length}** project${projects.length === 1 ? "" : "s"}:\n` + projects.map((p) => `• **${p.name}** (${p.status}): ${p.rooms.map((r) => r.name).join(", ") || "no rooms yet"}`).join("\n"),
        suggestions: project.rooms[0] ? [`Design my ${project.rooms[0].name.toLowerCase()}`] : [],
      };
    }
    if (!room) return { text: `**${project.name}** has no rooms yet. Add a room in My Projects first.` };
    ctx.memory.roomId = room.id;

    const question = isQuestion(msg);
    const area = Math.round((Number(room.length) || 0) * (Number(room.width) || 0));

    // Furniture size: "queen or king bed for 2 people?", "will a 3-seater sofa fit?"
    const furniture = whichFurniture(m);
    if (furniture && (question || has(m, "fit", "size", "suit", "which", "enough", "big", "space"))) return furnitureAdvice(room, m, furniture);
    const unit = room.unit === "m" ? "sq m" : "sq ft";

    // "Which one should I choose?" -> compare the room's concepts by cost, then recommend.
    if (question && has(m, "choose", "pick", "which one", "which design", "best design", "better", "recommend a design")) {
      const designs = (await act("listDesigns", { projectId: project.id, roomId: room.id, roomName: room.name })).slice(0, 3);
      if (!designs.length) return { text: `${room.name} has no designs yet, so there's nothing to compare. Ask me to design it first.`, suggestions: [`Design my ${room.name.toLowerCase()}`] };
      const priced = [];
      for (const d of designs) priced.push({ d, plan: await act("designMaterials", { id: d.id, title: d.title }) });
      const fits = priced.filter((x) => !x.plan.roomBudget || x.plan.withinBudget);
      const pick = (fits.length ? fits : priced).sort((a, b) => a.plan.totals.total - b.plan.totals.total)[0];
      return {
        text:
          `For **${room.name}** I'd choose **${pick.d.title}**: ${fits.length ? "it fits the room budget" : "none fit the room budget, but it is the cheapest"}` +
          ` at about ${money(pick.plan.totals.total)}${pick.plan.roomBudget ? ` (budget ${money(pick.plan.roomBudget)})` : ""}. Pick the one you like most, though: price isn't everything.`,
        cards: [{ type: "rows", title: "Estimated cost of each concept", rows: priced.map((x) => [x.d.title, money(x.plan.totals.total)]) }],
        suggestions: [`Choose the ${cap(pick.d.variant || "signature")} design`],
      };
    }

    if (!question && has(m, "choose", "pick", "select", "go with", "i like", "i want the")) {
      const designs = await act("listDesigns", { projectId: project.id, roomId: room.id, roomName: room.name });
      const variant = pickVariant(m);
      // An exact title wins (the Choose buttons send it); then the variant word; then the newest.
      const target = designs.find((d) => d.title && m.includes(d.title.toLowerCase())) || designs.find((d) => d.variant === variant) || designs[0];
      if (!target) return { text: `${room.name} has no designs yet. Ask me to design it first.`, suggestions: [`Design my ${room.name.toLowerCase()}`] };
      await act("selectDesign", { id: target.id, title: target.title, roomName: room.name });
      // Which rooms still need a choice: rooms with concepts but none chosen yet.
      const all = await act("listDesigns", { projectId: project.id });
      const waiting = project.rooms.filter((r) => r.id !== room.id && all.some((d) => d.roomId === r.id) && !all.some((d) => d.roomId === r.id && d.selected));
      const noDesigns = project.rooms.filter((r) => r.id !== room.id && !all.some((d) => d.roomId === r.id));
      return {
        text:
          `Done: **${target.title}** is now the chosen design for ${room.name}.` +
          (waiting.length
            ? ` Still to choose: **${waiting.map((r) => r.name).join(", ")}**. Tap **Choose** under a design above.`
            : noDesigns.length
              ? ""
              : " Every room now has a chosen design. Say *\"Add to budget\"* to put their shopping lists in the budget.") +
          (noDesigns.length ? ` No designs yet: **${noDesigns.map((r) => r.name).join(", ")}**.` : ""),
        suggestions: [
          ...(noDesigns.length ? [`Design the pending rooms in "${project.name}"`] : []),
          ...(waiting.length || noDesigns.length ? ["Which rooms are pending for design?"] : []),
          "Add to budget",
        ],
      };
    }

    // How much will it cost?
    if (has(m, "cost", "how much", "price", "expensive", "afford", "budget")) {
      const designs = await act("listDesigns", { projectId: project.id, roomId: room.id, roomName: room.name });
      const design = designs.find((d) => d.selected) || designs[0];
      if (!design) {
        return { text: `${room.name} has no design yet, so I can't price it. Its budget is **${money(room.budget)}**. Ask me to design it, then ask again.`, suggestions: [`Design my ${room.name.toLowerCase()}`] };
      }
      const plan = await act("designMaterials", { id: design.id, title: design.title });
      return {
        text:
          `**${room.name}** with “${design.title}” comes to about **${money(plan.totals.total)}** (${plan.lines.length} materials, with labour, delivery and GST).` +
          (plan.roomBudget ? (plan.withinBudget ? ` That fits its budget of ${money(plan.roomBudget)}.` : ` That is **over** its budget of ${money(plan.roomBudget)}; the Soft concept is usually cheaper.`) : ""),
        suggestions: ["Which design should I choose?", "Show the designs for this room"],
      };
    }

    // Room size
    if (has(m, "size", "dimension", "how big", "area", "measure", "square")) {
      return {
        text: `**${room.name}** is ${room.length} × ${room.width}${room.height ? ` × ${room.height}` : ""} ${room.unit}, about **${area} ${unit}** of floor. ${sizeNote(area, room.unit)}`,
        suggestions: [`What style suits my ${room.name.toLowerCase()}?`],
      };
    }

    // What do Signature / Soft / Statement mean?
    if (question && has(m, "signature", "soft", "statement", "concept", "variant", "difference")) {
      return { text: CONCEPT_TEXT, suggestions: ["Which design should I choose?"] };
    }

    // Practical tips (checked before general style advice: "lighting ideas" wants lighting tips)
    const tipFirst = TIPS.find((t) => t.keys.some((k) => m.includes(k)) && !has(m, "style", "colour", "color", "palette"));
    if (tipFirst) return { text: tipFirst.text, suggestions: [`What style suits my ${room.name.toLowerCase()}?`] };

    // Style and colour advice (a question, not a request to draw)
    if (question && has(m, "style", "colour", "color", "palette", "theme", "look", "suit", "suggest", "recommend", "idea", "inspiration", "best")) {
      const advice = STYLE_ADVICE[adviceKey(room)] || STYLE_ADVICE["Living Room"];
      const small = area && area < (room.unit === "m" ? 10 : 110);
      const styles = small ? ["Minimalist", "Scandinavian"] : advice.styles;
      return {
        text:
          `For **${room.name}** (${area} ${unit}${small ? ", a small room" : ""}) I'd suggest **${styles.join(" or ")}** with **${advice.palettes.map(paletteName).join(" or ")}** colours. ${advice.why}` +
          (small ? " Light colours, mirrors and built-in storage make a small room feel bigger." : ""),
        suggestions: [`Design my ${room.name.toLowerCase()}, ${styles[0].toLowerCase()}, ${paletteName(advice.palettes[0]).toLowerCase()}`, "Give me tips for this room"],
      };
    }

    // Practical tips
    const tip = TIPS.find((t) => t.keys.some((k) => m.includes(k)));
    if (tip) return { text: tip.text, suggestions: [`What style suits my ${room.name.toLowerCase()}?`] };

    if (has(m, "show", "see", "view", "what designs") && !has(m, "design my", "create", "generate")) {
      const designs = await act("listDesigns", { projectId: project.id, roomId: room.id, roomName: room.name });
      if (!designs.length) return { text: `${room.name} has no designs yet.`, suggestions: [`Design my ${room.name.toLowerCase()}`] };
      return {
        text: `**${room.name}** in ${project.name} has ${designs.length} design concept${designs.length === 1 ? "" : "s"}${designs.some((d) => d.selected) ? "; the chosen one is marked" : ""}.`,
        cards: [{ type: "designs", designs: designs.slice(0, 6), roomType: room.type }],
        suggestions: ["Choose the Signature design", "Choose the Soft design", "Choose the Statement design"],
      };
    }

    // New designs only when asked for designs (a style or colour also counts). "Make"/"create" alone are not enough:
    // "make a shopping list" must not create designs.
    const namesStyle = INTERIOR_STYLES.some((s) => m.includes(s.toLowerCase())) || PALETTE_WORDS.some(([keys]) => keys.some((k) => m.includes(k)));
    if (!question && (has(m, "design", "redesign", "concept", "decorate", "new look", "makeover", "generate", "interior") || namesStyle)) {
      const style = pickStyle(m, room.style);
      const palette = pickPalette(m, room.colour);
      const result = await act("generateDesigns", { projectId: project.id, roomId: room.id, roomName: room.name, style, palette, instructions: msg });
      return {
        text:
          `Here are **3 new concepts** for ${room.name}: ${style}, ${paletteName(palette)}. ` +
          (result.live ? "They were drawn by the AI image service." : "The AI service isn't set up, so these are **sample illustrations**, not AI pictures."),
        cards: designCardsWithChoice(project, [{ room, designs: result.designs }]),
        suggestions: ["Which rooms are pending for design?", "Which design should I choose?"],
      };
    }

    return {
      fallback: true,
      text: `I didn't understand “${msg}”. For **${room.name}** I can create designs, show them, help you choose, suggest a style or colours, give its size or cost, or give tips.`,
      suggestions: [`What style suits my ${room.name.toLowerCase()}?`, `Design my ${room.name.toLowerCase()}, modern, warm colours`, "How much will it cost?", "Give me storage tips"],
    };
  },
};

// ---------------------------------------------------------------- 2. Budget and shopping helper

/**
 * The size or variant the person asked for: "2- seater" -> "2-seater", "4 door" -> "4-door", "18mm" -> "18 mm",
 * "king"/"queen". Used to check that a found product really is that size, not just the same kind of product.
 */
function specOf(m) {
  // kind = the product a size implies when none is named ("L-shaped" on its own means a sofa).
  const seater = m.match(/\b(\d)\s*-?\s*seat(?:er)?s?\b/);
  if (seater) return { label: `${seater[1]}-seater`, kind: "sofa", test: (name) => new RegExp(`\\b${seater[1]}\\s*-?\\s*seat`, "i").test(name) };
  const door = m.match(/\b(\d)\s*-?\s*doors?\b/);
  if (door) return { label: `${door[1]}-door`, kind: "wardrobe", test: (name) => new RegExp(`\\b${door[1]}\\s*-?\\s*door`, "i").test(name) };
  const mm = m.match(/\b(\d+)\s*mm\b/);
  if (mm) return { label: `${mm[1]} mm`, kind: "plywood", test: (name) => new RegExp(`\\b${mm[1]}\\s*mm`, "i").test(name) };
  const bed = m.match(/\b(king|queen|single|double)\b/);
  if (bed) return { label: bed[1], kind: "bed", test: (name) => new RegExp(`\\b${bed[1]}\\b`, "i").test(name) };
  const shape = m.match(/\bl\s*-?\s*shap(e|ed)\b/);
  if (shape) return { label: "L-shaped", kind: "sofa", test: (name) => /\bl\s*-?\s*shap/i.test(name) };
  return null;
}

/**
 * Every describing word the person used ("leather", "recliner", "corner") must appear in the product's name for
 * it to count as the product they asked for. Compares the first 5 letters, so "reclining" matches "recliner".
 */
function describedBy(m, productWord) {
  // Words already covered by specOf (sizes, "L-shape" in any spelling) are not extra describing words.
  const extra = words(productQuery(m)).filter(
    (w) => !w.startsWith(productWord.slice(0, 4)) && !/^\d/.test(w) && !/^l?-?shap/.test(w) && !/^\d*seat/.test(w) && !["door", "doors", "king", "queen", "single", "double", "table", "tables", "set", "sets", "size"].includes(w),
  );
  if (!extra.length) return { label: "", test: () => true };
  return { label: extra.join(" "), test: (name) => extra.every((w) => name.toLowerCase().includes(w.slice(0, 5))) };
}

/** Words that name a product: a price or where-to-buy question about one goes to the Budget & shopping assistant. */
/** Shops are only suggested within this distance: roughly the limits of a large Indian city. */
const CITY_LIMIT_KM = 40;

/** How to write a product word in a sentence ("dining" -> "dining set"), and its plural. */
const NOUNS = { dining: ["dining set", "dining sets"], flooring: ["flooring", "flooring"], plywood: ["plywood", "plywood"], paint: ["paint", "paints"], primer: ["primer", "primers"], vinyl: ["vinyl flooring", "vinyl flooring"], marble: ["marble", "marble"] };
const noun = (w) => NOUNS[w]?.[0] || w;
const nouns = (w) => NOUNS[w]?.[1] || `${w}s`;
// "dining" comes before "table": a dining table is sold as a "Dining Set".
const PRODUCT_WORDS = ["plywood", "tile", "paint", "primer", "laminate", "flooring", "marble", "vinyl", "wallpaper", "sofa", "bed", "wardrobe", "cabinet", "hinge", "mattress", "dining", "table", "chair", "light", "downlight", "lamp", "curtain", "kitchen cabinet"];

/** "Give me the estimate", "room-wise cost", "how much will each room cost": a cost estimate per room. */
/** "Add it to my budget", "add to budget estimator", "put the designs in the budget": copy shopping lists into the budget. */
const isAddToBudget = (m) => /\b(add|put|move|save|transfer|include)\b/.test(m) && /\bbudget\b/.test(m);

const isEstimate = (m) =>
  !isAddToBudget(m) && // "add to budget estimator" means add, not "show me the estimate"
  !isDesignAll(m) && // "add design for all rooms" means designs, not costs
  has(m, "estimat", "room wise", "room-wise", "roomwise", "per room", "each room", "every room", "all rooms", "all the rooms", "rooms cost", "how much will", "total cost", "overall cost", "quotation", "quote");

/**
 * One line per room: what it will cost, and where the figure comes from (best source first):
 *  1. items already in the budget for that room (exact prices),
 *  2. the room's chosen design, priced as a shopping list,
 *  3. room size × a typical rate per sq ft (when there is no design yet).
 * Each figure includes labour, delivery and GST, and is compared with the room's own budget.
 */
async function roomEstimateReply(msg, project, ctx, act, fullM, projects = []) {
  // Other projects, as one-tap buttons: the estimate is for ONE project, so make switching to another obvious.
  const others = projects.filter((p) => p.id !== project.id).slice(0, 2).map((p) => `Estimate for "${p.name}"`);
  // Room words inside the project name ("3-Bedroom Home Interiors") must not pick just the bedrooms.
  const m = fullM.split(project.name.toLowerCase()).join(" ");
  if (!project.rooms.length) return { text: `**${project.name}** has no rooms yet. Add rooms (for example *"Add a kitchen and 2 bedrooms to ${project.name}"*) and I'll estimate each one.` };
  // One room asked about ("estimate for my kitchen") -> just that room; otherwise every room.
  const wantsAll = has(m, "all", "each", "every", "rooms", "room wise", "room-wise", "roomwise", "individual", "separate", "breakup", "break up", "breakdown", "whole", "total", "overall");
  const byName = project.rooms.filter((r) => m.includes(r.name.toLowerCase()));
  const byType = Object.entries(ROOM_WORDS).filter(([w]) => new RegExp(`\\b${w}`).test(m)).flatMap(([, type]) => project.rooms.filter((r) => r.type === type));
  const asked = byName.length ? byName : byType;
  const rooms = !wantsAll && asked.length ? [...new Set(asked)] : project.rooms;

  const b = await act("getBudget", { projectId: project.id, name: project.name });
  const settings = b.settings || {};
  const rows = [];
  let total = 0, overRooms = 0, fromRate = 0;
  const itemRoomIds = []; // rooms whose figure is exactly their budget items (so the project-level sums apply)
  for (const room of rooms) {
    const items = (b.items || []).filter((i) => i.roomId === room.id);
    // A room's own items; additional charges belong to the whole project, so they are added once, at the end.
    const added = items.length ? computeBudget(items, { ...settings, additionalCharges: 0 }).total : 0;
    const addedNote = items.length ? ` (${items.length} item${items.length === 1 ? "" : "s"} already in your budget: ${money(added)})` : "";
    const design = await chosenDesign(act, project, room);
    const plan = design ? await act("designMaterials", { id: design.id, title: design.title }) : null;
    const area = (room.length || 0) * (room.width || 0);
    const rate = RATE_PER_SQFT[room.type] || 1500;
    const byRate = Math.round((area * rate) / 1000) * 1000;
    let cost, source;
    // The fuller figure wins: one item added to the budget is not the cost of the whole room.
    if (plan && plan.totals.total >= added) {
      cost = plan.totals.total;
      source = `the design “${design.title}”${addedNote}`;
    } else if (items.length && (plan || added >= byRate)) {
      cost = added;
      source = `${items.length} item${items.length === 1 ? "" : "s"} in your budget`;
    } else {
      cost = byRate;
      source = area ? `${area} sq ft × ${money(rate)}/sq ft (typical rate, no design yet)${addedNote}` : "no size or design yet";
      fromRate++;
    }
    total += cost || 0;
    if (items.length && Math.abs(cost - added) < 1) itemRoomIds.push(room.id);
    const over = room.budget && cost > room.budget;
    if (over) overRooms++;
    const vsBudget = room.budget ? (over ? `. Over its ${money(room.budget)} budget by ${money(cost - room.budget)}` : `. Within its ${money(room.budget)} budget`) : "";
    // [room, amount, note]: the panel shows the note on its own line, so the amount stays beside the room's name.
    rows.push([`${room.name}${room.length && room.width ? ` (${room.length} × ${room.width} ft)` : ""}`, cost ? money(cost) : "—", `${source.charAt(0).toUpperCase()}${source.slice(1)}${vsBudget}.`]);
  }
  ctx.memory.projectId = project.id;

  if (rooms.length === 1) {
    const [label, value, note] = rows[0];
    return {
      text: `Estimate for **${label}** in ${project.name}: **${value}**. ${note} It includes labour, delivery and GST.`,
      suggestions: ["Estimate for all rooms", ...others, `Make a shopping list for my ${rooms[0].name.toLowerCase()}`],
    };
  }
  // The whole project, worked out the same way as the Budget page, so both show the same total:
  // items not tied to a room, one delivery charge per supplier across rooms, and additional charges.
  let matchesBudget = false;
  if (rooms.length === project.rooms.length) {
    const noSettingsExtra = { ...settings, additionalCharges: 0 };
    const wholeItems = (b.items || []).filter((i) => !i.roomId || !project.rooms.some((r) => r.id === i.roomId));
    const roomItems = (b.items || []).filter((i) => itemRoomIds.includes(i.roomId));
    const wholeAlone = wholeItems.length ? computeBudget(wholeItems, noSettingsExtra).total : 0;
    const separately = itemRoomIds.reduce((s, id) => s + computeBudget(roomItems.filter((i) => i.roomId === id), noSettingsExtra).total, 0) + wholeAlone;
    const together = roomItems.length + wholeItems.length ? computeBudget([...roomItems, ...wholeItems], noSettingsExtra).total : 0;
    const shared = Math.round((separately - together) * 100) / 100;
    const additional = Number(settings.additionalCharges) || 0;
    if (wholeItems.length) rows.push([`Items for the whole project (${wholeItems.length})`, money(wholeAlone), "Budget items not tied to one room."]);
    if (shared > 0.5) rows.push(["Shared delivery", `− ${money(shared)}`, "Rooms buying from the same supplier share one delivery charge, as on the Budget page."]);
    if (additional > 0) rows.push(["Additional charges", money(additional), "Design fee, cleaning and other extras set on the Budget page."]);
    total = Math.round((total + wholeAlone - Math.max(0, shared) + additional) * 100) / 100;
    matchesBudget = itemRoomIds.length === project.rooms.length;
  }
  rows.push(["Total", money(total)]);
  return {
    text:
      `Estimate for **${project.name}**, room by room: **${money(total)}** for ${rooms.length} rooms, including labour, delivery and GST.` +
      (matchesBudget ? " Every room uses the items in your budget, so this is the same total as the **Budget Estimator** page." : "") +
      (project.budget ? (total <= project.budget ? ` That is within your project budget of ${money(project.budget)} (${money(project.budget - total)} left).` : ` That is **over** your project budget of ${money(project.budget)} by ${money(total - project.budget)}.`) : "") +
      (overRooms ? ` ${overRooms} room${overRooms === 1 ? " is" : "s are"} over ${overRooms === 1 ? "its" : "their"} own budget.` : "") +
      (fromRate ? ` ${fromRate === rooms.length ? "No room has a" : `${fromRate} room${fromRate === 1 ? " has" : "s have"} no`} design yet, so ${fromRate === 1 ? "that figure uses" : "those figures use"} typical rates; create designs for exact prices.` : ""),
    cards: [{ type: "rows", title: `Cost per room · ${project.name}`, rows }],
    suggestions: ["Am I within budget?", ...others, `Make a shopping list for my ${rooms[0].name.toLowerCase()}`],
  };
}

async function chosenDesign(act, project, room) {
  const designs = await act("listDesigns", { projectId: project.id, roomId: room.id, roomName: room.name });
  return designs.find((d) => d.selected) || designs[0] || null;
}

const budgetHelper = {
  id: "budget",
  name: "Budget & shopping",
  audience: "customer",
  intro: "I can check your project budget, turn a design into a shopping list, and find materials online or nearby. For example: *\"Am I within budget?\"*",
  suggestions: ["Am I within budget?", "Make a shopping list for my kitchen", "Add it to my budget", "Find cheaper vitrified tiles"],
  keywords: [
    "budget", "cost", "price", "cheap", "expensive", "buy", "shopping", "materials", "money", "afford", "gst", "spend", "total", "lakh", "online", "supplier", "order", "how much",
    "where", "available", "stock", "sells", "shop", "store", "address", "phone", "contact", "directions", "timing", "hours",
    // product words: a question about a product belongs here
    "plywood", "tile", "paint", "primer", "laminate", "flooring", "marble", "vinyl", "wallpaper", "light", "sofa", "bed", "wardrobe", "cabinet", "hardware", "hinge", "mattress",
  ],
  async brain(msg, ctx, act) {
    const m = msg.toLowerCase();
    if (isCreateProject(m)) return { fallback: true, text: "" }; // the Project planner creates projects
    // "How is GST worked out?", "how do I calculate labour?": how the sum works, not this project's total.
    if (/^(how|what is|what's|explain|why)\b/.test(m.trim()) && has(m, "gst", "tax", "labour", "labor", "delivery charge", "calculat", "worked out", "work out") && !has(m, "how much", "my budget", "within", "over budget")) {
      return {
        text:
          "How the budget estimate is worked out:\n" +
          "• **Materials and furniture**: quantity × the supplier's unit price.\n" +
          "• **Labour and installation**: 12% (you can change it) of the **materials** only; furniture needs no installation labour.\n" +
          "• **Delivery**: charged **once per supplier**, whatever you buy from them.\n" +
          "• **GST 18%**: on materials + furniture + labour + delivery.\n" +
          "• **Additional charges** (design fee, cleaning): added after GST.\n" +
          "Change labour and additional charges on the **Budget Estimator** page; the total updates straight away.",
        suggestions: ["Am I within budget?", "Give me the estimation"],
      };
    }
    const { projects, project, room: named } = await withProject(act, m, ctx);
    if (!project) return NO_PROJECTS;
    if (named) ctx.memory.roomId = named.id;

    // "Give me the estimate" -> cost of every room, one by one (a product's price is handled further down).
    const roomNames = project.rooms.map((r) => r.name.toLowerCase()).join(" ");
    const asksProduct = PRODUCT_WORDS.some((w) => new RegExp(`\\b${w}(s|es)?\\b`).test(m) && !new RegExp(`\\b${w}`).test(roomNames) && !(w === "dining" && /dining (room|area)/.test(m)));
    if (isEstimate(m) && !asksProduct) {
      // A project named in full ("estimate for Guest Bedroom") beats a room that happens to share a word with it.
      const namedProject = projects.filter((p) => m.includes(p.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0];
      return roomEstimateReply(msg, namedProject && !project.rooms.some((r) => m.includes(r.name.toLowerCase())) ? namedProject : project, ctx, act, m, projects);
    }

    // Follow-up about the shops just listed: "send me the address", "phone number", "timings", "directions".
    if (has(m, "address", "directions", "direction", "phone", "contact", "number", "timing", "hours", "open", "map", "how to reach", "how do i get")) {
      const shops = ctx.memory.lastShops || [];
      if (!shops.length) return { text: "Which shop? First ask where to buy something, for example *\"Where can I buy plywood?\"*, then ask for the address." };
      return {
        text: `Here ${shops.length === 1 ? "is the shop" : `are the ${shops.length} shops`} from my last answer. The shops are sample data, so call before you go.`,
        cards: shops.map((s) => ({
          type: "rows",
          title: s.name,
          rows: [
            ["Address", `${s.address}, ${s.city}${s.state ? `, ${s.state}` : ""}${s.pinCode ? ` ${s.pinCode}` : ""}`],
            ["Phone", s.phone || "—"],
            ["Open", s.hours || "—"],
            ["Distance", s.distanceKm < 1 ? "under 1 km" : `${Math.round(s.distanceKm)} km`],
            ["Map", `https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}`],
          ],
        })),
      };
    }

    // "Show me the picture of sofa" -> a gallery of the matching products (catalogue illustrations, not photos).
    const pictureWord = PRODUCT_WORDS.find((w) => new RegExp(`\\b${w}`).test(m)) || specOf(m)?.kind;
    if (pictureWord && has(m, "picture", "photo", "image", "pic", "show me", "see the", "look like", "looks like")) {
      const spec = specOf(m);
      const described = describedBy(m, pictureWord);
      const wanted = [spec?.label, described.label, noun(pictureWord)].filter(Boolean).join(" ");

      // 1. Real photos: live Amazon / Flipkart listings (official partner APIs), when the server has keys.
      const live = await act("liveStoreSearch", { q: wanted });
      const photos = live.listings.filter((l) => l.imageUrl).slice(0, 6);
      if (photos.length) {
        return {
          text: `Here ${photos.length === 1 ? "is" : "are"} **${photos.length}** real ${photos.length === 1 ? "listing" : "listings"} for **${wanted}** from ${[...new Set(photos.map((p) => p.platformName))].join(" and ")}, with the stores' own product photos. Prices are live and may change; tap a listing to open it.`,
          cards: [{ type: "photos", items: photos.map((l) => ({ id: l.id, imageUrl: l.imageUrl, title: l.title, price: l.price, url: l.url, platform: l.platformName })) }],
          suggestions: [`Find cheaper ${wanted}`, `Where can I buy ${wanted}?`],
        };
      }
      const liveNote = live.notConfigured
        ? " Real product photos will show here once Amazon or Flipkart partner keys are added on the server (they aren't set up yet)."
        : live.messages.length
          ? ` (No live store photos: ${live.messages.join("; ")}.)`
          : "";

      // 2. Otherwise the catalogue, with illustrations (said plainly).
      const result = await act("shopSearch", { q: pictureWord });
      const matching = result.groups.filter((g) => (!spec || spec.test(g.product.name)) && described.test(g.product.name));
      const groups = (matching.length ? matching : result.groups).slice(0, 6);
      if (!groups.length) return { text: `I couldn't find any **${noun(pictureWord)}** in the catalogue.` };
      const label = [spec?.label, described.label, noun(pictureWord)].filter(Boolean).join(" ");
      return {
        text:
          (matching.length || (!spec && !described.label) ? "" : `There's no **${label}** in the catalogue, so here are the other ${nouns(pictureWord)}. `) +
          `Here ${groups.length === 1 ? "is" : "are"} **${groups.length} ${groups.length === 1 ? noun(pictureWord) : nouns(pictureWord)}** from the catalogue. The pictures are **illustrations** of the product type, not photos of the actual product.` +
          liveNote,
        cards: [
          {
            type: "products",
            items: groups.map((g) => ({ id: g.product.id, name: g.product.name, brand: g.product.brand, category: g.product.category, unit: g.product.unit, price: g.partnerPriceFrom || g.offers.map((o) => o.price).filter((p) => p > 0).sort((a, b) => a - b)[0] })),
          },
        ],
        suggestions: [`Where can I buy ${groups.length === 1 ? groups[0].product.name : noun(pictureWord)}?`, `Find cheaper ${label}`],
      };
    }

    // "How much is a king size bed?" -> the price of a product, not the project budget.
    const productWord = PRODUCT_WORDS.find((w) => new RegExp(`\\b${w}`).test(m)) || specOf(m)?.kind;
    const wantsCheapest = has(m, "cheaper", "cheapest", "lowest price", "best price", "best deal", "save money on");
    if (productWord && !wantsCheapest && has(m, "cost", "price", "how much", "rate", "expensive")) {
      const spec = specOf(m);
      const described = describedBy(m, productWord);
      const asked = [spec?.label, described.label, noun(productWord)].filter(Boolean).join(" ");
      let result = await act("shopSearch", { q: productWord });
      // Exact only if a product really is what was asked for ("2-seater", "L-shaped", "leather"), not just another sofa.
      const matching = result.groups.filter((g) => (!spec || spec.test(g.product.name)) && described.test(g.product.name));
      const exact = matching.length > 0;
      const groups = (matching.length ? matching : result.groups).slice(0, 3);
      if (!groups.length) return { text: `I couldn't find a price for **${asked}**. Try a simpler name, like "${productWord}".` };
      const q = asked;
      ctx.memory.lastProduct = exact ? asked : productWord;
      const rows = groups.map((g) => {
        const online = g.offers.map((o) => o.price).filter((p) => p > 0).sort((a, b) => a - b);
        return [
          `${g.product.name} (${g.product.brand})`,
          [g.partnerPriceFrom ? `shops from ${money(g.partnerPriceFrom)}` : null, online.length ? `online ${money(online[0])}–${money(online.at(-1))}` : null].filter(Boolean).join(" · ") + ` / ${g.product.unit}`,
        ];
      });
      const first = groups[0];
      const from = first.partnerPriceFrom || first.offers.map((o) => o.price).filter((p) => p > 0).sort((a, b) => a - b)[0];
      return {
        text:
          (exact ? "" : `There's no **${q}** in the catalogue, so the price below is for the closest product, **not** ${/^([aeiou]|l-|8)/i.test(q) ? "an" : "a"} ${q}. `) +
          `**${first.product.name}** costs from about **${money(from)}** per ${first.product.unit}.` +
          " Prices are sample catalogue and online listings, before delivery and GST.",
        cards: [{ type: "rows", title: `Prices for ${exact ? q : productWord}`, rows }],
        suggestions: [`Where can I buy ${exact ? q : productWord}?`, "Am I within budget?"],
      };
    }

    const whereQuestion = wantsCheapest || has(m, "where", "offline", "off line", "showroom", "in store", "available", "availability", "in stock", "who sells", "who has", "near me", "nearby", "shop near");
    if (whereQuestion || has(m, "find", "search", "cheaper", "cheapest", "online", "buy ", "purchase")) {
      // Which product? Named ("sofa"), implied by a size ("L-shaped" -> sofa), or the one asked about last time.
      // The last product is reused only when this message names none ("where is it available?"), and then in full.
      const own = productQuery(m);
      const src = own ? m : `${m} ${ctx.memory.lastProduct || ""}`.toLowerCase();
      const spec = specOf(src);
      const known = PRODUCT_WORDS.find((w) => new RegExp(`\\b${w}`).test(src));
      const q = known || spec?.kind || own || ctx.memory.lastProduct;
      if (!q) return { text: "Which product should I look for? For example: *\"Where is plywood available?\"* or *\"Find cheaper tiles\"*." };
      const described = PRODUCT_WORDS.includes(q) ? describedBy(src, q) : { label: "", test: () => true };
      const matches = (name) => (!spec || spec.test(name)) && described.test(name);
      const asked = [spec?.label, described.label, noun(q)].filter(Boolean).join(" ");

      // 1. Shops near the customer: where they are now (browser location), unless they ask about the project site.
      const atSite = has(m, "site", "project", "my home", "my house");
      const here = atSite && Number.isFinite(project.locationLat)
        ? { lat: project.locationLat, lng: project.locationLng, name: `your project site, ${project.location}`, source: "project" }
        : await act("myLocation", { project });
      const place = here?.name || "you";
      // Shops within the city only: 25 km first, then up to CITY_LIMIT_KM (covers a large Indian city). Never further:
      // a shop in another city is no use to someone shopping in person.
      const findNear = async (term) => {
        if (!here) return [];
        const close = await act("nearbySuppliers", { lat: here.lat, lng: here.lng, q: term, place, radiusKm: 25 });
        return close.length ? close : act("nearbySuppliers", { lat: here.lat, lng: here.lng, q: term, place: `${place} (city limit, ${CITY_LIMIT_KM} km)`, radiusKm: CITY_LIMIT_KM });
      };
      // Said plainly when the browser's location couldn't be used.
      const locationNote = here?.source === "project" && !atSite ? " (I couldn't get your current location, so I used your project site; allow location for this site to use where you are.)" : "";
      const nearAll = await findNear(q);
      const result = await act("shopSearch", { q });
      // Keep only what really is the size/kind asked for ("L-shaped", "king"), not just another sofa or bed.
      // A shop counts only if it has the product in stock.
      const nearMatch = nearAll.map((s) => ({ ...s, items: s.items.filter((it) => it.inStock && matches(it.name)) })).filter((s) => s.items.length);
      const groupsMatch = result.groups.filter((g) => matches(g.product.name));
      // Nobody sells that exact one? Show the same kind of product and say so.
      const closestMatch = Boolean(spec || described.label) && !nearMatch.length && !groupsMatch.length;
      const near = closestMatch ? nearAll.map((s) => ({ ...s, items: s.items.filter((it) => it.inStock) })).filter((s) => s.items.length) : nearMatch;
      const anyGroups = closestMatch ? result.groups : groupsMatch;
      // Products named for what was asked ("plywood") come first; one that only mentions it in its details
      // (a wardrobe "made of plywood") is left out when real matches exist.
      const stem = String(q).trim().toLowerCase().split(/\s+/).at(-1).replace(/(es|s)$/, "");
      const named = anyGroups.filter((g) => `${g.product.name} ${g.product.category || ""}`.toLowerCase().includes(stem));
      const groups = named.length ? named : anyGroups;
      ctx.memory.lastProduct = closestMatch ? q : asked;
      // Remembered for follow-ups: "send me the address", "phone number", "timings".
      ctx.memory.lastShops = near.slice(0, 4).map((s) => ({ name: s.name, address: s.address, city: s.city, state: s.state, pinCode: s.pinCode, phone: s.phone, hours: s.hours, distanceKm: s.distanceKm, lat: s.lat, lng: s.lng }));
      // Links under a row: Google Maps directions and a call button for a shop, the store's page for an online item.
      const shopLinks = (s) => [
        ...(Number.isFinite(s.lat) ? [{ label: "Directions", href: directionsUrl(s), icon: "map" }] : []),
        ...(s.phone ? [{ label: `Call ${s.phone}`, href: `tel:${s.phone.replace(/\s+/g, "")}`, icon: "phone" }] : []),
      ];
      const onlineLinks = (o) => (o.url ? [{ label: `Open ${o.platformName}`, href: o.url, icon: "web" }] : []);
      const nearEntries = near.slice(0, 4).flatMap((s) => [
        { row: [`${s.name}, ${s.address}, ${s.city}`, s.distanceKm < 1 ? "under 1 km" : `${s.distanceKm.toFixed(1)} km`] },
        ...s.items.slice(0, 2).map((it) => ({ row: [`· ${it.name} (${it.brand})`, it.inStock ? `${money(it.unitPrice)} / ${it.unit}, in stock` : "out of stock"] })),
        { row: [`· ${[s.phone, s.hours].filter(Boolean).join(" · ") || "Open the map for the route"}`, ""], links: shopLinks(s) },
      ]);
      const nearRows = nearEntries.map((e) => e.row);

      // 2. Online stores that have it in stock (sample listings)
      const online = groups
        .flatMap((g) => g.offers.filter((o) => o.price != null && o.availability !== "out_of_stock").map((o) => ({ ...o, product: g.product.name })))
        .sort((a, b) => a.price - b.price)
        .slice(0, 4);
      const onlineRows = online.map((o) => [`${o.platformName}: ${o.title}`, `${money(o.price)}${o.unit ? ` / ${o.unit}` : ""}`]);
      const onlineRowLinks = online.map(onlineLinks);

      if (!nearRows.length && !onlineRows.length) return { text: `I couldn't find **${q}** near ${place} or online. Try a simpler name, like "plywood", "tiles" or "paint".` };
      const closest = near[0];
      const away = (km) => (km < 1 ? "under 1 km away" : `${km.toFixed(1)} km away`);

      // "Find cheaper bed" -> compare every place that sells it and lead with the cheapest.
      if (wantsCheapest) {
        const choices = [
          ...near.flatMap((s) => s.items.filter((it) => it.inStock).map((it) => ({ where: `${s.name} (${away(s.distanceKm)})`, what: it.name, product: it.name, price: it.unitPrice, unit: it.unit, links: shopLinks(s) }))),
          ...online.map((o) => ({ where: `${o.platformName} (online)`, what: o.title, product: o.product, price: o.price, unit: o.unit, links: onlineLinks(o) })),
        ].sort((a, b) => a.price - b.price);
        if (choices.length) {
          const best = choices[0];
          // Saving = the same product elsewhere, not a different (bigger) product: a 2-seater vs an L-shaped sofa isn't a saving.
          const dearest = choices.filter((c) => c.product === best.product).at(-1);
          return {
            text:
              (closestMatch ? `No shop or online store has a **${asked}**, so I compared other **${nouns(q)}**. ` : "") +
              `The cheapest is **${best.what}** at **${best.where}** for **${money(best.price)}**${best.unit ? ` / ${best.unit}` : ""}` +
              (dearest.price > best.price ? `, ${money(dearest.price - best.price)} less than the same product elsewhere (${money(dearest.price)}).` : ".") +
              " Shop stock and online prices are sample data until stores are connected." + locationNote,
            cards: [{ type: "rows", title: `Cheapest first: ${q}`, rows: choices.slice(0, 6).map((c) => [`${c.where}: ${c.what}`, `${money(c.price)}${c.unit ? ` / ${c.unit}` : ""}`]), rowLinks: choices.slice(0, 6).map((c) => c.links) }],
            suggestions: [`Where can I buy ${closestMatch ? noun(q) : asked}?`, "Am I within budget?"],
          };
        }
      }
      const stores = (n) => `${n} online store${n === 1 ? "" : "s"}`;
      return {
        text:
          (closestMatch ? `No shop or online store has a **${asked}**, so here are the closest: other **${nouns(q)}**. ` : "") +
          (closest && closest.distanceKm <= 50
            ? `You can get **${closestMatch ? nouns(q) : asked}** at **${near.length} shop${near.length === 1 ? "" : "s"}** near ${place}. The closest is **${closest.name}**, ${away(closest.distanceKm)}.` +
              (onlineRows.length ? ` It's also sold by ${stores(onlineRows.length)}.` : "")
            : closest
              ? // Only far-away shops (e.g. you're in Hyderabad, the sample shops are in Bengaluru): say so plainly.
                `No shop near ${place} has **${closestMatch ? nouns(q) : asked}**. The nearest is **${closest.name}** in ${closest.city}, ${Math.round(closest.distanceKm)} km away` +
                (onlineRows.length ? `, so buying online is easier: ${stores(onlineRows.length)} sell${onlineRows.length === 1 ? "s" : ""} it.` : ".")
              : `No shop in your city (within ${CITY_LIMIT_KM} km of ${place}) has **${closestMatch ? nouns(q) : asked}**` +
                (onlineRows.length ? `, but ${stores(onlineRows.length)} sell${onlineRows.length === 1 ? "s" : ""} it and deliver to you.` : ", and I couldn't find it online either.")) +
          " Shop stock and online prices are sample data until stores are connected." + locationNote,
        cards: [...(nearRows.length ? [{ type: "rows", title: closest && closest.distanceKm > 50 ? "Nearest shops (far away)" : here?.source === "project" ? "Shops near your project site" : "Shops near you", rows: nearRows, rowLinks: nearEntries.map((e) => e.links || null) }] : []), ...(onlineRows.length ? [{ type: "rows", title: "Online, in stock", rows: onlineRows, rowLinks: onlineRowLinks }] : [])],
        suggestions: [`Find cheaper ${closestMatch ? noun(q) : asked}`, "Am I within budget?"],
      };
    }

    const room = ctx.memory.roomId && project.rooms.some((r) => r.id === ctx.memory.roomId) && !has(m, ...Object.keys(ROOM_WORDS)) ? project.rooms.find((r) => r.id === ctx.memory.roomId) : pickRoom(project, m, ctx.memory);
    if (room) ctx.memory.roomId = room.id;

    // "Add it to my budget" / "add to budget estimator": copy each room's chosen design (its shopping list) into the budget.
    // A room named in the message -> just that room; otherwise every room that has a chosen design.
    if (isAddToBudget(m)) {
      if (!project.rooms.length) return { text: `**${project.name}** has no rooms yet. Ask the Project planner to add some.` };
      const rest = m.split(project.name.toLowerCase()).join(" ");
      const explicit = project.rooms.filter(
        (r) => rest.includes(r.name.toLowerCase()) || Object.entries(ROOM_WORDS).some(([w, t]) => t === r.type && new RegExp(`\\b${w}\\b`).test(rest)),
      );
      // "Add all rooms budget in the budget estimator": every room goes in, even rooms without a chosen design
      // (one confirmation; the best-fit design is chosen for them, and rooms with no designs get some first).
      if (!explicit.length && /\b(all|every|each|whole|entire)\b/.test(rest)) {
        const plan = [];
        for (const r of project.rooms) {
          const designs = await act("listDesigns", { projectId: project.id, roomId: r.id, roomName: r.name });
          plan.push({ room: r, designs, design: designs.find((x) => x.selected) || null });
        }
        const { rows, budget } = await act("addAllRoomsToBudget", { projectId: project.id, projectName: project.name, plan });
        const done = rows.filter((x) => !x.error);
        const failed = rows.filter((x) => x.error);
        const total = budget?.totals?.total;
        ctx.memory.projectId = project.id;
        return {
          text:
            (done.length
              ? `Added **${done.length === rows.length ? (rows.length === 1 ? "the only room" : `all ${rows.length} rooms`) : `${done.length} of ${rows.length} rooms`}** of **${project.name}** to the budget estimator.` +
                (total != null
                  ? ` The project total is now **${money(total)}**` +
                    (project.budget ? (total <= project.budget ? `, within your budget of ${money(project.budget)}.` : `, **over** your budget of ${money(project.budget)} by ${money(total - project.budget)}.`) : ".")
                  : "")
              : `I couldn't add the rooms of **${project.name}** to the budget.`) +
            (done.some((x) => x.how !== "chosen design") ? " Rooms without a chosen design got the **best-fit** one (cheapest within the room's budget); you can change it any time." : "") +
            (failed.length ? ` Not added: ${failed.map((x) => `${x.room.name} (${x.error})`).join(", ")}.` : "") +
            " You can see every item on the **Budget** page.",
          cards: [
            {
              type: "rows",
              title: `Added to the budget · ${project.name}`,
              rows: rows.map((x) =>
                x.error
                  ? [x.room.name, "Not added", x.error]
                  : [x.room.name, `${x.added} items`, `“${x.design.title}”${x.how !== "chosen design" ? ` (${x.how})` : ""}${x.replaced ? `, replaced ${x.replaced} earlier item${x.replaced === 1 ? "" : "s"}` : ""}`],
              ),
            },
          ],
          suggestions: ["Am I within budget?", "Give me the estimation", "Which rooms are pending for design?"],
        };
      }
      const targets = [];
      const skipped = [];
      for (const r of explicit.length ? explicit : project.rooms) {
        const designs = await act("listDesigns", { projectId: project.id, roomId: r.id, roomName: r.name });
        const d = designs.find((x) => x.selected) || (explicit.length ? designs[0] : null);
        if (d) targets.push([r, d]);
        else skipped.push(r);
      }
      // Nothing chosen anywhere: use the latest design of the room being talked about.
      if (!targets.length && !explicit.length && room) {
        const d = await chosenDesign(act, project, room);
        if (d) {
          targets.push([room, d]);
          skipped.splice(skipped.indexOf(room), 1);
        }
      }
      if (!targets.length) {
        return {
          text:
            (explicit.length ? `**${explicit.map((r) => r.name).join(", ")}** ${explicit.length === 1 ? "has" : "have"} no design yet` : `No room in **${project.name}** has a design yet`) +
            ", so there's no shopping list to add. " +
            `Ask the Design assistant: *"Design my ${(explicit[0] || project.rooms[0]).name.toLowerCase()}"*, choose one, then say *"Add it to my budget"*. For a rough figure without designs, say *"Give me the estimation"*.`,
          suggestions: [`Design my ${(explicit[0] || project.rooms[0]).name.toLowerCase()}`, "Give me the estimation"],
        };
      }
      const rows = [];
      let res;
      for (const [r, d] of targets) {
        res = await act("applyMaterials", { id: d.id, title: d.title, roomName: r.name });
        rows.push([r.name, `${res.added} items from “${d.title}”${res.replaced ? ` (replaced ${res.replaced} earlier items)` : ""}`]);
      }
      ctx.memory.roomId = targets[0][0].id;
      const total = res.budget.totals.total;
      return {
        text:
          `Added the shopping list${targets.length > 1 ? "s" : ""} for **${targets.map(([r]) => r.name).join(", ")}** to the budget of ${project.name}. ` +
          `The project total is now **${money(total)}**` +
          (project.budget ? (total <= project.budget ? `, within your budget of ${money(project.budget)}.` : `, **over** your budget of ${money(project.budget)} by ${money(total - project.budget)}.`) : ".") +
          (skipped.length ? ` Not added: ${skipped.map((r) => r.name).join(", ")} (no design chosen yet). To add every room anyway, say *"Add all rooms to the budget"*: I will choose the best-fit design for them.` : "") +
          " You can see every item on the **Budget** page.",
        cards: [{ type: "rows", title: "Added to the budget", rows }],
        suggestions: ["Am I within budget?", "Give me the estimation"],
      };
    }

    if (has(m, "shopping list", "materials", "what do i need", "list for", "what to buy")) {
      if (!room) return { text: "This project has no rooms yet." };
      const design = await chosenDesign(act, project, room);
      if (!design) return { text: `${room.name} has no design yet. Ask the Design assistant to create one first.` };
      const plan = await act("designMaterials", { id: design.id, title: design.title });
      const rows = plan.lines.slice(0, 8).map((l) => [`${l.name}${l.brand ? ` (${l.brand})` : ""}`, `${l.quantity} ${l.unit}`]);
      return {
        text:
          `Shopping list for **${room.name}** from “${design.title}”: ${plan.lines.length} items, about **${money(plan.totals.total)}** with labour, delivery and GST.` +
          (plan.roomBudget ? (plan.withinBudget ? ` That fits the room budget of ${money(plan.roomBudget)}.` : ` That is **over** the room budget of ${money(plan.roomBudget)}.`) : ""),
        cards: [{ type: "rows", title: plan.lines.length > 8 ? `First 8 of ${plan.lines.length} items` : "Items", rows }],
        suggestions: ["Add it to my budget", "Am I within budget?"],
      };
    }

    // Only budget questions get the budget summary; anything else goes to the right assistant.
    if (!has(m, "budget", "total", "spend", "spent", "cost", "within", "over", "how much", "money", "afford", "estimate", "breakdown", "gst", "labour", "delivery") && m.split(" ").length > 2) {
      return { fallback: true, text: `I didn't understand “${msg}”. I can check your budget, make a shopping list, give a product's price, or find where to buy it.`, suggestions: this.suggestions };
    }
    const b = await act("getBudget", { projectId: project.id, name: project.name });
    const t = b.totals;
    return {
      text:
        `**${project.name}**: ${b.items.length} item${b.items.length === 1 ? "" : "s"} in the budget, total **${money(t.total)}**.` +
        (has(m, "gst", "tax") ? ` GST (${Math.round(t.taxRate * 100)}%) is **${money(t.tax)}** of that.` : "") +
        (has(m, "labour", "labor") ? ` Labour is **${money(t.labour)}**.` : "") +
        (has(m, "delivery") ? ` Delivery is **${money(t.delivery)}**.` : "") +
        (project.budget ? (b.withinBudget ? ` That is within your budget of ${money(project.budget)} (${money(project.budget - t.total)} left).` : ` That is **over** your budget of ${money(project.budget)} by ${money(t.total - project.budget)}.`) : ""),
      cards: [{ type: "rows", title: "Breakdown", rows: [["Materials", money(t.materials)], ["Furniture", money(t.furniture)], ["Labour", money(t.labour)], ["Delivery", money(t.delivery)], ["GST", money(t.tax)], ["Total", money(t.total)]] }],
      suggestions: project.rooms[0] ? [`Make a shopping list for my ${project.rooms[0].name.toLowerCase()}`] : [],
    };
  },
};

// ---------------------------------------------------------------- creating a project from one sentence

const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, single: 1, double: 2 };
const toNumber = (w) => (/^\d+$/.test(w) ? Number(w) : NUMBER_WORDS[w]);

/** "create a project", "new 3BHK flat", "start a villa project" (but not "design my room"). */
const isCreateProject = (m) =>
  has(m, "create", "new ", "add project", "add a project", "add an project", "add new", "add my", "start", "set up", "setup", "make a") &&
  has(m, "project", "home", "house", "flat", "apartment", "villa", "bhk", "bedroom") &&
  // "design my bedroom" is not a new project, but "create a project … and create AI designs" is.
  (!has(m, "design", "shopping list") || /\b(create|add|new|start|make|set up)\b[^.]*\bproject\b/.test(m)) &&
  !isAddRoom(m) &&
  !isEditProject(m) &&
  // "create designs for all rooms in my project" is designs; "create a project … with designs" is still a new project
  !(isDesignAll(m) && !/\b(create|add|start|make|set up)\s+(a\s+|an\s+)?(new\s+)?project\b/.test(m)); // "change the budget of my new project" is a change, not a new project

/** "Rename My Dream Home to Lake View", "change the project name to …", "call it …". */
const isRenameProject = (m) =>
  /\brename\b/.test(m) || (/\b(change|update|edit|set|modify)\b/.test(m) && /\bname\b/.test(m)) || /\b(call it|name it|call the project|name the project|call my project|name my project)\b/.test(m);

/** The new name in a rename request ("… to Lake View Home", "call it Amma's House", "new name is X"), or null. */
function newProjectName(msg) {
  const clean = (s) => s.trim().replace(/^["“'‘]+|["”'’.!]+$/g, "").trim();
  // A new name in double quotes is taken exactly: rename "Dream Home" to "Sea View 2.0". (A quoted name with no
  // "to"/"as"/"call it" before it is the OLD name: rename "Dream Home" -> ask for the new one.)
  const q = quotedName(msg);
  if (q) {
    const lead = msg.slice(0, msg.lastIndexOf(q.raw));
    if (/\b(to|as|into|called|named|name it|call it|is|be)\s*[:=]?\s*$/i.test(lead) || /[:=]\s*$/.test(lead)) return q.text.length <= 80 ? q.text : null;
    // rename bedroom 2 to Guest Room in "Lake House": the quoted name says WHICH project; the new name is before it.
    if (/\b(in|of|for|from|at|inside)\s*$/i.test(lead)) msg = lead.replace(/\s*\b(in|of|for|from|at|inside)\s*$/i, "") + msg.slice(msg.lastIndexOf(q.raw) + q.raw.length);
    else if (/\b(rename|change|update|edit|set|modify)\b/i.test(lead) && !/\bto\b|\bas\b/i.test(msg.slice(msg.lastIndexOf(q.raw) + q.raw.length))) return null;
  }
  const hit =
    msg.match(/\b(?:call it|name it|call (?:the|my) project|name (?:the|my) project)\s+(?:as\s+)?(.+)$/i) ||
    msg.match(/\bnew name\s*(?:is|should be|=|:)?\s+(.+)$/i) ||
    msg.match(/\bname\s+(?:as|should be|is)\s+(.+)$/i) ||
    msg.match(/\b(?:rename|change|update|edit|set|modify)\b.*?\b(?:to|as|into)\s+(.+)$/i);
  const name = hit ? clean(hit[1]) : "";
  return name && name.length <= 80 ? name : null;
}

async function renameProjectReply(msg, ctx, act) {
  const newName = newProjectName(msg);
  const projects = await act("listProjects");
  if (!projects.length) return NO_PROJECTS;
  // Which project: the one named in the part BEFORE the new name, else the one being talked about, else the latest.
  const before = (newName ? msg.slice(0, msg.toLowerCase().lastIndexOf(newName.toLowerCase())) : msg).toLowerCase();
  const scored = projects
    .map((p) => ({ p, s: words(p.name).filter((w) => !["project", "interiors", "home", "room", "rooms", "bedroom", "bathroom", "kitchen", "living", "dining", "study", "office", "hall", "master", "guest"].includes(w) && new RegExp(`\\b${w}\\b`).test(before)).length + (before.includes(p.name.toLowerCase()) ? 5 : 0) }))
    .sort((a, b) => b.s - a.s);
  const project = (scored[0].s > 0 && scored[0].p) || projects.find((p) => p.id === ctx.memory.projectId) || projects[0];
  if (!newName) return { text: `What should **${project.name}** be called? For example: *"Rename ${project.name} to ${/lake view/i.test(project.name) ? "Green Nest" : "Lake View Home"}"*.` };
  if (newName.toLowerCase() === project.name.toLowerCase()) return { text: `**${project.name}** already has that name.` };
  if (projects.some((p) => p.id !== project.id && p.name.toLowerCase() === newName.toLowerCase())) {
    return { text: `You already have a project called **${newName}**. Choose a different name so the two don't get mixed up.` };
  }
  await act("renameProject", { projectId: project.id, oldName: project.name, newName });
  ctx.memory.projectId = project.id;
  return {
    text: `Done: **${project.name}** is now called **${newName}**. Its rooms, budget and designs are unchanged.`,
    suggestions: ["Plan my project", "Show my rooms"],
  };
}

// ---------------------------------------------------------------- changing a project or its rooms

/** An amount of money in a sentence: "10 lakh", "₹12,00,000", "1.5 cr", "50k", "to 300000". Null when there is none. */
function parseAmount(m) {
  const hit =
    m.match(/(?:₹|rs\.?|inr)\s*([\d,.]+)\s*(lakhs?|lac|l|crores?|cr|k)?\b/) ||
    m.match(/\b([\d,.]*\d)\s*(lakhs?|lac|crores?|cr|k)\b/) ||
    m.match(/\b(?:to|by|as|is|of|=)\s*([\d,.]*\d)\s*(lakhs?|lac|l|crores?|cr|k)?\b/);
  if (!hit) return null;
  const n = Number(hit[1].replace(/,/g, ""));
  const unit = hit[2] || "";
  const amount = Math.round(n * (/^(lakhs?|lac|l)$/.test(unit) ? 100000 : /^(crores?|cr)$/.test(unit) ? 10000000 : unit === "k" ? 1000 : 1));
  return amount > 0 ? amount : null;
}

/** A room size: "12 x 10", "12x10 ft", "12 by 10", "12 ft by 10 ft". */
const DIMS = /(\d+(?:\.\d+)?)\s*(?:ft|feet|')?\s*(?:x|×|by|\*)\s*(\d+(?:\.\d+)?)/;
const EDIT_VERBS = /\b(change|update|edit|set|modify|make|increase|decrease|reduce|raise|lower|cut|resize|remove|delete|drop|move|shift|rename|correct)\b/;
const ROOM_WORD_RE = /\b(room|bedroom|kitchen|bathroom|toilet|living|dining|study|office|hall|balcony|pooja)\b/;

/** "Set the budget to 10 lakh", "make the kitchen 12 x 10", "remove Bedroom 3", "change location to Pune", "rename …". */
const isEditProject = (m) =>
  EDIT_VERBS.test(m) &&
  !/^(how|what|why|should|can i|could i|is|are|which|tips?)\b/.test(m.trim()) && // advice questions, not changes
  !/\bcreate\b|\b(add|start|make|set up)\b[^.]*\bnew project\b|\badd (a |an )?project\b/.test(m) && // "change the budget of my new project" is still a change
  !/\bmake an? (new )?(\d\s*)?(project|bhk|home|house|flat|villa|apartment)\b/.test(m) &&
  ((/\bbudget\b/.test(m) && (parseAmount(m) != null || /\b(change|update|edit|set|modify)\b/.test(m))) ||
    /\b(location|city|site|address)\b/.test(m) ||
    /\b(move|shift)\b.*\bto\b/.test(m) ||
    (DIMS.test(m) && ROOM_WORD_RE.test(m)) ||
    (/\b(size|dimension|dimensions|area)\b/.test(m) && /\b(change|update|edit|set|modify|resize)\b/.test(m)) ||
    (/\b(remove|delete|drop)\b/.test(m) && (ROOM_WORD_RE.test(m) || /["“”]/.test(m))) || // a quoted room: Remove "Gym" from "Ravi Home"
    isRenameProject(m));

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Which project and room a change is about. A project named in full wins; else a project that has the named room. */
function findTarget(projects, fullM, memory) {
  // Quoted text that isn't an existing project or room is a NEW name ("… to "Kids Room – Blue""): its words don't pick anything.
  const known = new Set(projects.flatMap((p) => [p.name, ...(p.rooms || []).map((r) => r.name)]).map((s) => s.toLowerCase()));
  // A quoted name right after "to"/"as" is always the NEW name, even if a room is already called that.
  const m = fullM.replace(/["“”]\s*([^"“”]+?)\s*["“”]/g, (all, inner, at) =>
    known.has(inner.toLowerCase()) && !/\b(to|as|into|called|named)\s*$/.test(fullM.slice(0, at)) ? ` ${inner} ` : " ",
  );
  const named = projects.filter((p) => m.includes(p.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0];
  const rest = named ? m.split(named.name.toLowerCase()).join(" ") : m; // "Guest Bedroom" (a project) is not a bedroom
  const byNameIn = (p) => (p.rooms || []).filter((r) => new RegExp(`\\b${escapeRe(r.name.toLowerCase())}\\b`).test(rest)).sort((a, b) => b.name.length - a.name.length)[0] || null;
  const byTypeIn = (p) => {
    for (const [word, type] of Object.entries(ROOM_WORDS)) if (new RegExp(`\\b${word}\\b`).test(rest)) return (p.rooms || []).find((r) => r.type === type) || null;
    return null;
  };
  const numbered = /\b(bed\s*room|bathroom)\s*\d+\b/.test(rest); // "Bedroom 3": a specific room, never guessed
  if (named) return { project: named, room: byNameIn(named) || (numbered ? null : byTypeIn(named)), rest };
  const scored = projects
    .map((p) => ({ p, s: words(p.name).filter((w) => !["project", "interiors", "home", "my", "room", "rooms", "bedroom", "bedrooms", "bathroom", "kitchen", "living", "dining", "study", "office", "hall", "master", "guest"].includes(w) && new RegExp(`\\b${w}\\b`).test(m)).length }))
    .sort((a, b) => b.s - a.s);
  const current = (scored[0].s > 0 && scored[0].p) || projects.find((p) => p.id === memory.projectId) || projects[0];
  // An exact room name ("Bedroom 2") beats a room of the same kind: look for it in every project before guessing by kind.
  const exact = byNameIn(current) ? current : projects.find((p) => byNameIn(p));
  if (exact) return { project: exact, room: byNameIn(exact), rest };
  if (numbered) return { project: current, room: null, rest }; // "Bedroom 3" that doesn't exist: don't guess another bedroom
  const other = byTypeIn(current) ? current : projects.find((p) => byTypeIn(p));
  return other ? { project: other, room: byTypeIn(other), rest } : { project: current, room: null, rest };
}

const EDIT_HELP = (p) =>
  `I can change **${p.name}** for you. For example:\n` +
  `- *"Rename ${p.name} to Lake View Home"*\n- *"Set the budget to 12 lakh"* or *"Increase the budget by 2 lakh"*\n- *"Change the location to Pune"*\n` +
  `- *"Make the kitchen 12 x 10"*, *"Set the master bedroom budget to 3 lakh"*, *"Rename Bedroom 2 to Kids Room"*\n- *"Remove Bedroom 3"* or *"Add a bathroom"*`;

async function editProjectReply(msg, ctx, act) {
  const m = msg.toLowerCase();
  const projects = await act("listProjects");
  if (!projects.length) return NO_PROJECTS;
  const { project, room, rest } = findTarget(projects, m, ctx.memory);
  ctx.memory.projectId = project.id;
  if (room) ctx.memory.roomId = room.id;
  const done = (text) => ({ text, suggestions: ["What are my projects?", "Give me the estimation", "Plan my project"] });

  // Remove a room.
  if (/\b(remove|delete|drop)\b/.test(m)) {
    if (!room) {
      if (/\bproject\b/.test(m)) return { text: "To delete a whole project, open **My Projects** and use its delete button. I don't delete projects, so nothing is lost by mistake." };
      return { text: `Which room should I remove from **${project.name}**? It has: ${project.rooms.map((r) => r.name).join(", ") || "no rooms"}.` };
    }
    await act("deleteRoom", { projectId: project.id, projectName: project.name, roomId: room.id, roomName: room.name });
    ctx.memory.roomId = null;
    const remaining = project.rooms.filter((r) => r.id !== room.id);
    return {
      ...done(`Removed **${room.name}** from **${project.name}**, with its designs and budget items. ${remaining.length} room${remaining.length === 1 ? "" : "s"} left.`),
      cards: [roomsCard({ ...project, rooms: remaining })],
    };
  }

  // Rename: a room ("rename Bedroom 2 to Kids Room") or, when no room is named before the new name, the project.
  if (isRenameProject(m)) {
    const newName = newProjectName(msg);
    const at = newName ? rest.lastIndexOf(newName.toLowerCase()) : -1; // -1: the new name was in quotes and is already left out
    const before = at >= 0 ? rest.slice(0, at) : rest;
    const roomWords = [escapeRe(room?.name.toLowerCase() || "@@"), ...Object.entries(ROOM_WORDS).filter(([, t]) => t === room?.type).map(([w]) => w)];
    const roomBefore = room && new RegExp(`\\b(${roomWords.join("|")})\\b`).test(before);
    // "Rename Bedroom 2 to …" when there is no Bedroom 2: say so; never rename a project instead.
    const missingRoom = before.match(/\b((?:master |guest |kids? )?(?:bed\s*room|bathroom)\s*\d+)\b/);
    if (!room && missingRoom && !/\bproject\b/.test(before)) {
      return { text: `**${project.name}** has no room called **${cap(missingRoom[1])}**. Its rooms are: ${project.rooms.map((r) => r.name).join(", ") || "none yet"}. Which one should I rename?`, cards: [roomsCard(project)] };
    }
    if (!roomBefore || /\bproject\b/.test(before)) return renameProjectReply(msg, ctx, act);
    if (!newName) return { text: `What should **${room.name}** be called? For example: *"Rename ${room.name} to Kids Room"*.` };
    if (project.rooms.some((r) => r.id !== room.id && r.name.toLowerCase() === newName.toLowerCase())) return { text: `**${project.name}** already has a room called **${newName}**. Choose a different name.` };
    await act("updateRoom", { projectId: project.id, roomId: room.id, changes: { name: newName }, summary: `Rename the room “${room.name}” in “${project.name}” to “${newName}”` });
    return done(`Done: the room **${room.name}** in ${project.name} is now called **${newName}**.`);
  }

  // A room's size.
  const dims = m.match(DIMS);
  if (dims && room) {
    const [length, width] = [Number(dims[1]), Number(dims[2])];
    if (length < 3 || width < 3 || length > 200 || width > 200) return { text: `${length} × ${width} ft doesn't look like a room size. Give it in feet, for example *"Make the ${room.name.toLowerCase()} 12 x 10"*.` };
    await act("updateRoom", { projectId: project.id, roomId: room.id, changes: { length, width, unit: "ft" }, summary: `Change ${room.name} in “${project.name}” from ${room.length} × ${room.width} ft to ${length} × ${width} ft` });
    const typical = Math.round((length * width * (RATE_PER_SQFT[room.type] || 1500)) / 1000) * 1000;
    return done(
      `Done: **${room.name}** in ${project.name} is now **${length} × ${width} ft** (${length * width} sq ft, was ${room.length * room.width}). ` +
        `At typical rates a room this size costs about ${money(typical)}` +
        (room.budget ? `; its budget is ${money(room.budget)}. Say *"Set the ${room.name.toLowerCase()} budget to …"* to change it.` : "."),
    );
  }
  if (dims && !room) return { text: `Which room should be ${dims[1]} × ${dims[2]} ft? **${project.name}** has: ${project.rooms.map((r) => r.name).join(", ") || "no rooms yet"}.` };
  if (!dims && room && /\b(size|dimension|dimensions|area)\b/.test(m)) return { text: `What size should **${room.name}** be? It is ${room.length} × ${room.width} ft now. For example: *"Make the ${room.name.toLowerCase()} 12 x 10"*.` };

  // Budget: a room's (when a room is named) or the project's. "Set to X", "increase by X", "reduce by X".
  if (/\bbudget\b/.test(m)) {
    const amount = parseAmount(m.replace(DIMS, ""));
    const target = room ? room.name : project.name;
    const current = Number((room ? room.budget : project.budget) || 0);
    if (amount == null) return { text: `What should the budget for **${target}** be? It is ${current ? money(current) : "not set"} now. For example: *"Set the budget to 10 lakh"*.` };
    const by = /\bby\b/.test(m);
    const up = by && /\b(increase|raise|add|more|extra|up)\b/.test(m);
    const down = by && /\b(decrease|reduce|lower|cut|less|down)\b/.test(m);
    const next = up ? current + amount : down ? current - amount : amount;
    if (next <= 0) return { text: `That would take the budget for **${target}** to ${money(next)}. It is ${money(current)} now: give a smaller cut, or a new total.` };
    const summary = `Change the budget of ${room ? `${room.name} in “${project.name}”` : `“${project.name}”`} from ${current ? money(current) : "not set"} to ${money(next)}`;
    if (room) await act("updateRoom", { projectId: project.id, roomId: room.id, changes: { budget: next }, summary });
    else await act("updateProject", { projectId: project.id, changes: { budget: next }, summary });
    let note = "";
    if (room && project.budget) {
      const roomsTotal = project.rooms.reduce((s, r) => s + Number(r.id === room.id ? next : r.budget || 0), 0);
      if (roomsTotal > project.budget) note = ` The room budgets now add up to ${money(roomsTotal)}, more than the project budget of ${money(project.budget)}.`;
    }
    return done(`Done: the budget for **${target}**${room ? ` in ${project.name}` : ""} is now **${money(next)}** (was ${current ? money(current) : "not set"}).${note}`);
  }

  // Location: "change the location to Gachibowli, Hyderabad", "move the project to Pune".
  if (/\b(location|city|site|address|move|shift)\b/.test(m)) {
    const hit = msg.match(/\b(?:to|as|is)\s+([^.!?]+?)\s*[.!?]*$/i);
    const place = hit && hit[1].trim().replace(/^the\s+/i, "").replace(/\b[a-z]/g, (c) => c.toUpperCase());
    if (!place) return { text: `Where is **${project.name}**? It says ${project.location || "no location"} now. For example: *"Change the location to Madhapur, Hyderabad"*.` };
    await act("updateProject", { projectId: project.id, changes: { location: place }, summary: `Change the location of “${project.name}” from ${project.location || "not set"} to ${place}` });
    return done(`Done: **${project.name}** is now in **${place}** (was ${project.location || "not set"}). Shop searches for this project will look near the new place.`);
  }

  return { text: EDIT_HELP(project) };
}

/** "Add a kitchen to my Dream Home", "add 2 bathrooms to the project": a room for an existing project. */
const isAddRoom = (m) =>
  /\badd\b/.test(m) && /\b(room|bed\s*room|kitchen|bath\s*room|toilet|living|hall|dining|study|office)s?\b/.test(m) && /\b(to|in|into)\s+(my|the|this|our)\b|\bto\s+[a-z"“0-9]/.test(m) && !has(m, "add project", "add a project", "add new project") &&
  !/\b(to|in|into)\s+(my\s+|the\s+|this\s+|our\s+)?budget\b/.test(m); // "add the dining room to my budget" = its shopping list, not a new room

/** Typical interior cost per sq ft when no budget is given (mid-range, sample figures). */
const RATE_PER_SQFT = { Kitchen: 3500, Bathroom: 2500, "Living Room": 1500, Bedroom: 1500, "Dining Room": 1500, Office: 1500 };

/** Typical room sizes (ft) and each room's share of the budget. */
const ROOM_DEFAULTS = {
  "Master Bedroom": { type: "Bedroom", length: 14, width: 12, share: 3 },
  Bedroom: { type: "Bedroom", length: 12, width: 11, share: 2 },
  "Living Room": { type: "Living Room", length: 16, width: 14, share: 3 },
  Kitchen: { type: "Kitchen", length: 10, width: 8, share: 3 },
  Bathroom: { type: "Bathroom", length: 8, width: 6, share: 1 },
  Dining: { type: "Dining Room", length: 11, width: 10, share: 1.5 },
  Study: { type: "Office", length: 10, width: 9, share: 1.5 },
};

/** Reads a sentence like "new 3BHK flat in Madhapur, budget 15 lakh, modern" into a project and its rooms. */
/** Text in double quotes ("Farm House" or “Farm House”): a name to take exactly as typed. The last one wins. */
function quotedName(msg) {
  const all = [...msg.matchAll(/["“”]\s*([^"“”]+?)\s*["“”]/g)];
  return all.length ? { text: all.at(-1)[1].trim(), raw: all.at(-1)[0] } : null;
}

function planNewProject(rawMsg, user) {
  // A name in double quotes is used exactly, and its words aren't read as rooms or details
  // ("Bedroom Villa" in quotes adds no bedroom). The kind of property can still come from it ("Farm House").
  const quoted = quotedName(rawMsg);
  const msg = quoted ? rawMsg.replace(quoted.raw, " ") : rawMsg;
  const kindText = rawMsg.toLowerCase();
  const m = msg.toLowerCase();
  const count = (re) => {
    const hit = m.match(re);
    return hit ? toNumber(hit[1]) || 0 : 0;
  };
  const bhk = count(/\b(\d|one|two|three|four|five)\s*-?\s*bhk\b/);
  // Bedrooms listed by name ("Master Bedroom, Bedroom 2, Guest Bedroom") count one each.
  const listedBedrooms = new Set((m.match(/\b(?:master|guest|kids?'?|children'?s|parents'?)\s+bed\s*room\b|\bbed\s*room\s*\d+\b/g) || []).map((s) => s.replace(/\s+/g, " "))).size;
  const bedrooms = bhk || Math.max(count(/\b(\d|one|two|three|four|five|six)\s*-?\s*(?:bed\s*rooms?|bedrooms?|beds?)\b/), listedBedrooms) || (has(m, "bedroom") ? 1 : 0);
  const bathrooms = count(/\b(\d|one|two|three|four)\s*-?\s*(?:bath\s*rooms?|bathrooms?|toilets?|washrooms?)\b/) || (has(m, "bathroom", "toilet", "washroom") ? 1 : 0);

  const names = [];
  for (let i = 1; i <= bedrooms; i++) names.push(i === 1 ? "Master Bedroom" : `Bedroom ${i}`);
  // A BHK means bedrooms + hall (living room) + kitchen.
  if (bhk || has(m, "living", "hall", "lounge")) names.push("Living Room");
  if (bhk || has(m, "kitchen")) names.push("Kitchen");
  if (has(m, "dining")) names.push("Dining");
  if (has(m, "study", "office", "work room")) names.push("Study");
  for (let i = 1; i <= bathrooms; i++) names.push(bathrooms === 1 ? "Bathroom" : `Bathroom ${i}`);
  // No rooms named ("create a farm house project near madhapur")? Add the usual rooms for that kind of property.
  const usualRooms = !names.length;
  if (usualRooms) {
    if (has(m, "studio")) names.push("Living Room", "Kitchen");
    else if (has(m, "office", "shop", "store", "showroom")) names.push("Study");
    else names.push("Living Room", "Master Bedroom", "Kitchen");
  }

  // "budget 25 lakh", "₹25,00,000", "25 lakh", and the number before the word: "in 2500000 budget".
  const budgetHit =
    m.match(/(?:budget|₹|rs\.?|inr)\s*(?:of|is|:)?\s*([\d,.]+)\s*(lakh|lakhs|lac|l|crore|cr|k)?\b/) ||
    m.match(/\b([\d,.]+)\s*(lakh|lakhs|lac|crore|cr|k)?\s*(?:rupees?\s*)?budget\b/) ||
    m.match(/\b([\d,.]+)\s*(lakh|lakhs|lac|crore|cr)\b/);
  let budget = null;
  if (budgetHit) {
    const n = Number(budgetHit[1].replace(/,/g, ""));
    const unit = budgetHit[2] || "";
    budget = Math.round(n * (/^(lakh|lakhs|lac|l)$/.test(unit) ? 100000 : /^(crore|cr)$/.test(unit) ? 10000000 : unit === "k" ? 1000 : 1));
  }
  const farmHouse = has(kindText, "farm house", "farmhouse", "farm-house");
  const propertyType = has(kindText, "villa") ? "Villa" : farmHouse || has(kindText, "independent", "house", "bungalow", "cottage") ? "Independent House" : has(kindText, "studio") ? "Studio" : has(kindText, "office") && !has(kindText, "home office") ? "Office" : "Apartment";
  // Location: "in Madhapur", "near madhapur", "at Gachibowli, Hyderabad" (any capitals). Ends where the details start.
  const locHit = msg.match(/\b(?:in|at|near|located in|location)\s+([a-z][\w.'\- ]*?(?:,\s*[a-z][\w.'\- ]*?)?)(?=\s+(?:with|budget|for|and|having|of|area|size)\b|\s+\d|,\s*(?:with|budget|\d)|[.;]|$)/i);
  const notAPlace = (s) => /^(the|a|an|my|our|it|budget|total|living|kitchen|bed|bath|dining|study|lakh|crore)\b/i.test(s);
  const titleCase = (s) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
  const location = locHit && !notAPlace(locHit[1]) ? titleCase(locHit[1].trim()) : user?.city || "";
  // The name ends where the details start: "called Sea View Home with 2 bedrooms in Kochi" -> "Sea View Home".
  const nameHit = msg.match(/\b(?:called|named|name it)\s+["“]?(.+?)["”]?(?=\s+(?:with|in|at|near|budget|for|and|having)\b|,|\.|$)/i);
  const style = INTERIOR_STYLES.find((s) => m.includes(s.toLowerCase())) || "Modern";
  const name = quoted
    ? quoted.text
    : nameHit
    ? nameHit[1].trim()
    : `${bhk ? `${bhk}BHK ` : bedrooms ? `${bedrooms}-Bedroom ` : ""}${farmHouse ? "Farm House" : propertyType === "Apartment" ? "Home" : propertyType} Interiors`;

  // Sizes the person gave: "kitchen and living room 120sqft", "master bedroom 14x12", "bedrooms 110 sq ft each".
  const sizes = {}; // room name (or "Bedroom" for all bedrooms) -> { length, width }
  const ROOM_WORD = "master bed\\s*room|bed\\s*rooms?|kitchen|living(?:\\s*room)?|hall|bath\\s*rooms?|dining(?:\\s*room)?|study";
  const nameFor = (w) => {
    const x = w.toLowerCase().replace(/\s+/g, " ");
    if (x.startsWith("master")) return "Master Bedroom";
    if (x.startsWith("bed")) return "Bedroom";
    if (x.startsWith("kitchen")) return "Kitchen";
    if (x.startsWith("living") || x === "hall") return "Living Room";
    if (x.startsWith("bath")) return "Bathroom";
    if (x.startsWith("dining")) return "Dining";
    return "Study";
  };
  // Only "and"/"&" join rooms that share one size; a comma separates different details ("2 bedrooms, master bedroom 14x12").
  const SQFT = "(?:sq\\.?\\s*f(?:ee)?ts?|sqft|sft|square\\s*f(?:ee|oo)?ts?|sq\\s*feets?)"; // sq ft, sqft, sq feet, sqfeets, square feet
  const sizeRe = new RegExp(`((?:${ROOM_WORD})(?:\\s*(?:and|&)\\s*(?:${ROOM_WORD}))*)\\s*(?:of|is|are|:|-|=)?\\s*(?:(\\d+(?:\\.\\d+)?)\\s*(?:x|×|\\*|by)\\s*(\\d+(?:\\.\\d+)?)\\s*(?:ft|feet)?|(\\d+)\\s*${SQFT})`, "gi");
  for (const hit of msg.matchAll(sizeRe)) {
    let dims;
    if (hit[2]) dims = { length: Math.round(Number(hit[2])), width: Math.round(Number(hit[3])) };
    else {
      const area = Number(hit[4]);
      const length = Math.max(1, Math.round(Math.sqrt(area * 1.25)));
      dims = { length, width: Math.max(1, Math.round(area / length)) };
    }
    for (const w of hit[1].split(/\s*(?:,|and|&)\s*/i).filter(Boolean)) sizes[nameFor(w)] = dims;
  }
  // "4 bedrooms 150 sq ft each" covers the master bedroom too, unless it was given its own size.
  // A total size with no room named ("farm house 200 sq feet") is shared between the rooms by their usual proportions.
  let totalArea = null;
  if (!Object.keys(sizes).length) {
    const t = msg.match(new RegExp(`(\\d+)\\s*${SQFT}`, "i"));
    if (t) totalArea = Number(t[1]);
  }
  const sizeFor = (n) => sizes[n] || (n.startsWith("Bedroom") || n === "Master Bedroom" ? sizes.Bedroom : null) || (n.startsWith("Bathroom") ? sizes.Bathroom : null);

  const shareOf = (n) => (ROOM_DEFAULTS[n] || ROOM_DEFAULTS[n.replace(/ \d+$/, "")] || ROOM_DEFAULTS.Bedroom).share;
  const totalShare = names.reduce((s, n) => s + shareOf(n), 0);
  const rooms = names.map((n) => {
    const d = ROOM_DEFAULTS[n] || ROOM_DEFAULTS[n.replace(/ \d+$/, "")] || ROOM_DEFAULTS.Bedroom;
    let given = sizeFor(n);
    if (!given && totalArea) {
      const area = (totalArea * d.length * d.width) / names.reduce((s, x) => { const dd = ROOM_DEFAULTS[x] || ROOM_DEFAULTS[x.replace(/ \d+$/, "")] || ROOM_DEFAULTS.Bedroom; return s + dd.length * dd.width; }, 0);
      const length = Math.max(1, Math.round(Math.sqrt(area * 1.25)));
      given = { length, width: Math.max(1, Math.round(area / length)) };
    }
    return { name: n, type: d.type, length: given?.length ?? d.length, width: given?.width ?? d.width, height: 10, unit: "ft", style, colour: "warm-neutrals", budget: budget ? Math.round((budget * d.share) / totalShare / 1000) * 1000 : "", sizeGiven: Boolean(given) };
  });
  // No budget given: estimate one from room sizes (rate per sq ft by room type), and say it's an estimate.
  let estimated = false;
  if (!budget) {
    estimated = true;
    for (const r of rooms) r.budget = Math.round((r.length * r.width * (RATE_PER_SQFT[r.type] || 1500)) / 1000) * 1000;
    budget = Math.round(rooms.reduce((s, r) => s + r.budget, 0) / 10000) * 10000;
  }
  return { name, location, propertyType, budget, estimated, rooms, usualRooms, totalArea, description: `Created by the assistant from: “${msg.trim()}”` };
}

/**
 * A project's rooms as a card with buttons: "Remove <room>" on each room, and "+ Bedroom", "+ Bathroom", … under the list.
 * Each button sends an ordinary message (with the names in quotes, so they're read exactly), so the change still asks first.
 */
function roomsCard(project, { title, newIds = new Set(), yourSize = new Set() } = {}) {
  const rooms = project.rooms || [];
  const q = (s) => `"${s}"`;
  const ADD = [
    { label: "+ Bedroom", word: "bedroom" },
    { label: "+ Bathroom", word: "bathroom" },
    { label: "+ Kitchen", word: "kitchen", type: "Kitchen" },
    { label: "+ Living room", word: "living room", type: "Living Room" },
    { label: "+ Dining", word: "dining room", type: "Dining Room" },
    { label: "+ Study", word: "study", type: "Office" },
  ].filter((a) => !a.type || !rooms.some((r) => r.type === a.type)); // a second kitchen is rare: offer only the missing ones
  return {
    type: "rows",
    title: title || `Rooms in ${project.name}`,
    rows: rooms.length
      ? rooms.map((r) => [
          `${r.name}${r.name.toLowerCase().includes(String(r.type).toLowerCase().split(" ")[0]) ? "" : ` (${r.type})`}`,
          `${r.length} × ${r.width} ft${r.budget ? ` · ${money(r.budget)}` : ""}`,
          [newIds.has(r.id) ? "New" : "", yourSize.has(r.id) ? "Your size" : ""].filter(Boolean).join(" · ") || undefined,
        ])
      : [["No rooms yet", "Add one below"]],
    rowActions: rooms.map((r) => ({ label: `Remove ${r.name}`, send: `Remove ${q(r.name)} from ${q(project.name)}` })),
    actions: ADD.map((a) => ({ label: a.label, send: `Add a ${a.word} to ${q(project.name)}` })),
  };
}

/** "Add a kitchen to my Dream Home" -> adds the rooms (with sizes and budgets) to that project, after asking. */
async function addRoomReply(msg, ctx, act) {
  const m = msg.toLowerCase();
  const projects = await act("listProjects");
  if (!projects.length) return NO_PROJECTS;
  // The project named in full, else the one with most matching words, else the one being talked about, else the latest.
  const scored = projects
    .map((p) => ({ p, s: (m.includes(p.name.toLowerCase()) ? 10 : 0) + words(p.name).filter((w) => !["project", "interiors", "room", "rooms", "bedroom", "bathroom", "kitchen", "living", "dining", "study"].includes(w) && new RegExp(`\\b${escapeRe(w)}\\b`).test(m)).length }))
    .sort((a, b) => b.s - a.s);
  const project = (scored[0].s > 0 && scored[0].p) || projects.find((p) => p.id === ctx.memory.projectId) || projects[0];
  // Only the room part of the message (so the project's name doesn't add rooms: "Dream Home" has no rooms in it).
  const at = m.indexOf(project.name.toLowerCase());
  const roomPart = at >= 0 ? msg.slice(0, at) + msg.slice(at + project.name.length) : msg;
  const plan = planNewProject(roomPart, ctx.user);
  if (!plan || plan.usualRooms) return { text: `Which rooms should I add to **${project.name}**? For example: *"Add a kitchen and 2 bathrooms to ${project.name}"*.` };
  // Number new rooms after the ones already there: a third bedroom is "Bedroom 3", not a second "Master Bedroom".
  const existing = project.rooms || [];
  let bedroomNo = existing.filter((r) => r.type === "Bedroom").length;
  let bathNo = existing.filter((r) => r.type === "Bathroom").length;
  const rooms = plan.rooms.map((r) => {
    if (r.type === "Bedroom") {
      const name = ++bedroomNo === 1 ? "Master Bedroom" : `Bedroom ${bedroomNo}`;
      // An extra bedroom gets a normal bedroom's size (not the master's), unless a size was given.
      if (name === "Master Bedroom" || r.sizeGiven) return { ...r, name };
      const d = ROOM_DEFAULTS.Bedroom;
      return { ...r, name, length: d.length, width: d.width, budget: plan.estimated ? Math.round((d.length * d.width * RATE_PER_SQFT.Bedroom) / 1000) * 1000 : r.budget };
    }
    if (r.type === "Bathroom") return { ...r, name: ++bathNo === 1 ? "Bathroom" : `Bathroom ${bathNo}` };
    return existing.some((e) => e.name === r.name) ? { ...r, name: `${r.name} 2` } : r;
  });
  const total = rooms.reduce((s, r) => s + (Number(r.budget) || 0), 0);
  const added = await act("addRooms", { projectId: project.id, projectName: project.name, rooms, total });
  ctx.memory.projectId = project.id;
  ctx.memory.roomId = added[0]?.id;
  return {
    text:
      `Added **${added.length} room${added.length === 1 ? "" : "s"}** to **${project.name}**` +
      (total ? ` with ${plan.estimated ? "an estimated" : "a"} budget of **${money(total)}**${plan.estimated ? " (typical rates; change it in My Projects)" : ""}.` : "."),
    // The project's room list may already hold the new rooms (it's the same list the app updated): list each room once.
    cards: [roomsCard({ ...project, rooms: [...existing.filter((r) => !added.some((a) => a.id === r.id)), ...added] }, { newIds: new Set(added.map((r) => r.id)) })],
    suggestions: [`Design my ${added[0].name.toLowerCase()}`, "Give me the estimation", "Plan my project"],
  };
}

async function createProjectReply(msg, ctx, act) {
  const plan = planNewProject(msg, ctx.user);
  if (!plan) return { text: "Which rooms should the new project have? For example: *\"Create a project with 3 bedrooms and a kitchen\"* or *\"New 3BHK flat in Madhapur, budget 15 lakh\"*." };
  const project = await act("createProject", plan);
  ctx.memory.projectId = project.id;
  ctx.memory.roomId = project.rooms[0]?.id;

  // "… and create AI designs": design every new room in one go (one approval), each from its own budget.
  let designResults = null;
  const m = msg.toLowerCase();
  if (has(m, "design", "concept")) {
    const style = INTERIOR_STYLES.find((s) => m.includes(s.toLowerCase())) || "Modern";
    const palette = pickPalette(m, "warm-neutrals");
    designResults = await act("designAllRooms", { projectId: project.id, projectName: project.name, rooms: project.rooms, style, palette, instructions: msg });
  }
  const made = designResults ? designResults.reduce((s, r) => s + r.designs.length, 0) : 0;
  const live = designResults?.some((r) => r.live);
  const designCards = designCardsWithChoice(project, designResults || []);
  const failed = (designResults || []).filter((r) => r.error);

  return {
    text:
      (designResults
        ? `Created the project and **${made} design concepts** (3 for each room, using each room's budget). ` +
          (live ? "They were drawn by the AI image service. " : "The AI image service isn't set up, so the designs are **sample illustrations**, not AI pictures. ") +
          (failed.length ? `${failed.length} room${failed.length === 1 ? "" : "s"} could not be designed: ${failed[0].error} ` : "") +
          "**Choose one design for each room** with the **Choose** button under it (I'll ask you to confirm each).\n"
        : "") +
      `Created **${project.name}**${plan.location ? ` in ${plan.location}` : ""} (${plan.propertyType}) with **${project.rooms.length} rooms**` +
      (plan.estimated
        ? ` and an **estimated budget of ${money(plan.budget)}** (you didn't give one, so I used typical rates: about ₹1,500/sq ft for rooms, ₹2,500 for bathrooms, ₹3,500 for kitchens). Change it in My Projects.`
        : ` and a budget of **${money(plan.budget)}**, shared between the rooms.`) +
      (plan.usualRooms ? " You didn't list rooms, so I added the usual ones; use the buttons below to add or remove rooms." : "") +
      (plan.totalArea ? ` Your total of **${plan.totalArea} sq ft** is shared between the rooms.` : "") +
      (plan.totalArea
        ? ""
        : plan.rooms.some((r) => r.sizeGiven)
        ? plan.rooms.every((r) => r.sizeGiven)
          ? " Room sizes are the ones you gave."
          : " Rooms marked “your size” use the size you gave; the others are typical sizes: edit them in **My Projects** to match your home."
        : " Room sizes are typical values: edit them in **My Projects** to match your home."),
    cards: [
      roomsCard(project, { title: `Rooms in ${project.name}`, yourSize: new Set(project.rooms.filter((r, i) => plan.rooms[i]?.sizeGiven).map((r) => r.id)) }),
      ...designCards,
    ],
    suggestions: designResults ? ["Make a shopping list for my master bedroom", "Plan my project"] : [`Design my ${project.rooms[0].name.toLowerCase()}`, "Plan my project"],
  };
}

// ---------------------------------------------------------------- 3. Project planner

const projectPlanner = {
  id: "planner",
  name: "Project planner",
  audience: "customer",
  intro: "I create projects, change them (name, budget, location, rooms) and make a step-by-step plan with dates. For example: *\"Set the budget to 12 lakh\"*, *\"Make the kitchen 12 x 10\"* or *\"Plan my project\"*",
  suggestions: ["Plan my project", "What's next?", "Change my project"],
  keywords: ["rename", "project name", "plan", "schedule", "timeline", "next", "when", "steps", "start", "finish", "deadline", "week", "progress", "done", "create", "new project", "project", "bhk", "set up"],
  async brain(msg, ctx, act) {
    const m = msg.toLowerCase();
    // "Create a project with 3 bedrooms" -> make the project and its rooms (asks first).
    if (isCreateProject(m)) return createProjectReply(msg, ctx, act);
    // "Add a kitchen to my Dream Home" -> add rooms to an existing project (asks first).
    if (isAddRoom(m)) return addRoomReply(msg, ctx, act);
    // "Rename My Dream Home to Lake View Home" -> change the project's name (asks first).
    if (isEditProject(m)) return editProjectReply(msg, ctx, act);
    // "Change my project" with nothing to change yet -> say what can be changed.
    if (/\b(change|edit|update|modify)\b/.test(m) && /\b(project|room|rooms)\b/.test(m)) {
      const { project } = await withProject(act, m, ctx);
      return project ? { text: EDIT_HELP(project) } : NO_PROJECTS;
    }
    // "What are my projects?" -> list them, so the user knows the names to rename or plan.
    if (/\b(my|all|list|which|show)\b.*\bprojects\b/.test(m)) {
      const projects = await act("listProjects");
      if (!projects.length) return NO_PROJECTS;
      return {
        text: `You have ${projects.length} project${projects.length > 1 ? "s" : ""}. To change a name, say *"Rename ${projects[0].name} to …"*.`,
        cards: [{ type: "rows", title: "Your projects", rows: projects.map((p) => [p.name, [p.location, p.budget ? money(p.budget) : null].filter(Boolean).join(" · ") || "—"]) }],
        suggestions: ["Plan my project", "Create a new project"],
      };
    }
    if (!has(m, "plan", "next", "schedule", "timeline", "step", "when", "start", "finish", "progress", "done", "to do", "todo", "status") && m.split(" ").length > 2) {
      return { fallback: true, text: `I didn't understand “${msg}”. I can plan a project with dates, or tell you what to do next.`, suggestions: this.suggestions };
    }
    const { project: summary } = await withProject(act, m, ctx);
    if (!summary) return NO_PROJECTS;
    const project = await act("getProject", { id: summary.id, name: summary.name });
    const budget = await act("getBudget", { projectId: project.id, name: project.name });
    const start = project.startDate ? new Date(project.startDate) : new Date();
    const at = (weeks) => formatDate(new Date(start.getTime() + weeks * 7 * 86400000).toISOString(), { day: "numeric", month: "short" });

    const steps = [];
    project.rooms.forEach((room, i) => {
      const chosen = project.designs.some((d) => d.roomId === room.id && d.selected);
      const hasDesigns = project.designs.some((d) => d.roomId === room.id);
      const bought = budget.items.some((it) => it.roomId === room.id);
      steps.push({ done: hasDesigns, text: `Create design concepts for ${room.name}`, when: at(0) });
      steps.push({ done: chosen, text: `Choose a design for ${room.name}`, when: at(1) });
      steps.push({ done: bought, text: `Make the shopping list for ${room.name}`, when: at(1) });
      steps.push({ done: false, text: `Order materials and get deliveries for ${room.name}`, when: `${at(2)} to ${at(3)}` });
      steps.push({ done: project.status === "Completed", text: `Work on site: ${room.name}`, when: `${at(3 + i)} to ${at(4 + i)}` });
    });
    if (!steps.length) return { text: `**${project.name}** has no rooms yet. Add rooms first, then I can plan it.` };

    const next = steps.find((s) => !s.done);
    if (has(m, "next")) {
      return { text: next ? `Next for **${project.name}**: **${next.text}** (planned ${next.when}).` : `Everything in **${project.name}** is done.`, suggestions: ["Plan my project"] };
    }
    const doneCount = steps.filter((s) => s.done).length;
    return {
      text: `Plan for **${project.name}**, starting ${formatDate(start.toISOString())}: ${doneCount} of ${steps.length} steps done. Dates are suggestions, one week per room on site.`,
      cards: [{ type: "checklist", items: steps.map((s) => ({ done: s.done, text: s.text, when: s.when })) }],
      suggestions: ["What's next?"],
    };
  },
};

// ---------------------------------------------------------------- 4. Support chat

const HELP = [
  {
    keys: ["problem", "issue", "complaint", "complain", "refund", "return", "wrong item", "damaged", "not delivered", "cancel", "my order", "contact", "support", "talk to", "speak to"],
    text:
      "Sorry about that. NestAI doesn't take orders or payments itself: you buy from the shop or online store directly, so for a **delivery, refund, return or damaged item** contact that seller (their phone number or website is in the **Where to buy** list on the Budget page). " +
      "For a problem with NestAI itself, open **Help & support** at the bottom of the left menu: email support@nestai.app or call +91 80 4000 1234 (Mon–Sat, 9am–7pm). These contact details are placeholders in this preview.",
  },
  { keys: ["upload", "photo", "picture", "image"], text: "To use a room photo: open **AI Design Studio**, pick the project and room, choose **Photo-based design** and upload a JPG or PNG. The website shrinks it before uploading. You can also add a photo to a room on its project page (the camera button)." },
  { keys: ["storage", "full", "not saved", "lost"], text: "NestAI keeps your work in your browser's 5 MB storage box until the database arrives. If you see **\"Browser storage is full\"**, remove some room photos or old projects. Nothing else is lost." },
  { keys: ["ai", "not available", "unavailable", "sample illustration", "not ai"], text: "When no AI service is set up on the server, designs are **sample illustrations** (labelled so). An administrator can add a free Cloudflare key or a paid OpenAI or Gemini key to get real AI designs." },
  { keys: ["room", "add room", "new room"], text: "Open the project in **My Projects** and click **Add room**. Enter the name, type, size and budget." },
  { keys: ["budget", "gst", "labour", "delivery", "total"], text: "The budget adds up materials and furniture, labour (a share of materials), one delivery charge per supplier, and **18% GST**. Open **Budget Estimator** to change labour or extra charges." },
  { keys: ["password", "login", "sign in", "account"], text: "Use **Forgot password** on the login page. If your account was deactivated by an administrator, contact support." },
  { keys: ["delete", "remove"], text: "Open the project and use **Delete** (top right). Deleting a room also removes its designs and budget items." },
  { keys: ["signature", "soft", "statement", "concept", "variant"], text: "Every design request makes 3 concepts: **Signature** follows your brief closely, **Soft** is lighter and calmer, **Statement** is bolder with a feature wall." },
  { keys: ["near", "supplier", "location", "map"], text: "**Materials Near Me** shows suppliers around your project site on a map, with what they have in stock." },
  { keys: ["online", "amazon", "flipkart", "shop"], text: "**Shop Online** compares listings from online stores. Until store accounts are connected, the prices are **sample listings**." },
];

const supportChat = {
  id: "support",
  name: "Help & support",
  audience: "customer",
  intro: "Ask me how to do anything in NestAI, or ask for a summary of your account.",
  suggestions: ["How do I upload a room photo?", "Why are my designs sample illustrations?", "Give me a summary of my account", "How is GST worked out?"],
  keywords: ["how do i", "how to", "upload", "login", "password", "storage", "help", "delete", "account", "error", "not working", "where is", "summary", "problem", "issue", "complaint", "refund", "return", "damaged", "not delivered", "cancel", "my order", "support", "contact"],
  async brain(msg, ctx, act) {
    const m = msg.toLowerCase();
    if (isCreateProject(m)) return { fallback: true, text: "" }; // the Project planner creates projects
    if (has(m, "summary", "my account", "overview", "status")) {
      const d = await act("dashboard");
      const s = d.stats;
      return {
        text: `You have **${s.totalProjects}** projects (${s.activeProjects} active), **${s.designsGenerated}** design concepts, and an estimated total of **${money(s.totalEstimatedBudget)}** across all budgets.`,
        suggestions: ["How do I upload a room photo?"],
      };
    }
    const scored = HELP.map((h) => ({ h, score: h.keys.filter((k) => m.includes(k)).length })).sort((a, b) => b.score - a.score);
    if (scored[0].score > 0) return { text: scored[0].h.text, suggestions: this.suggestions.filter((s) => s.toLowerCase() !== m) };
    return { fallback: true, text: `I'm not sure about “${msg}”. I can help with photos, designs, rooms, budgets, storage, suppliers, online shopping and your account.`, suggestions: this.suggestions };
  },
};

// ---------------------------------------------------------------- 5. Catalogue & price agent (admin)

const priceAgent = {
  id: "prices",
  name: "Price agent",
  audience: "admin",
  intro: "I find supplier prices that are out of date, compare them with online listings, and propose updates for you to approve. For example: *\"Review stale prices\"*.",
  suggestions: ["Review stale prices", "Update these prices", "Which products have no supplier?"],
  async brain(msg, ctx, act) {
    const m = msg.toLowerCase();
    if (has(m, "no supplier", "without supplier", "no price")) {
      const products = await act("adminProducts");
      const none = products.filter((p) => !p.supplierCount);
      return {
        text: none.length ? `**${none.length}** product${none.length === 1 ? " has" : "s have"} no supplier price, so customers can't add them to a budget.` : "Every product has at least one supplier price.",
        cards: none.length ? [{ type: "rows", title: "No supplier", rows: none.slice(0, 10).map((p) => [p.name, p.category]) }] : [],
      };
    }

    if (has(m, "update", "apply", "approve") && ctx.memory.proposals?.length) {
      const changes = ctx.memory.proposals.map((p) => ({ offerId: p.id, unitPrice: p.proposed }));
      const res = await act("updateOfferPrices", { changes });
      ctx.memory.proposals = [];
      return { text: `Updated **${res.updated}** supplier price${res.updated === 1 ? "" : "s"}. They now count as fresh.`, suggestions: ["Review stale prices"] };
    }

    const stale = await act("staleOffers");
    if (!stale.length) return { text: "All supplier prices were updated in the last 7 days. Nothing to review." };
    const sample = stale.slice(0, 5);
    const proposals = [];
    for (const o of sample) {
      const res = await act("shopSearch", { q: o.productName });
      const prices = res.groups.flatMap((g) => g.offers.map((x) => x.price)).filter((p) => p > 0).sort((a, b) => a - b);
      const median = prices.length ? prices[Math.floor(prices.length / 2)] : null;
      // Move halfway towards the online median, but never more than 15% in one step.
      const target = median ? (o.unitPrice + median) / 2 : o.unitPrice;
      const proposed = Math.round(Math.min(o.unitPrice * 1.15, Math.max(o.unitPrice * 0.85, target)));
      proposals.push({ ...o, median, proposed });
    }
    ctx.memory.proposals = proposals.filter((p) => p.proposed !== p.unitPrice);
    return {
      text:
        `**${stale.length}** supplier price${stale.length === 1 ? " is" : "s are"} older than 7 days. Here are proposals for the ${sample.length} oldest, moving halfway towards the online median (at most 15% per update). Online prices are **sample listings**, so check before approving.`,
      cards: [{ type: "rows", title: "Proposed prices", rows: proposals.map((p) => [`${p.productName} · ${p.supplierName}`, `${money(p.unitPrice)} → ${money(p.proposed)}${p.median ? ` (online ${money(p.median)})` : ""}`]) }],
      suggestions: ctx.memory.proposals.length ? ["Update these prices"] : [],
    };
  },
};

// ---------------------------------------------------------------- 6. Ops and health agent (admin)

const RISKS = [
  ["1 · Live-update lines", "Done: 10,000 lines no longer lock anyone out"],
  ["2 · Photo uploads", "MOST URGENT: 500 uploads at once still crash the server until restart"],
  ["3 · Broken requests", "To do: 500 errors and long logs"],
  ["4 · Browser storage", "Half done: warning in; database still needed"],
  ["5 · Disk and job list", "To do: images are never deleted"],
];

const opsAgent = {
  id: "ops",
  name: "Ops & health",
  audience: "admin",
  intro: "I check that the server answers and how fast, how full browser storage is, and which stress-test risks are still open. For example: *\"Is the server healthy?\"*",
  suggestions: ["Is the server healthy?", "How full is storage?", "What are the open risks?"],
  async brain(msg, ctx, act) {
    const m = msg.toLowerCase();
    if (has(m, "risk", "fix", "stress", "weak")) {
      return { text: "Open risks from the stress tests (28 Nov and 4 Dec), in fix order:", cards: [{ type: "rows", title: "Fixes", rows: RISKS }] };
    }
    if (has(m, "storage", "full", "space")) {
      const s = await act("storageUsage");
      return { text: `Browser storage: **${s.usedKb.toLocaleString("en-IN")} KB of 5,120 KB** (${s.percent}%).` + (s.percent > 80 ? " That is nearly full: saving will soon fail." : " Plenty of room.") };
    }
    const h = await act("serverHealth");
    const s = await act("storageUsage");
    const d = await act("adminDashboard");
    const speed = !h.up ? "**DOWN**: no answer" : h.ms > 1000 ? `**SLOW**: answered in ${h.ms} ms` : `**up**, answered in ${h.ms} ms`;
    const ai = !h.up ? "unknown" : h.ai.available ? `${h.ai.provider} (${h.ai.model})` : "not set up: designs are sample illustrations";
    return {
      text: `Server is ${speed}.` + (!h.up ? " Restart the backend (port 8080). If photo uploads caused it, that is risk 2." : ""),
      cards: [
        {
          type: "rows",
          title: "Health",
          rows: [
            ["Server", h.up ? `${h.ms} ms` : "no answer"],
            ["AI service", ai],
            ["Browser storage", `${s.usedKb.toLocaleString("en-IN")} KB of 5,120 KB (${s.percent}%)`],
            ["Customers", `${d.stats.customers.toLocaleString("en-IN")} (${d.stats.activeCustomers.toLocaleString("en-IN")} active)`],
            ["Projects", d.stats.projects.toLocaleString("en-IN")],
            ["Prices to review", String(d.stats.staleOffers)],
          ],
        },
      ],
      suggestions: ["What are the open risks?"],
    };
  },
};

export const AGENTS = [designAssistant, budgetHelper, projectPlanner, supportChat, priceAgent, opsAgent];

/**
 * Requests so clear that they go straight to one assistant, whichever assistant was asked
 * (so a word like "budget" in "create a project ... budget 25 lakh" can't send it elsewhere).
 */
export function directRoute(msg, audience) {
  const m = msg.toLowerCase();
  if (audience === "customer" && isDesignPending(m)) return designAssistant;
  if (audience === "customer" && (isCreateProject(m) || isAddRoom(m) || isEditProject(m))) return projectPlanner;
  // "Add it to my budget" from any assistant -> the Budget assistant copies the chosen designs into the budget.
  // "Add design for all rooms" from anywhere -> the Design assistant.
  if (audience === "customer" && isDesignAll(m) && !isCreateProject(m)) return designAssistant;
  if (audience === "customer" && isAddToBudget(m)) return budgetHelper;
  // "Give me the estimate" from any assistant -> the Budget assistant (a price question about a product stays where it is).
  if (audience === "customer" && isEstimate(m) && !PRODUCT_WORDS.some((w) => new RegExp(`\\b${w}(s|es)?\\b`).test(m.replace(/dining (room|area)/g, "")))) return budgetHelper;
  return null;
}
export const agentsFor = (audience) => AGENTS.filter((a) => a.audience === audience);
export { cap };
