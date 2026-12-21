import { useEffect, useId, useRef, useState } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { MyLocationButton } from "./MyLocationButton";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { CheckCircle2, Crosshair, ExternalLink, Loader2, MapPin, MousePointerClick, X } from "lucide-react";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { useToast } from "../../context/ToastContext";
import { googleMapsPlaceUrl, useGoogleMaps } from "../../utils/googleMaps";
import { CITY_PRESETS, defaultLocation, requestBrowserLocation } from "../../utils/location";
import { useAuth } from "../../context/AuthContext";
import { PlaceSuggestInput } from "./PlaceSuggestInput";
import { reverseGeocode } from "../../utils/geocode";

const pin = L.divIcon({
  className: "",
  iconSize: [30, 40],
  iconAnchor: [15, 38],
  html: `<svg viewBox="0 0 34 44" width="30" height="40" style="filter:drop-shadow(0 3px 4px rgba(0,0,0,.3))"><path d="M17 1C8.2 1 1 8 1 16.7 1 28.5 17 43 17 43s16-14.5 16-26.3C33 8 25.8 1 17 1Z" fill="#C5A46D" stroke="#fff" stroke-width="2"/><circle cx="17" cy="16" r="5" fill="#263B32"/></svg>`,
});

const round5 = (n) => Math.round(n * 1e5) / 1e5;

function ClickToPin({ onPick }) {
  useMapEvents({ click: (e) => onPick({ lat: round5(e.latlng.lat), lng: round5(e.latlng.lng) }) });
  return null;
}

/** Moves the map whenever `target` changes (e.g. when the current location arrives). */
function FlyTo({ target }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo([target.lat, target.lng], target.zoom ?? 16, { duration: 0.8 });
  }, [map, target]);
  return null;
}

/**
 * Map dialog for pinning the exact site (used when Google Maps isn't available).
 * Opens on the customer's current location automatically (pin pre-placed, draggable), so someone
 * standing at the site only has to confirm. Falls back to the city in the typed address.
 */
function PickOnMapModal({ open, onClose, initial, onSave, addressText }) {
  const [point, setPoint] = useState(initial);
  const [flyTarget, setFlyTarget] = useState(null);
  const [status, setStatus] = useState({ state: "idle" }); // idle | locating | located | failed
  const attempt = useRef(0);

  const locate = async ({ placePin, fresh = false }) => {
    const mine = ++attempt.current;
    setStatus({ state: "locating" });
    try {
      const loc = await requestBrowserLocation({ fresh });
      if (mine !== attempt.current) return;
      setFlyTarget({ lat: loc.lat, lng: loc.lng, zoom: 17 });
      if (placePin) setPoint({ lat: loc.lat, lng: loc.lng });
      setStatus({ state: "located", accuracyM: loc.accuracyM });
    } catch (err) {
      if (mine !== attempt.current) return;
      setStatus({ state: "failed", message: err.message });
    }
  };

  useEffect(() => {
    if (!open) {
      attempt.current += 1; // ignore results arriving after the dialog closed
      return;
    }
    setPoint(initial);
    setFlyTarget(null);
    setStatus({ state: "idle" });
    if (!initial) locate({ placePin: true }); // auto-fetch the current location for a new pin
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Until the current location arrives, start over the city mentioned in the address, if any.
  const hintCity = CITY_PRESETS.find((c) => (addressText || "").toLowerCase().includes(c.label.toLowerCase()) || (c.id === "bengaluru" && /bangalore/i.test(addressText || "")));
  const center = initial || hintCity || CITY_PRESETS[0];

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Pin the project location"
      subtitle="We've centred the map on where you are. Drag the pin or click the map to move it to the property."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!point} onClick={() => onSave(point)} icon={MapPin}>
            Use this location
          </Button>
        </>
      }
    >
      <div className="relative h-[420px] overflow-hidden rounded-2xl border border-line">
        <MapContainer center={[center.lat, center.lng]} zoom={initial ? 16 : 11} className="h-full w-full">
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
          <ClickToPin onPick={setPoint} />
          <FlyTo target={flyTarget} />
          {point && (
            <Marker
              position={[point.lat, point.lng]}
              icon={pin}
              draggable
              eventHandlers={{
                dragend: (e) => {
                  const ll = e.target.getLatLng();
                  setPoint({ lat: round5(ll.lat), lng: round5(ll.lng) });
                },
              }}
            />
          )}
        </MapContainer>
        <MyLocationButton busy={status.state === "locating"} onClick={() => locate({ placePin: true, fresh: true })} />
      </div>
      <p className="mt-2 text-xs text-muted" aria-live="polite">
        {status.state === "locating" && "Finding your current location…"}
        {status.state === "located" && `Pin placed at your current location${status.accuracyM ? ` (accurate to about ${status.accuracyM} m)` : ""}. Drag it if the property is elsewhere. `}
        {status.state === "failed" && <span className="text-[#8a6a33]">{`Couldn't get your current location: ${status.message} You can still click the map to place the pin. `}</span>}
        {point ? `Selected: ${point.lat}, ${point.lng}` : status.state !== "locating" ? "Click the map to place the pin." : ""}
      </p>
    </Modal>
  );
}

