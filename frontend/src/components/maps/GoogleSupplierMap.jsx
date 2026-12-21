import { useEffect, useRef } from "react";
import { GOOGLE_MAP_ID, escapeHtml } from "../../utils/googleMaps";
import { directionsUrl, formatKm } from "../../utils/location";
import { formatCurrency } from "../../utils/format";

/** Numbered pin (HTML content for an AdvancedMarkerElement), matching the list numbering. */
function pinContent(number, active, priceLabel) {
  const el = document.createElement("div");
  el.style.cssText = "position:relative;width:34px;height:44px;filter:drop-shadow(0 3px 4px rgba(27,43,36,.35));cursor:pointer";
  el.innerHTML = `
    <svg viewBox="0 0 34 44" width="34" height="44"><path d="M17 1C8.2 1 1 8 1 16.7 1 28.5 17 43 17 43s16-14.5 16-26.3C33 8 25.8 1 17 1Z" fill="${active ? "#C5A46D" : "#263B32"}" stroke="#fff" stroke-width="2"/></svg>
    <span style="position:absolute;top:7px;left:0;width:34px;text-align:center;font:700 13px/18px 'Plus Jakarta Sans',sans-serif;color:${active ? "#1b2b24" : "#fff"}">${number}</span>
    ${priceLabel ? `<span style="position:absolute;top:-24px;left:50%;transform:translateX(-50%);white-space:nowrap;background:#fff;border-radius:999px;padding:2px 8px;font:700 11px/16px 'Plus Jakarta Sans',sans-serif;color:#263B32;box-shadow:0 1px 4px rgba(0,0,0,.2)">${escapeHtml(priceLabel)}</span>` : ""}`;
  return el;
}

function shopDot(active) {
  const el = document.createElement("div");
  el.style.cssText = `width:${active ? 16 : 11}px;height:${active ? 16 : 11}px;border-radius:50%;background:${active ? "#C5A46D" : "#8a6a33"};border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.35);cursor:pointer`;
  return el;
}

function shopInfoHtml(s) {
  return `<div style="min-width:200px;font-family:'Plus Jakarta Sans',sans-serif">
    <p style="margin:0;font-weight:700;color:#263B32">${escapeHtml(s.name)}</p>
    <p style="margin:2px 0 6px;font-size:12px;color:#737b76">${escapeHtml(s.label)} · ${formatKm(s.distanceKm)} away${s.phone ? `<br/>${escapeHtml(s.phone)}` : ""}</p>
    <a href="${directionsUrl(s)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;font-weight:700;color:#263B32">Get directions in Google Maps ↗</a>
  </div>`;
}

function youAreHere() {
  const el = document.createElement("div");
  el.style.cssText = "width:18px;height:18px;border-radius:50%;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 6px rgba(37,99,235,.2)";
  return el;
}

function infoHtml(s) {
  const item = s.items[0];
  return `<div style="min-width:210px;font-family:'Plus Jakarta Sans',sans-serif">
    <p style="margin:0;font-weight:700;color:#263B32">${s.number}. ${escapeHtml(s.name)}</p>
    <p style="margin:2px 0 6px;font-size:12px;color:#737b76">${formatKm(s.distanceKm)} away · ★ ${s.rating}<br/>${escapeHtml(s.address)}, ${escapeHtml(s.city)}</p>
    ${item ? `<p style="margin:0 0 6px;font-size:12px">${escapeHtml(item.name)}: <b>${formatCurrency(item.unitPrice)}</b>/${escapeHtml(item.unit)}${s.items.length > 1 ? ` · +${s.items.length - 1} more` : ""}</p>` : ""}
    <a href="${directionsUrl(s)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;font-weight:700;color:#263B32">Get directions in Google Maps ↗</a>
  </div>`;
}

/**
 * Google Maps version of the supplier map (same props as the OpenStreetMap SupplierMap).
 * Uses the Maps JavaScript API with advanced markers, a radius circle and info windows.
 */
