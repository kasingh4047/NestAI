/**
 * Customer location for "Materials Near Me". The chosen location is kept in this browser only
 * (localStorage) and is used to sort and filter suppliers by distance.
 */
const KEY = "nestai.location";

export const CITY_PRESETS = [
  { id: "bengaluru", label: "Bengaluru", lat: 12.9716, lng: 77.5946 },
  { id: "mumbai", label: "Mumbai", lat: 19.076, lng: 72.8777 },
  { id: "pune", label: "Pune", lat: 18.5204, lng: 73.8567 },
  { id: "hyderabad", label: "Hyderabad", lat: 17.385, lng: 78.4867 },
  { id: "chennai", label: "Chennai", lat: 13.0827, lng: 80.2707 },
];

export const RADIUS_OPTIONS = [5, 10, 25, 50, 0]; // 0 = any distance

export function getSavedLocation() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && Number.isFinite(saved.lat) && Number.isFinite(saved.lng)) return saved;
  } catch {
    /* ignore */
  }
  return null;
}

export function saveLocation(location) {
  localStorage.setItem(KEY, JSON.stringify(location));
}

/** Default: saved location, else the customer's city, else Bengaluru. */
export function defaultLocation(userCity) {
  const saved = getSavedLocation();
  if (saved) return saved;
  const city = CITY_PRESETS.find((c) => c.label.toLowerCase() === (userCity || "").toLowerCase()) || CITY_PRESETS[0];
  return { lat: city.lat, lng: city.lng, label: city.label, source: "city" };
}

/** How to fix each reason the browser couldn't give a location. */
export const LOCATION_HELP = {
  denied: "Location is blocked for this site. Click the padlock (or settings) icon at the left of the address bar → Site settings → Location → Allow, then press Try again.",
  unavailable:
    "Your device couldn't work out where it is. On Windows, turn on Settings → Privacy & security → Location (including “Let apps access your location” and “Let desktop apps access your location”), then press Try again.",
  timeout: "Finding your location took too long. Check that location services are on, then press Try again.",
  insecure: "Browsers only share location on secure pages (https:// or localhost). Open NestAI from a secure address.",
  unsupported: "This browser can't share its location. Choose a city or a project site instead.",
};

const locationError = (reason) => Object.assign(new Error(LOCATION_HELP[reason]), { reason });

/** Permission state without prompting: "granted" | "prompt" | "denied" | "unsupported" | "insecure". */
export async function geolocationPermission() {
  if (!window.isSecureContext) return "insecure";
  if (!navigator.geolocation) return "unsupported";
  try {
    const status = await navigator.permissions?.query({ name: "geolocation" });
    return status?.state || "prompt";
  } catch {
    return "prompt"; // Permissions API not available: asking is the only way to know
  }
}

const toLocation = (pos) => ({
  lat: Math.round(pos.coords.latitude * 1e5) / 1e5,
  lng: Math.round(pos.coords.longitude * 1e5) / 1e5,
  accuracyM: Math.round(pos.coords.accuracy),
  label: "My location",
  source: "gps",
  at: Date.now(),
});
const reasonOf = (err) => (err.code === err.PERMISSION_DENIED ? "denied" : err.code === err.TIMEOUT ? "timeout" : "unavailable");

function getPosition(options) {
  return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition((p) => resolve(toLocation(p)), (e) => reject(locationError(reasonOf(e))), options));
}

/**
 * Asks the browser for the current position. Errors carry `reason` (see LOCATION_HELP).
 * 1) a recent cached fix if the browser has one (instant), 2) otherwise a fresh fix — the first fix
 * on a laptop/desktop (Wi-Fi positioning) can take a while, so allow up to 30 s.
 */
export async function requestBrowserLocation({ timeout = 30000, fresh = false } = {}) {
  if (!window.isSecureContext) throw locationError("insecure");
  if (!navigator.geolocation) throw locationError("unsupported");
  // Automatic checks may use a recent cached fix; a tap on "My location" always asks for a fresh one.
  if (!fresh) {
    try {
      return await getPosition({ enableHighAccuracy: false, timeout: 4000, maximumAge: 10 * 60 * 1000 });
    } catch (err) {
      if (err.reason === "denied") throw err;
    }
  }
  return getPosition({ enableHighAccuracy: false, timeout, maximumAge: 0 });
}

/**
 * Keeps listening for a position in the background (after a slow first attempt timed out).
 * Calls onFound once with the first position, or onGiveUp after `limitMs`. Returns a stop function.
 */
export function keepTryingForLocation(onFound, onGiveUp, limitMs = 2 * 60 * 1000) {
  if (!window.isSecureContext || !navigator.geolocation) return () => {};
  let done = false;
  const finish = () => {
    done = true;
    navigator.geolocation.clearWatch(watchId);
    clearTimeout(timer);
  };
  const watchId = navigator.geolocation.watchPosition(
    (pos) => {
      if (done) return;
      finish();
      onFound(toLocation(pos));
    },
    (err) => {
      if (!done && err.code === err.PERMISSION_DENIED) {
        finish();
        onGiveUp(locationError("denied"));
      }
    },
    { enableHighAccuracy: false, maximumAge: 0 },
  );
  const timer = setTimeout(() => {
    if (done) return;
    finish();
    onGiveUp(locationError("timeout"));
  }, limitMs);
  return finish;
}

/** Great-circle distance in km. */
export function distanceKm(a, b) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const formatKm = (km) => (km == null ? "—" : km < 1 ? `${Math.round(km * 1000)} m` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km`);

/**
 * Turn-by-turn directions in Google Maps (no API key needed). Only the store's position is put in the
 * link; Google Maps uses the device's own location as the starting point.
 */
export const directionsUrl = (to) => `https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lng}&travelmode=driving`;
