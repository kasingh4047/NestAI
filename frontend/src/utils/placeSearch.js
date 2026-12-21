/**
 * Search-as-you-type for Indian places (areas, localities, streets, cities) using Photon, an
 * OpenStreetMap search service built for autocomplete. (Nominatim's usage policy forbids autocomplete.)
 * Results are biased toward `near` (the customer's saved location or city) and limited to India.
 * Only the typed text and the bias point are sent. Google Places replaces this when a Google key is set.
 */
const PHOTON = "https://photon.komoot.io/api/";
const INDIA_BBOX = "68.1,6.5,97.4,35.7";
const LAYERS = ["district", "locality", "street", "city", "county"];
const cache = new Map();

// Administrative units people don't use in addresses (municipal wards/zones, mandals, taluks).
const isNoise = (v) => !v || /^ward\b|municipal corporation|^zone\b|\bmandal$|\btaluk$|\btehsil$/i.test(v);

const KIND = {
  district: "Area",
  locality: "Area",
  street: "Street",
  city: "City",
  county: "District",
};

function toSuggestion(f) {
  const p = f.properties || {};
  const [lng, lat] = f.geometry?.coordinates || [];
  if (p.countrycode && p.countrycode !== "IN") return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const name = p.name || [p.housenumber, p.street].filter(Boolean).join(" ");
  if (!name) return null;
  const area = [p.district, p.locality].find((v) => !isNoise(v) && v !== name);
  const city = [p.city, p.county].find((v) => !isNoise(v) && v !== name);
  const secondaryParts = [area, city, p.state, p.postcode].filter(Boolean);
  const secondary = secondaryParts.filter((v, i) => secondaryParts.indexOf(v) === i).join(", ");
  return {
    id: `${p.osm_type}${p.osm_id}`,
    name,
    secondary,
    text: [name, secondary].filter(Boolean).join(", "),
    lat: Math.round(lat * 1e5) / 1e5,
    lng: Math.round(lng * 1e5) / 1e5,
    kind: KIND[p.type] || "Place",
  };
}

/** Returns up to `limit` suggestions for the typed text. Throws on network errors (callers show a note). */
export async function searchPlaces(query, { near, signal, limit = 7 } = {}) {
  const q = query.trim();
  if (q.length < 3) return [];
  const key = `${q.toLowerCase()}|${near ? `${near.lat.toFixed(1)},${near.lng.toFixed(1)}` : ""}`;
  if (cache.has(key)) return cache.get(key);
  const params = new URLSearchParams({ q, limit: String(limit + 4), lang: "en", bbox: INDIA_BBOX });
  LAYERS.forEach((l) => params.append("layer", l));
  if (near) {
    params.set("lat", String(near.lat));
    params.set("lon", String(near.lng));
  }
  const res = await fetch(`${PHOTON}?${params}`, { signal });
  if (!res.ok) throw new Error(`Place search failed (${res.status})`);
  const data = await res.json();
  const seen = new Set();
  const list = (data.features || [])
    .map(toSuggestion)
    .filter(Boolean)
    .filter((s) => {
      const dedupe = `${s.name}|${s.secondary}`.toLowerCase();
      if (seen.has(dedupe)) return false;
      seen.add(dedupe);
      return true;
    })
    .slice(0, limit);
  cache.set(key, list);
  return list;
}
