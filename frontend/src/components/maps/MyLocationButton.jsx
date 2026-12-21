import { Crosshair, Loader2 } from "lucide-react";

/** Floating "My location" button drawn over any map (Google Maps or OpenStreetMap). */
export function MyLocationButton({ onClick, busy, className = "" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className={`absolute right-3 top-3 z-[1000] inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-forest shadow-lift ring-1 ring-line transition hover:bg-sage-lighter disabled:opacity-70 ${className}`}
      aria-label="Centre the map on my current location"
      title="Centre the map on my current location"
    >
      {busy ? <Loader2 className="size-4 animate-spin" /> : <Crosshair className="size-4" />}
      {busy ? "Locating…" : "My location"}
    </button>
  );
}
