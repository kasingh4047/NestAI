/**
 * Builds a priced bill of materials for one design concept.
 *
 * - Products are chosen by rules from the design's room type, style, variant (Signature / Soft /
 *   Statement), material preferences and budget tier. The image itself is a conceptual visualisation,
 *   so the list is "what it takes to build this look", not something read from the picture.
 * - Quantities come from the room's measurements (with wastage) and are rounded up to purchasable units.
 * - Prices come from the catalogue: the lowest-total, in-stock supplier offer for the exact product.
 *   Never AI-estimated. Totals use the same paise-based calculation as the Budget Estimator.
 *
 * This is the reference implementation; the Spring Boot backend will own the same rules (BigDecimal).
 */
import { computeBudget, offerTotal } from "./budget";

const WASTAGE = 0.08;
const DOOR_SQFT = 21; // 3 × 7 ft
const WINDOW_SQFT = 15; // 3 × 5 ft
const FLUTED_PANEL_SQFT = 4.36; // 2700 × 150 mm
const WALLPAPER_ROLL_SQFT = 57;

const P = {
  bwpPly: "pr-1",
  mrPly: "pr-2",
  laminate: "pr-3",
  vitrified: "pr-5",
  wallTile: "pr-6",
  emulsion: "pr-7",
  texture: "pr-8",
  oak: "pr-9",
  spc: "pr-10",
  rattanPendant: "pr-11",
  downlight: "pr-12",
  sofa: "pr-13",
  coffeeTable: "pr-14",
  hinge: "pr-15",
  channel: "pr-16",
  wallpaper: "pr-17",
  fluted: "pr-18",
  marble: "pr-19",
  bed: "pr-20",
  wardrobe: "pr-21",
  kitchen: "pr-22",
  quartz: "pr-23",
  dining: "pr-24",
  desk: "pr-25",
  vanity: "pr-26",
  linen: "pr-27",
  blackout: "pr-28",
  rug: "pr-29",
  tvUnit: "pr-30",
  brassPendant: "pr-31",
  antiSkid: "pr-32",
  primer: "pr-33",
};

const fmt = (n) => (Math.round(n * 10) / 10).toLocaleString("en-IN");

/** Room measurements in feet, whatever unit was entered. */
export function roomGeometry(room) {
  const f = room.unit === "m" ? 3.28084 : 1;
  const L = Number(room.length) * f;
  const W = Number(room.width) * f;
  const H = Number(room.height) ? Number(room.height) * f : 10;
  const windows = room.type === "Living Room" ? 2 : 1; // assumed until windows are captured per room
  const floor = L * W;
  const perimeter = 2 * (L + W);
  const walls = Math.max(0, perimeter * H - DOOR_SQFT - windows * WINDOW_SQFT);
  return { L, W, H, floor, perimeter, walls, windows };
}

/** economy / standard / premium, from the room budget per sq.ft (standard if no budget). */
export function budgetTier(room, floorSqft) {
  const budget = Number(room.budget);
  if (!budget || !floorSqft) return "standard";
  const perSqft = budget / floorSqft;
  return perSqft < 800 ? "economy" : perSqft < 2200 ? "standard" : "premium";
}

export function variantOf(design) {
  if (design.variant) return design.variant;
  const t = (design.title || "").toLowerCase();
  return t.startsWith("soft") ? "soft" : t.startsWith("statement") ? "statement" : "signature";
}

/**
 * @param room       { name, type, length, width, height, unit, budget }
 * @param design     { id, title, style, variant?, preferences? }
 * @param catalogue  { product(id) -> product with { name, brand, unit, category, specs, active, offers: [{ id, unitPrice, stock, minOrderQty, deliveryCharge, deliveryDays, supplier: { id, name, active } }] } }
 * @param options    { labourRate, additionalCharges }
 */