export function GoogleSupplierMap({ maps, origin, suppliers, otherShops = [], radiusKm, selectedId, onSelect, priceFor, className = "" }) {
  const divRef = useRef(null);
  const ref = useRef({}); // { map, markers: Map<id, marker>, me, circle, info, libs }
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [{ Map, Circle, InfoWindow }, { AdvancedMarkerElement }] = await Promise.all([maps.importLibrary("maps"), maps.importLibrary("marker")]);
      if (cancelled || !divRef.current) return;
      const map = new Map(divRef.current, {
        center: { lat: origin.lat, lng: origin.lng },
        zoom: 12,
        mapId: GOOGLE_MAP_ID,
        gestureHandling: "cooperative",
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
      });
      ref.current = { map, markers: new window.Map(), libs: { Circle, InfoWindow, AdvancedMarkerElement }, info: new InfoWindow() };
      ref.current.ready = true;
      ref.current.render?.();
    })();
    return () => {
      cancelled = true;
    };
  }, [maps]); // eslint-disable-line react-hooks/exhaustive-deps

  // Draw you, the radius and the store pins whenever the results change.
  useEffect(() => {
    const draw = () => {
      const st = ref.current;
      if (!st.ready) return;
      const { map, libs } = st;
      st.markers.forEach((m) => (m.map = null));
      st.markers.clear();
      (st.shopMarkers || []).forEach((m) => (m.map = null));
      st.shopMarkers = [];
      if (st.me) st.me.map = null;
      if (st.circle) st.circle.setMap(null);

      const center = { lat: origin.lat, lng: origin.lng };
      st.me = new libs.AdvancedMarkerElement({ map, position: center, content: youAreHere(), title: origin.label || "You are here", zIndex: 1000 });
      st.circle = radiusKm
        ? new libs.Circle({ map, center, radius: radiusKm * 1000, strokeColor: "#263B32", strokeOpacity: 0.6, strokeWeight: 1.5, fillColor: "#A9B9A5", fillOpacity: 0.12, clickable: false })
        : null;

      suppliers.forEach((s, i) => {
        const data = { ...s, number: i + 1 };
        const marker = new libs.AdvancedMarkerElement({
          map,
          position: { lat: s.lat, lng: s.lng },
          content: pinContent(i + 1, s.id === selectedId, priceFor?.(s)),
          title: `${i + 1}. ${s.name}`,
          gmpClickable: true,
          zIndex: s.id === selectedId ? 500 : 10,
        });
        marker.addEventListener("gmp-click", () => {
          st.infoFor = s.id;
          st.keepView = true;
          st.info.setContent(infoHtml(data));
          st.info.open({ map, anchor: marker, shouldFocus: false });
          onSelectRef.current?.(s.id);
        });
        st.markers.set(s.id, marker);
      });

      // Other (non-partner) shops: small dots below the numbered partner pins.
      otherShops.forEach((s) => {
        const marker = new libs.AdvancedMarkerElement({
          map,
          position: { lat: s.lat, lng: s.lng },
          content: shopDot(s.id === selectedId),
          title: `${s.name} (${s.label})`,
          gmpClickable: true,
          zIndex: s.id === selectedId ? 400 : 1,
        });
        marker.addEventListener("gmp-click", () => {
          st.infoFor = null;
          st.keepView = true;
          onSelectRef.current?.(s.id);
          // open after the redraw caused by the selection
          setTimeout(() => {
            const fresh = st.shopMarkers.find((m) => m.__shopId === s.id);
            if (fresh) {
              st.info.setContent(shopInfoHtml(s));
              st.info.open({ map, anchor: fresh, shouldFocus: false });
            }
          }, 0);
        });
        marker.__shopId = s.id;
        st.shopMarkers.push(marker);
      });

      // Pins are redrawn when the selection changes; keep an open popup attached to its store's new pin.
      const infoMarker = st.infoFor && st.markers.get(st.infoFor);
      if (infoMarker) {
        const i = suppliers.findIndex((s) => s.id === st.infoFor);
        st.info.setContent(infoHtml({ ...suppliers[i], number: i + 1 }));
        st.info.open({ map, anchor: infoMarker, shouldFocus: false });
      } else if (!otherShops.some((s) => s.id === selectedId)) {
        st.info.close();
        st.infoFor = null;
      }
      if (st.keepView) {
        st.keepView = false;
        return; // a pin was just clicked — don't jump the view
      }

      if (st.circle) map.fitBounds(st.circle.getBounds(), 24);
      else if (suppliers.length) {
        const bounds = new window.google.maps.LatLngBounds(center);
        suppliers.slice(0, 12).forEach((s) => bounds.extend({ lat: s.lat, lng: s.lng }));
        map.fitBounds(bounds, 48);
      } else map.setCenter(center);
    };
    ref.current.render = draw;
    draw();
  }, [origin.lat, origin.lng, origin.label, radiusKm, suppliers, otherShops, selectedId, priceFor]);

  // Pan to the store or shop chosen in the list.
  useEffect(() => {
    const st = ref.current;
    const s = suppliers.find((x) => x.id === selectedId) || otherShops.find((x) => x.id === selectedId);
    if (!st.ready || !s) return;
    st.map.panTo({ lat: s.lat, lng: s.lng });
    if (st.map.getZoom() < 14) st.map.setZoom(14);
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={divRef} className={`overflow-hidden rounded-3xl border border-line/80 shadow-soft ${className}`} style={{ minHeight: 360 }} role="region" aria-label="Google map of nearby suppliers" />;
}