/** Google Places Autocomplete (new PlaceAutocompleteElement), limited to India. */
function GooglePlacesInput({ maps, value, onPlace, onType, onUnavailable, invalid, inputId }) {
  const holder = useRef(null);
  const onUnavailableRef = useRef(onUnavailable);
  onUnavailableRef.current = onUnavailable;
  const elementRef = useRef(null);
  // Show addresses filled in from outside (e.g. from a pin) in Google's input.
  useEffect(() => {
    const el = elementRef.current;
    if (el && (value || "") !== (el.value || "")) el.value = value || "";
  }, [value]);
  const onPlaceRef = useRef(onPlace);
  onPlaceRef.current = onPlace;
  const onTypeRef = useRef(onType);
  onTypeRef.current = onType;
  const [error, setError] = useState("");

  useEffect(() => {
    let element;
    let cancelled = false;
    (async () => {
      const { PlaceAutocompleteElement } = await maps.importLibrary("places");
      if (cancelled || !holder.current) return;
      element = new PlaceAutocompleteElement({ includedRegionCodes: ["in"], placeholder: "Start typing an address, area or landmark" });
      element.id = inputId;
      if (value) element.value = value;
      element.style.width = "100%";
      element.style.colorScheme = "light";
      element.addEventListener("gmp-select", async ({ placePrediction }) => {
        try {
          const place = placePrediction.toPlace();
          await place.fetchFields({ fields: ["displayName", "formattedAddress", "location"] });
          onPlaceRef.current({
            text: place.formattedAddress || place.displayName,
            lat: Math.round(place.location.lat() * 1e5) / 1e5,
            lng: Math.round(place.location.lng() * 1e5) / 1e5,
            source: "google",
          });
          setError("");
        } catch {
          setError("Couldn't get that place's details from Google. Try again.");
        }
      });
      // Typing without choosing a suggestion still records the address text (without coordinates).
      element.addEventListener("input", () => onTypeRef.current?.(element.value || ""));
      element.addEventListener("gmp-error", () => {
        setError("Google Places couldn't search (check the API key and that Places API (New) is enabled).");
        onUnavailableRef.current?.(); // fall back to the plain address field
      });
      holder.current.replaceChildren(element);
      elementRef.current = element;
    })();
    return () => {
      cancelled = true;
      element?.remove();
    };
  }, [maps]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div ref={holder} className={`gmp-location rounded-xl ${invalid ? "ring-2 ring-danger/60" : ""}`} />
      {error && <p className="mt-1.5 text-xs font-medium text-danger">{error}</p>}
    </>
  );
}

/**
 * Project location: address text plus exact coordinates.
 * value: { text, lat, lng } — text is required by the form; coordinates power "Materials Near Me".
 */