export function buildMaterialPlan(room, design, catalogue, options = {}) {
  const g = roomGeometry(room);
  const variant = variantOf(design);
  const style = design.style || "Modern";
  const prefs = new Set(design.preferences || []);
  let tier = budgetTier(room, g.floor);
  if (variant === "soft" && tier !== "economy") tier = tier === "premium" ? "standard" : "economy";
  if (variant === "statement" && tier !== "premium") tier = tier === "economy" ? "standard" : "premium";

  const lines = [];
  const notes = [];
  const missing = [];

  /** Adds the first available product among ids, with the cheapest eligible supplier offer. */
  const add = (ids, rawQty, basis, { area = null } = {}) => {
    for (const id of [].concat(ids)) {
      const product = catalogue.product(id);
      if (!product || !product.active) continue;
      const offers = (product.offers || []).filter((o) => o.supplier?.active && o.stock > 0);
      if (!offers.length) continue;
      let qty = Math.max(1, Math.ceil(rawQty - 1e-9));
      // Prefer offers that can supply the full quantity; respect minimum order quantities.
      const scored = offers
        .map((o) => {
          const buyQty = Math.max(qty, o.minOrderQty || 1);
          return { o, buyQty, total: offerTotal(o, buyQty), enough: o.stock >= buyQty };
        })
        .sort((a, b) => Number(b.enough) - Number(a.enough) || a.total - b.total);
      const best = scored[0];
      const moqRaised = best.buyQty > qty;
      lines.push({
        productId: product.id,
        name: product.name,
        brand: product.brand,
        category: product.category,
        unit: product.unit,
        spec: Object.entries(product.specs || {})
          .slice(0, 2)
          .map(([k, v]) => `${k}: ${v}`)
          .join(" · "),
        quantity: best.buyQty,
        basis: moqRaised ? `${basis} · raised to supplier minimum (${best.o.minOrderQty})` : basis,
        area,
        offerId: best.o.id,
        supplierId: best.o.supplier.id,
        supplierName: best.o.supplier.name,
        unitPrice: best.o.unitPrice,
        deliveryCharge: best.o.deliveryCharge,
        deliveryDays: best.o.deliveryDays,
        lowStock: !best.enough,
        alternatives: scored.length - 1,
      });
      return true;
    }
    missing.push(basis);
    return false;
  };

  const wet = room.type === "Bathroom" || room.type === "Kitchen";
  const floorQty = g.floor * (1 + WASTAGE);
  const floorBasis = `${fmt(g.floor)} sq.ft floor + ${WASTAGE * 100}% wastage`;

  // ---- Flooring
  if (room.type === "Bathroom") add([P.antiSkid, P.vitrified], floorQty, floorBasis);
  else if (room.type === "Kitchen") add([P.vitrified, P.antiSkid], floorQty, floorBasis);
  else {
    let choice;
    if (prefs.has("Stone & marble") || style === "Luxury") choice = tier === "economy" ? [P.vitrified] : [P.marble, P.vitrified];
    else if (prefs.has("Wood finishes") || ["Scandinavian", "Traditional"].includes(style)) choice = tier === "premium" ? [P.oak, P.spc] : [P.spc, P.oak];
    else if (style === "Industrial") choice = [P.spc, P.vitrified];
    else choice = tier === "premium" ? [P.marble, P.vitrified] : [P.vitrified, P.spc];
    add(choice, floorQty, floorBasis);
  }

  // ---- Walls
  let paintArea = g.walls;
  if (room.type === "Bathroom") {
    const tiled = Math.max(0, g.perimeter * Math.min(7, g.H) - DOOR_SQFT);
    add(P.wallTile, tiled * (1 + WASTAGE), `${fmt(tiled)} sq.ft walls tiled to 7 ft + ${WASTAGE * 100}% wastage`);
    paintArea = Math.max(0, g.perimeter * Math.max(0, g.H - 7));
  }

  const wantsFeature = !wet && (variant === "statement" || prefs.has("Wallpaper") || (variant === "signature" && ["Luxury", "Contemporary"].includes(style)));
  if (wantsFeature) {
    const featureArea = g.W * g.H;
    const basis = `feature wall ${fmt(g.W)} × ${fmt(g.H)} ft (${fmt(featureArea)} sq.ft)`;
    let ok = false;
    if (prefs.has("Wallpaper") || ["Bohemian", "Scandinavian"].includes(style)) ok = add(P.wallpaper, (featureArea * 1.1) / WALLPAPER_ROLL_SQFT, `${basis}, 57 sq.ft rolls + 10% pattern match`);
    else if (["Traditional", "Industrial"].includes(style)) ok = add([P.texture, P.wallpaper], featureArea / 70, `${basis}, lime-wash at ≈70 sq.ft / litre`);
    else ok = add(P.fluted, (featureArea / FLUTED_PANEL_SQFT) * 1.05, `${basis}, 4.36 sq.ft panels + 5% cuts`);
    if (ok) paintArea = Math.max(0, paintArea - featureArea);
  }

  if (paintArea > 0) {
    add(P.primer, paintArea / 100, `${fmt(paintArea)} sq.ft walls, 1 coat at ≈100 sq.ft / litre`);
    add(P.emulsion, paintArea / 130, `${fmt(paintArea)} sq.ft walls, 2 coats at ≈130 sq.ft / litre`);
  }

  // ---- Lighting
  const downlights = Math.max(4, Math.ceil(g.floor / 30));
  add(P.downlight, downlights, `1 per ≈30 sq.ft of ceiling (${fmt(g.floor)} sq.ft)`);
  if (["Living Room", "Dining Room", "Bedroom"].includes(room.type) && variant !== "soft") {
    const pendant = ["Bohemian", "Scandinavian", "Traditional"].includes(style) ? [P.rattanPendant, P.brassPendant] : [P.brassPendant, P.rattanPendant];
    add(pendant, 1, room.type === "Dining Room" ? "over the dining table" : "statement light fitting");
  }

  // ---- Window treatment
  if (!wet) {
    const curtains = room.type === "Bedroom" ? [P.blackout, P.linen] : prefs.has("Natural fabrics") || ["Scandinavian", "Bohemian", "Minimalist"].includes(style) ? [P.linen, P.blackout] : [P.linen, P.blackout];
    add(curtains, g.windows, `${g.windows} window${g.windows > 1 ? "s" : ""} (assumed)`);
  }

  // ---- Room-specific furniture & built-ins
  switch (room.type) {
    case "Living Room":
      add(P.sofa, 1, "main seating");
      add(P.coffeeTable, 1, "centre table");
      add(P.tvUnit, 1, "media wall");
      if (tier !== "economy") add(P.rug, 1, "defines the seating area");
      break;
    case "Bedroom": {
      add(P.bed, 1, "queen bed");
      const run = Math.min(Math.min(g.L, g.W), 10);
      add(P.wardrobe, run, `${fmt(run)} running ft along the shorter wall`);
      if (variant === "statement") add(P.rug, 1, "bedside rug");
      break;
    }
    case "Kitchen": {
      const run = g.W >= 8 ? g.L + g.W - 2 : g.L; // L-shaped when there's room
      add(P.kitchen, run, `${fmt(run)} running ft ${g.W >= 8 ? "L-shaped layout" : "single wall"}`);
      add(P.quartz, run * 2, `${fmt(run)} running ft × 2 ft depth`);
      add(P.wallTile, run * 2 * (1 + WASTAGE * 1.25), `backsplash ${fmt(run)} ft × 2 ft + 10% wastage`);
      add(P.hinge, Math.ceil(run / 1.5), "1 pair per 1.5 ft shutter");
      add(P.channel, Math.ceil(run / 2), "1 drawer stack per 2 ft");
      break;
    }
    case "Bathroom":
      add(P.vanity, 1, "vanity with basin and mirror");
      break;
    case "Dining Room":
      add(P.dining, 1, "seats 6");
      break;
    case "Office":
      add(P.desk, 1, "work desk");
      add(P.mrPly, 2, "2 sheets for wall shelving");
      add(P.laminate, 2, "2 sheets to finish the shelving");
      break;
    default:
      notes.push("Furniture is not included for this room type; add it from the Marketplace.");
  }

  const totals = computeBudget(lines, options);
  lines.forEach((l, i) => (l.amount = totals.lineTotals[i]));
  const roomBudget = Number(room.budget) || null;

  return {
    designId: design.id,
    variant,
    style,
    tier,
    room: { name: room.name, type: room.type, floorSqft: Math.round(g.floor), wallSqft: Math.round(g.walls), heightFt: Math.round(g.H * 10) / 10 },
    lines,
    totals,
    roomBudget,
    withinBudget: roomBudget ? totals.total <= roomBudget : null,
    missing,
    notes: [
      `Quantities are estimated from the room's measurements (${fmt(g.L)} × ${fmt(g.W)} ft, ${fmt(g.H)} ft high) and include wastage; confirm on site before ordering.`,
      "Prices are the lowest in-stock offer per product from the catalogue (sample prices), including one delivery charge per supplier.",
      ...notes,
    ],
  };
}
