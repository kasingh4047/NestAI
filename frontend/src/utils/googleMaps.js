/**
 * Google Maps JavaScript API loader.
 *
 * The browser key comes from VITE_GOOGLE_MAPS_API_KEY. Google Maps browser keys are designed to be used
 * in web pages; protect it in Google Cloud Console with an HTTP-referrer restriction (your site's origin)
 * and an API restriction (Maps JavaScript API + Places API (New)). Never put AI or database secrets here.
 *
 * Without a key, or if Google rejects it, callers fall back to OpenStreetMap.
 */
import { useEffect, useState } from "react";

const KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";
export const GOOGLE_MAP_ID = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID"; // advanced markers need a map ID
export const GOOGLE_MAPS_CONFIGURED = Boolean(KEY);

let loadPromise = null;
let authFailed = false;
const failureListeners = new Set();

function notifyFailure() {
  authFailed = true;
  failureListeners.forEach((fn) => fn());
}

/** Loads the API once (script tag with loading=async + callback). Resolves with google.maps. */
export function loadGoogleMaps() {
  if (!KEY) return Promise.reject(new Error("Google Maps is not configured (VITE_GOOGLE_MAPS_API_KEY is not set)."));
  if (authFailed) return Promise.reject(new Error("Google Maps rejected the API key."));
  if (window.google?.maps?.importLibrary) return Promise.resolve(window.google.maps);
  if (!loadPromise) {
    loadPromise = new Promise((resolve, reject) => {
      // Called by Google when the key is invalid, not authorised for this site, or billing is off.
      window.gm_authFailure = notifyFailure;
      window.__nestaiGoogleMapsReady = () => resolve(window.google.maps);
      const params = new URLSearchParams({ key: KEY, v: "weekly", loading: "async", libraries: "places,marker", region: "IN", language: "en", callback: "__nestaiGoogleMapsReady" });
      const script = document.createElement("script");
      script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
      script.async = true;
      script.onerror = () => {
        loadPromise = null;
        reject(new Error("Couldn't reach Google Maps. Check your internet connection."));
      };
      document.head.appendChild(script);
    });
  }
  return loadPromise;
}

/**
 * React hook: { status: "off" | "loading" | "ready" | "failed", maps, error }.
 * "off" = no key configured; "failed" = couldn't load or key rejected (use the OpenStreetMap fallback).
 */
export function useGoogleMaps() {
  const [state, setState] = useState(() =>
    !KEY ? { status: "off" } : authFailed ? { status: "failed", error: "Google Maps rejected the API key." } : { status: "loading" },
  );
  useEffect(() => {
    if (!KEY || authFailed) return undefined;
    let alive = true;
    const onFail = () =>
      alive && setState({ status: "failed", error: "Google Maps rejected the API key (check the key, its website restrictions and billing)." });
    failureListeners.add(onFail);
    loadGoogleMaps()
      .then((maps) => alive && !authFailed && setState({ status: "ready", maps }))
      .catch((err) => alive && setState({ status: "failed", error: err.message }));
    return () => {
      alive = false;
      failureListeners.delete(onFail);
    };
  }, []);
  return state;
}

/** Opens a location in Google Maps (no key needed). */
export const googleMapsPlaceUrl = ({ lat, lng }) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

/** Escapes text placed into InfoWindow HTML. */
export const escapeHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
