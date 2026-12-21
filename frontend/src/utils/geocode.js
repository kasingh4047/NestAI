/**
 * Reverse geocoding: map position → readable address, used to fill the project location field after
 * the customer pins a spot. Uses Google's Geocoder when Google Maps is loaded (needs the Geocoding API
 * enabled on the key); otherwise OpenStreetMap Nominatim, which receives only the pinned coordinates.
 * Nominatim's usage policy allows light, user-triggered use like this (max ~1 request/second);
 * a production deployment should use its own geocoder or a paid provider.
 */
const cache = new Map();

/** Short, human address from Nominatim parts (skips municipal ward/zone noise). */
function formatNominatim(data) {
  const a = data.address || {};
  const noise = /^(ward\b|zone\b)|municipal corporation|mandal$|taluk$/i;
  const pick = (...keys) => keys.map((k) => a[k]).find((v) => v && !noise.test(v));
  const street = [a.house_number, a.road].filter(Boolean).join(" ") || pick("building", "amenity");
  const area = pick("neighbourhood", "quarter", "suburb", "residential", "hamlet");
  const city = pick("city", "town", "village", "municipality", "county", "state_district");
  const state = a.state;
  const pin = a.postcode;
  const parts = [street, area, city].filter(Boolean);
  // avoid "Hyderabad, Hyderabad"
  const unique = parts.filter((p, i) => parts.findIndex((q) => q.toLowerCase() === p.toLowerCase()) === i);
  const tail = [state, pin].filter(Boolean).join(" ");
  const text = [...unique, tail].filter(Boolean).join(", ");
  return text || data.display_name || "";
}

async function viaGoogle(maps, lat, lng) {
  const { Geocoder } = await maps.importLibrary("geocoding");
  const { results } = await new Geocoder().geocode({ location: { lat, lng } });
  const best = results?.find((r) => !r.types.includes("plus_code")) || results?.[0];
  if (!best) throw new Error("No address found");
  return best.formatted_address.replace(/, India$/, "");
}

async function viaNominatim(lat, lng) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=en`;
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Address lookup failed (${res.status})`);
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return formatNominatim(data);
}

/** Returns { address, provider } for a point. Throws if no service can find an address. */
export async function reverseGeocode({ lat, lng }, maps) {
  const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  if (cache.has(key)) return cache.get(key);
  let result;
  if (maps) {
    try {
      result = { address: await viaGoogle(maps, lat, lng), provider: "Google" };
    } catch {
      // Geocoding API not enabled on the key, or no result: fall back to OpenStreetMap.
    }
  }
  if (!result) result = { address: await viaNominatim(lat, lng), provider: "OpenStreetMap" };
  cache.set(key, result);
  return result;
}
