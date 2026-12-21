/**
 * SAMPLE online listings (MOCK MODE ONLY) for "Shop Online".
 * Every listing is marked sample: true. Prices are generated from the NestAI catalogue price with a
 * per-platform factor and a small deterministic variation. They are NOT real prices from these sites.
 * "View on …" links open the platform's real search for the item.
 */
import { PLATFORMS } from "../utils/ecommercePlatforms";

// Typical price level and delivery terms per platform (sample assumptions).
const PROFILE = {
  amazon: { factor: 1.02, days: [2, 5], freeOver: 499, fee: 79 },
  flipkart: { factor: 0.99, days: [3, 6], freeOver: 500, fee: 70 },
  pepperfry: { factor: 1.12, days: [7, 14], freeOver: 0, fee: 0 },
  woodenstreet: { factor: 1.06, days: [10, 18], freeOver: 0, fee: 0 },
  ikea: { factor: 0.92, days: [4, 9], freeOver: 0, fee: 499 },
  homecentre: { factor: 1.08, days: [5, 10], freeOver: 1999, fee: 199 },
  indiamart: { factor: 0.86, days: [5, 12], freeOver: 0, fee: 0, moq: true },
  moglix: { factor: 0.97, days: [3, 7], freeOver: 999, fee: 99 },
};

/** Small deterministic hash → [0, 1). */
function rand(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

const round = (n) => Math.round(n * 100) / 100;

/** Sample listings for one catalogue product across the platforms that sell its category. */
export function sampleOffersFor(product, categoryName, platformIds) {
  return PLATFORMS.filter((p) => (!platformIds?.length || platformIds.includes(p.id)) && p.categories.includes(categoryName)).map((platform) => {
    const prof = PROFILE[platform.id];
    const r = (k) => rand(`${product.id}|${platform.id}|${k}`);
    const exact = platform.kind !== "brand"; // brand stores sell their own designs → "similar item"
    const price = round(product.basePrice * prof.factor * (0.94 + r("p") * 0.14));
    const mrp = round(price * (1.12 + r("m") * 0.45));
    const roll = r("a");
    const onRequest = platform.id === "indiamart" && roll < 0.3;
    const availability = onRequest ? "on_request" : roll < 0.12 ? "out" : roll < 0.3 ? "low" : "in_stock";
    const days = Math.round(prof.days[0] + r("d") * (prof.days[1] - prof.days[0]));
    const moq = prof.moq ? (product.unit === "sq.ft" ? 500 : product.unit === "litre" ? 20 : product.unit === "sheet" ? 25 : 5) : 1;
    const deliveryCharge = prof.freeOver && price >= prof.freeOver ? 0 : prof.fee;
    const query = exact ? `${product.brand} ${product.name}` : product.name;
    return {
      id: `${platform.id}:${product.id}`,
      platformId: platform.id,
      platformName: platform.name,
      platformKind: platform.kind,
      platformColor: platform.color,
      productId: product.id,
      title: exact ? `${product.brand} ${product.name}` : `${product.name} — ${platform.name} design (similar)`,
      matchType: exact ? "exact" : "similar",
      seller: exact ? (platform.kind === "b2b" ? `${product.brand} authorised dealer` : `${product.brand} Store`) : platform.name,
      unit: product.unit,
      price: onRequest ? null : price,
      priceRange: onRequest ? [round(price * 0.92), round(price * 1.08)] : null,
      mrp: onRequest ? null : mrp,
      discountPct: onRequest ? null : Math.round((1 - price / mrp) * 100),
      availability,
      stockLeft: availability === "low" ? 2 + Math.floor(r("s") * 6) : null,
      deliveryDays: days,
      deliveryCharge,
      moq,
      rating: round(3.6 + r("r") * 1.1),
      reviews: Math.floor(20 + r("v") * 2400),
      url: platform.search(query),
      sample: true,
    };
  });
}

/**
 * Relevance of a product for the query (0 = no match). Every word must appear somewhere; products whose
 * name/brand/category match rank above ones that only mention the words in their specifications
 * (e.g. a wardrobe whose carcass is "BWP plywood" ranks below plywood sheets for "BWP plywood").
 */
export function matchScore(product, categoryName, q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return 1;
  const has = (text, w) => text.includes(w) || text.includes(w.replace(/s$/, ""));
  const title = `${product.name} ${product.brand} ${categoryName}`.toLowerCase();
  const all = `${title} ${Object.values(product.specs || {}).join(" ")}`.toLowerCase();
  if (!words.every((w) => has(all, w))) return 0;
  const inTitle = words.filter((w) => has(title, w)).length;
  return 1 + inTitle * 10 + (has(product.name.toLowerCase(), words[0]) ? 5 : 0);
}

export const matchesQuery = (product, categoryName, q) => matchScore(product, categoryName, q) > 0;
