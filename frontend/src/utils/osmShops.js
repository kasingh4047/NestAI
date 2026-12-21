/**
 * Real shops near a point from OpenStreetMap (Overpass API): hardware, paint, tile, flooring, furniture,
 * lighting, décor and building-material shops — including small single-material shops that are not
 * NestAI suppliers. These have no NestAI prices; the page shows what they sell, distance and contact.
 *
 * The public Overpass servers are busy and can take 20–30 s or fail, so we ask several at once, take
 * the first answer, and cache results per area in this browser for 7 days. Only the search centre and
 * radius are sent. (Google Places can replace this once a Google Maps key is configured.)
 */
import { distanceKm } from "./location";

const SERVERS = ["https://overpass-api.de/api/interpreter", "https://lz4.overpass-api.de/api/interpreter", "https://z.overpass-api.de/api/interpreter"];
const CACHE_PREFIX = "nestai.osmShops.v2:"; // v2: no 500-result cap
const CACHE_TTL = 7 * 24 * 3600 * 1000;
const MAX_CACHE_ENTRIES = 20;
export const OSM_MAX_RADIUS_KM = 15;

/** OSM shop types we care about → label and the NestAI categories they usually sell. */
export const SHOP_TYPES = {
  hardware: { label: "Hardware store", categories: ["Hardware", "Plywood", "Laminates", "Paints"] },
  doityourself: { label: "Home improvement store", categories: ["Hardware", "Paints", "Tiles", "Flooring", "Lighting", "Plywood", "Laminates", "Wallpaper"] },
  paint: { label: "Paint shop", categories: ["Paints", "Wallpaper"] },
  tiles: { label: "Tile shop", categories: ["Tiles", "Flooring"] },
  flooring: { label: "Flooring store", categories: ["Flooring", "Tiles"] },
  furniture: { label: "Furniture store", categories: ["Furniture"] },
  kitchen: { label: "Kitchen & modular store", categories: ["Furniture", "Hardware", "Laminates", "Plywood"] },
  lighting: { label: "Lighting store", categories: ["Lighting"] },
  electrical: { label: "Electrical store", categories: ["Lighting", "Hardware"] },
  interior_decoration: { label: "Interior décor store", categories: ["Decorative", "Wallpaper", "Furniture"] },
  carpet: { label: "Carpets & rugs", categories: ["Decorative", "Flooring"] },
  curtain: { label: "Curtains & blinds", categories: ["Decorative"] },
  bathroom_furnishing: { label: "Bathroom fittings", categories: ["Tiles", "Hardware"] },
  houseware: { label: "Homeware store", categories: ["Decorative"] },
  trade: { label: "Building materials", categories: ["Plywood", "Laminates", "Hardware", "Tiles", "Paints"] },
  glaziery: { label: "Glass & mirrors", categories: ["Decorative", "Hardware"] },
};

function readCache(key) {
  try {
    const hit = JSON.parse(localStorage.getItem(CACHE_PREFIX + key));
    if (hit && Date.now() - hit.at < CACHE_TTL) return hit.shops;
  } catch {
    /* ignore */
  }
  return null;
}

function writeCache(key, shops) {
  try {
    const keys = Object.keys(localStorage).filter((k) => k.startsWith(CACHE_PREFIX));
    if (keys.length >= MAX_CACHE_ENTRIES) {
      keys
        .map((k) => [k, JSON.parse(localStorage.getItem(k))?.at ?? 0])
        .sort((a, b) => a[1] - b[1])
        .slice(0, keys.length - MAX_CACHE_ENTRIES + 1)
        .forEach(([k]) => localStorage.removeItem(k));
    }
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ at: Date.now(), shops }));
  } catch {
    /* storage full — skip caching */
  }
}

