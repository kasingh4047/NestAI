import { Info } from "lucide-react";
import { useGoogleMaps } from "../../utils/googleMaps";
import { GoogleSupplierMap } from "./GoogleSupplierMap";
import { SupplierMap } from "./SupplierMap";
import { MyLocationButton } from "./MyLocationButton";

/**
 * Supplier map: Google Maps when a key is configured and accepted, otherwise OpenStreetMap.
 * Tells the user which one is in use and why.
 */
export function SuppliersMap({ onLocate, locating, ...props }) {
  const google = useGoogleMaps();
  return (
    <div>
      <div className="relative">
        {google.status === "ready" ? (
          <GoogleSupplierMap key="google" maps={google.maps} {...props} />
        ) : google.status === "loading" ? (
          <div className={`skeleton rounded-3xl ${props.className || ""}`} style={{ minHeight: 360 }} aria-label="Loading Google Maps" />
        ) : (
          <SupplierMap key="osm" {...props} />
        )}
        {onLocate && google.status !== "loading" && <MyLocationButton onClick={onLocate} busy={locating} className={google.status === "ready" ? "top-auto bottom-6 right-14" : ""} />}
      </div>
      <p className="mt-2 flex items-start gap-1.5 px-1 text-xs text-muted" data-map-provider={google.status === "ready" ? "google" : "osm"}>
        <Info className="mt-0.5 size-3.5 shrink-0" />
        {google.status === "ready"
          ? "Map by Google Maps."
          : google.status === "failed"
            ? `Showing OpenStreetMap: ${google.error}`
            : google.status === "off"
              ? "Showing OpenStreetMap. Add a Google Maps API key to switch to Google Maps."
              : "Loading Google Maps…"}
      </p>
    </div>
  );
}