export function LocationField({ label = "Project location", value, onChange, error, required }) {
  const loaded = useGoogleMaps();
  const [placesRefused, setPlacesRefused] = useState(false);
  // Google Places refused a search (e.g. invalid key) → behave as if Google weren't available.
  const google = placesRefused ? { status: "failed", error: "Google refused the search request (check the API key, its website restrictions and that Places API (New) is enabled)." } : loaded;
  const toast = useToast();
  const { user } = useAuth();
  const biasPoint = defaultLocation(user?.city); // favour suggestions near the customer
  const id = useId();
  const [picking, setPicking] = useState(false);
  const [locating, setLocating] = useState(false);
  const hasPoint = Number.isFinite(value?.lat) && Number.isFinite(value?.lng);

  // Latest value for async callbacks; the last address we filled in automatically (safe to replace).
  const valueRef = useRef(value);
  valueRef.current = value;
  const autoText = useRef(null);
  const lookupId = useRef(0);
  const [lookup, setLookup] = useState({ state: "idle" }); // idle | loading | filled | suggest | failed

  /** Saves the pinned point, then looks up its address and fills the field. */
  const pinAt = async (point, source) => {
    onChange({ ...valueRef.current, lat: point.lat, lng: point.lng, source });
    const mine = ++lookupId.current;
    setLookup({ state: "loading" });
    try {
      const { address, provider } = await reverseGeocode(point, google.status === "ready" ? google.maps : null);
      if (mine !== lookupId.current) return;
      const current = valueRef.current?.text?.trim() || "";
      if (!current || current === autoText.current) {
        // Empty, or still our own earlier suggestion → fill it in.
        autoText.current = address;
        onChange({ text: address, lat: point.lat, lng: point.lng, source });
        setLookup({ state: "filled", provider });
      } else if (current !== address) {
        // The customer typed their own address → don't overwrite, offer instead.
        setLookup({ state: "suggest", address, provider });
      } else setLookup({ state: "filled", provider });
    } catch {
      if (mine !== lookupId.current) return;
      setLookup({ state: "failed" });
    }
  };

  const useCurrent = async () => {
    setLocating(true);
    try {
      const loc = await requestBrowserLocation({ fresh: true });
      await pinAt({ lat: loc.lat, lng: loc.lng }, "gps");
      toast.success("Project pinned to your current location.");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLocating(false);
    }
  };

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-charcoal">
        {label}
        {required && <span className="ml-0.5 text-gold">*</span>}
      </label>

      {google.status === "ready" ? (
        <GooglePlacesInput
          maps={google.maps}
          value={value?.text}
          invalid={Boolean(error)}
          inputId={id}
          onPlace={(place) => {
            lookupId.current += 1; // a chosen suggestion wins over any pending lookup
            autoText.current = null;
            setLookup({ state: "idle" });
            onChange(place);
          }}
          onType={(text) => onChange({ text })}
          onUnavailable={() => setPlacesRefused(true)}
        />
      ) : (
        <PlaceSuggestInput
          id={id}
          value={value?.text || ""}
          near={hasPoint ? { lat: value.lat, lng: value.lng } : biasPoint}
          onTextChange={(text) => onChange({ ...valueRef.current, text })}
          onPick={(s) => {
            lookupId.current += 1; // a chosen suggestion wins over any pending address lookup
            autoText.current = s.text;
            setLookup({ state: "picked" });
            onChange({ text: s.text, lat: s.lat, lng: s.lng, source: "search" });
          }}
          placeholder={google.status === "loading" ? "Loading Google Places…" : "Start typing an area, street or city"}
          autoFocus={placesRefused} // the Google field was just replaced while the user was typing
          invalid={Boolean(error)}
        />
      )}
      {error && <p className="mt-1.5 text-xs font-medium text-danger">{error}</p>}

      <div className="mt-2 space-y-1.5 text-xs">
        {/* Row 1: status of the pin and its address */}
        {lookup.state === "loading" ? (
          <p className="inline-flex items-center gap-1.5 font-medium text-muted" aria-live="polite">
            <Loader2 className="size-3.5 animate-spin" /> Location pinned — finding the address…
          </p>
        ) : hasPoint ? (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="inline-flex items-center gap-1 font-semibold text-success">
              <CheckCircle2 className="size-3.5" /> Location pinned
            </span>
            <a href={googleMapsPlaceUrl(value)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-semibold text-forest underline underline-offset-2">
              View on Google Maps <ExternalLink className="size-3" />
            </a>
            <button
              type="button"
              onClick={() => {
                lookupId.current += 1;
                setLookup({ state: "idle" });
                onChange({ text: value.text });
              }}
              className="inline-flex items-center gap-0.5 text-muted hover:text-danger"
              aria-label="Remove pinned location"
            >
              <X className="size-3.5" /> Remove pin
            </button>
          </p>
        ) : (
          <p className="text-muted">{google.status === "ready" ? "Pick a suggestion, or pin the spot on the map." : "Pin the exact spot to fill in the address and find materials near the site."}</p>
        )}
        {lookup.state === "filled" && hasPoint && <p className="text-muted">Address filled in from the pin ({lookup.provider}). You can edit it.</p>}
        {lookup.state === "picked" && hasPoint && <p className="text-muted">Pinned at the centre of the chosen place. Use “Adjust on map” to pin the exact building.</p>}
        {lookup.state === "failed" && hasPoint && <p className="text-[#8a6a33]">Couldn't look up an address for this pin — please type it in.</p>}
        {lookup.state === "suggest" && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-sage-lighter px-2.5 py-1.5 text-charcoal/80">
            Address at the pin: <strong className="text-forest">{lookup.address}</strong>
            <button
              type="button"
              className="font-semibold text-forest underline underline-offset-2 hover:text-gold"
              onClick={() => {
                autoText.current = lookup.address;
                onChange({ text: lookup.address, lat: value.lat, lng: value.lng });
                setLookup({ state: "filled", provider: lookup.provider });
              }}
            >
              Use this address
            </button>
          </p>
        )}

        {/* Row 2: ways to pin */}
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <button type="button" onClick={useCurrent} disabled={locating} className="inline-flex items-center gap-1 font-semibold text-forest hover:text-gold disabled:opacity-60">
            {locating ? <Loader2 className="size-3.5 animate-spin" /> : <Crosshair className="size-3.5" />} I'm at the site
          </button>
          <button type="button" onClick={() => setPicking(true)} className="inline-flex items-center gap-1 font-semibold text-forest hover:text-gold">
            <MousePointerClick className="size-3.5" /> {hasPoint ? "Adjust on map" : "Pick on map"}
          </button>
        </p>
      </div>
      {google.status === "failed" && <p className="mt-1 text-xs text-muted">Google Places unavailable: {google.error}</p>}

      <PickOnMapModal
        open={picking}
        onClose={() => setPicking(false)}
        initial={hasPoint ? { lat: value.lat, lng: value.lng } : null}
        addressText={value?.text}
        onSave={(point) => {
          setPicking(false);
          pinAt(point, "map");
        }}
      />
    </div>
  );
}