function normalize(el) {
  const t = el.tags || {};
  const lat = el.lat ?? el.center?.lat;
  const lng = el.lon ?? el.center?.lon;
  const type = SHOP_TYPES[t.shop] ? t.shop : null;
  if (!type || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const meta = SHOP_TYPES[type];
  const label = type === "trade" && t.trade ? `Building materials (${t.trade.replace(/_/g, " ")})` : meta.label;
  const address = [t["addr:housenumber"], t["addr:street"], t["addr:suburb"] || t["addr:neighbourhood"], t["addr:city"]].filter(Boolean).join(", ");
  return {
    id: `osm:${el.type}/${el.id}`,
    name: t.name || t["name:en"] || `Unnamed ${meta.label.toLowerCase()}`,
    named: Boolean(t.name || t["name:en"]),
    type,
    label,
    categories: meta.categories,
    lat: Math.round(lat * 1e5) / 1e5,
    lng: Math.round(lng * 1e5) / 1e5,
    phone: t.phone || t["contact:phone"] || t["contact:mobile"] || null,
    hours: t.opening_hours || null,
    website: t.website || t["contact:website"] || null,
    brand: t.brand || null,
    address,
    osmUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
  };
}

/**
 * Asks one server at a time (Overpass allows only a couple of requests per user at once). If a server
 * fails, the next is tried immediately; if it is merely slow, a second server is also asked after
 * HEDGE_MS. The first valid answer wins and the rest are cancelled.
 */
const HEDGE_MS = 20000;
function queryOverpass(query, budgetMs) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let next = 0;
    let running = 0;
    const controllers = [];
    const fail = () => {
      settled = true;
      clearTimeout(hedge);
      clearTimeout(timer);
      controllers.forEach((c) => c.abort());
      reject(new Error("OpenStreetMap's shop search is busy right now. Please try again in a minute."));
    };
    const launch = () => {
      if (settled || next >= SERVERS.length) return;
      const url = SERVERS[next++];
      const controller = new AbortController();
      controllers.push(controller);
      running += 1;
      fetch(url, { method: "POST", body: new URLSearchParams({ data: query }), signal: controller.signal })
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const json = await res.json();
          if (!Array.isArray(json.elements)) throw new Error("Unexpected response");
          return json.elements;
        })
        .then((elements) => {
          if (settled) return;
          settled = true;
          clearTimeout(hedge);
          clearTimeout(timer);
          controllers.forEach((c) => c !== controller && c.abort());
          resolve(elements);
        })
        .catch(() => {
          running -= 1;
          if (settled) return;
          if (next < SERVERS.length) launch(); // this server failed: try the next one now
          else if (running === 0) fail();
        });
    };
    launch();
    const hedge = setTimeout(launch, HEDGE_MS); // first server is slow: ask a second one too
    const timer = setTimeout(() => !settled && fail(), budgetMs);
  });
}

// Identical searches running at the same time share one request.
const inflight = new Map();

/**
 * Shops within `radiusKm` (capped at 15 km) of a point, sorted by distance.
 * Results are cached per ~1 km grid cell and radius for 7 days.
 */
export async function fetchShopsNear({ lat, lng, radiusKm }, { force = false } = {}) {
  const r = Math.min(radiusKm || OSM_MAX_RADIUS_KM, OSM_MAX_RADIUS_KM);
  const key = `${lat.toFixed(2)},${lng.toFixed(2)},${r}`;
  let shops = force ? null : readCache(key);
  let cached = Boolean(shops);
  if (!shops) {
    if (!inflight.has(key)) {
      const types = Object.keys(SHOP_TYPES).join("|");
      const query = `[out:json][timeout:60];nwr["shop"~"^(${types})$"](around:${Math.round(r * 1000)},${lat},${lng});out center tags 3000;`;
      inflight.set(
        key,
        queryOverpass(query, 75000)
          .then((elements) => {
            const list = elements.map(normalize).filter(Boolean);
            writeCache(key, list);
            return list;
          })
          .finally(() => inflight.delete(key)),
      );
    }
    shops = await inflight.get(key);
    cached = false;
  }
  const origin = { lat, lng };
  return {
    radiusKm: r,
    cached,
    shops: shops
      .map((s) => ({ ...s, distanceKm: Math.round(distanceKm(origin, s) * 10) / 10 }))
      .filter((s) => s.distanceKm <= r)
      .sort((a, b) => a.distanceKm - b.distanceKm),
  };
}
