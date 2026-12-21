const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inrPrecise = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const number = new Intl.NumberFormat("en-IN");

export const formatCurrency = (value, precise = false) =>
  value == null || Number.isNaN(value) ? "—" : (precise ? inrPrecise : inr).format(value);

export const formatNumber = (value) => (value == null ? "—" : number.format(value));

export const formatDate = (iso, opts = { day: "numeric", month: "short", year: "numeric" }) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", opts) : "—";

export function timeAgo(iso) {
  if (!iso) return "";
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  const units = [
    ["year", 31536000],
    ["month", 2592000],
    ["week", 604800],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, size] of units) {
    if (seconds >= size) {
      const n = Math.floor(seconds / size);
      return `${n} ${unit}${n > 1 ? "s" : ""} ago`;
    }
  }
  return "just now";
}

export const initials = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");

export const pad = (n, width = 2) => String(n).padStart(width, "0");

/** Rupees -> paise integer, so money is added without floating-point drift. */
export const toPaise = (rupees) => Math.round(Number(rupees || 0) * 100);
export const fromPaise = (paise) => paise / 100;

export function floorArea(room) {
  const area = Number(room.length || 0) * Number(room.width || 0);
  return Math.round(area * 100) / 100;
}
