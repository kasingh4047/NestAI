import { useEffect, useMemo } from "react";
import { Circle, CircleMarker, MapContainer, Marker, Popup, TileLayer, Tooltip, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { directionsUrl, formatKm } from "../../utils/location";
import { formatCurrency } from "../../utils/format";

/** Numbered pin drawn with HTML/CSS (no image assets), matching the list numbering. */
function pinIcon(number, active, priceLabel) {
  return L.divIcon({
    className: "",
    iconSize: [34, 44],
    iconAnchor: [17, 42],
    popupAnchor: [0, -38],
    html: `
      <div style="position:relative;width:34px;height:44px;filter:drop-shadow(0 3px 4px rgba(27,43,36,.35))">
        <svg viewBox="0 0 34 44" width="34" height="44"><path d="M17 1C8.2 1 1 8 1 16.7 1 28.5 17 43 17 43s16-14.5 16-26.3C33 8 25.8 1 17 1Z" fill="${active ? "#C5A46D" : "#263B32"}" stroke="#fff" stroke-width="2"/></svg>
        <span style="position:absolute;top:7px;left:0;width:34px;text-align:center;font:700 13px/18px 'Plus Jakarta Sans',sans-serif;color:${active ? "#1b2b24" : "#fff"}">${number}</span>
        ${priceLabel ? `<span style="position:absolute;top:-24px;left:50%;transform:translateX(-50%);white-space:nowrap;background:#fff;border-radius:999px;padding:2px 8px;font:700 11px/16px 'Plus Jakarta Sans',sans-serif;color:#263B32;box-shadow:0 1px 4px rgba(0,0,0,.2)">${priceLabel}</span>` : ""}
      </div>`,
  });
}

/** Keeps the map framed on the user and results; flies to the selected store or shop. */
function MapController({ origin, suppliers, otherShops = [], radiusKm, selectedId }) {
  const map = useMap();
  const key = suppliers.map((s) => s.id).join(",");
  useEffect(() => {
    const points = [[origin.lat, origin.lng], ...suppliers.slice(0, 12).map((s) => [s.lat, s.lng])];
    if (radiusKm) {
      const bounds = L.latLng(origin.lat, origin.lng).toBounds(radiusKm * 2000);
      map.fitBounds(bounds, { padding: [24, 24] });
    } else if (points.length > 1) {
      map.fitBounds(points, { padding: [48, 48], maxZoom: 14 });
    } else {
      map.setView([origin.lat, origin.lng], 12);
    }
  }, [map, origin.lat, origin.lng, radiusKm, key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const s = suppliers.find((x) => x.id === selectedId) || otherShops.find((x) => x.id === selectedId);
    if (s) map.flyTo([s.lat, s.lng], Math.max(map.getZoom(), 15), { duration: 0.6 });
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export function SupplierMap({ origin, suppliers, otherShops = [], radiusKm, selectedId, onSelect, priceFor, className = "" }) {
  const markers = useMemo(() => suppliers.map((s, i) => ({ ...s, number: i + 1 })), [suppliers]);
  return (
    <div className={`overflow-hidden rounded-3xl border border-line/80 shadow-soft ${className}`}>
      <MapContainer center={[origin.lat, origin.lng]} zoom={12} scrollWheelZoom className="h-full w-full" style={{ minHeight: 360 }}>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
        <MapController origin={origin} suppliers={markers} otherShops={otherShops} radiusKm={radiusKm} selectedId={selectedId} />
        {/* Other (non-partner) shops: small dots under the numbered partner pins */}
        {otherShops.map((s) => (
          <CircleMarker
            key={s.id}
            center={[s.lat, s.lng]}
            radius={s.id === selectedId ? 8 : 5}
            pathOptions={{ color: "#fff", weight: 1.5, fillColor: s.id === selectedId ? "#C5A46D" : "#8a6a33", fillOpacity: 0.95 }}
            eventHandlers={{ click: () => onSelect?.(s.id) }}
          >
            <Popup>
              <div style={{ minWidth: 190, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                <p style={{ margin: 0, fontWeight: 700, color: "#263B32" }}>{s.name}</p>
                <p style={{ margin: "2px 0 6px", fontSize: 12, color: "#737b76" }}>
                  {s.label} · {formatKm(s.distanceKm)} away
                  {s.phone ? (
                    <>
                      <br />
                      {s.phone}
                    </>
                  ) : null}
                </p>
                <a href={directionsUrl(s)} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, fontWeight: 700, color: "#263B32" }}>
                  Get directions ↗
                </a>
              </div>
            </Popup>
          </CircleMarker>
        ))}
        {radiusKm > 0 && <Circle center={[origin.lat, origin.lng]} radius={radiusKm * 1000} pathOptions={{ color: "#263B32", weight: 1.5, fillColor: "#A9B9A5", fillOpacity: 0.12, dashArray: "6 6" }} />}
        <CircleMarker center={[origin.lat, origin.lng]} radius={9} pathOptions={{ color: "#fff", weight: 3, fillColor: "#2563eb", fillOpacity: 1 }}>
          <Tooltip direction="top" offset={[0, -8]} permanent={false}>
            {origin.label || "You are here"}
          </Tooltip>
        </CircleMarker>
        {markers.map((s) => (
          <Marker
            key={s.id}
            position={[s.lat, s.lng]}
            icon={pinIcon(s.number, s.id === selectedId, priceFor?.(s))}
            eventHandlers={{ click: () => onSelect?.(s.id) }}
            title={s.name}
            alt={`${s.number}. ${s.name}`}
          >
            <Popup>
              <div style={{ minWidth: 200, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                <p style={{ margin: 0, fontWeight: 700, color: "#263B32" }}>
                  {s.number}. {s.name}
                </p>
                <p style={{ margin: "2px 0 6px", fontSize: 12, color: "#737b76" }}>
                  {formatKm(s.distanceKm)} away · ★ {s.rating}
                  <br />
                  {s.address}, {s.city}
                </p>
                {s.items[0] && (
                  <p style={{ margin: "0 0 6px", fontSize: 12 }}>
                    {s.items[0].name}: <b>{formatCurrency(s.items[0].unitPrice)}</b>/{s.items[0].unit}
                    {s.items.length > 1 && ` · +${s.items.length - 1} more`}
                  </p>
                )}
                <a href={directionsUrl(s)} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, fontWeight: 700, color: "#263B32" }}>
                  Get directions ↗
                </a>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
