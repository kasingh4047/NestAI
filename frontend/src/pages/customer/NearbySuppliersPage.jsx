import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Clock, Crosshair, Info, Loader2, MapPin, Navigation, PackageCheck, PackageX, Phone, Search, Star, Store, Truck } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { EmptyState, ErrorState, PageHeader, Skeleton } from "../../components/ui/Feedback";
import { Select } from "../../components/ui/FormControls";
import { SuppliersMap } from "../../components/maps/SuppliersMap";
import { OtherShopsSection } from "../../components/maps/OtherShopsSection";
import { PlaceSuggestInput } from "../../components/maps/PlaceSuggestInput";
import { fetchShopsNear } from "../../utils/osmShops";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useAsync } from "../../hooks/useAsync";
import { USE_MOCK, productService, projectService } from "../../services";
import { formatCurrency } from "../../utils/format";
import {
  CITY_PRESETS,
  LOCATION_HELP,
  RADIUS_OPTIONS,
  defaultLocation,
  directionsUrl,
  formatKm,
  geolocationPermission,
  getSavedLocation,
  keepTryingForLocation,
  requestBrowserLocation,
  saveLocation,
} from "../../utils/location";

/** How the current search centre is described in the search box. */
const originLabel = (o) => (o.source === "gps" ? "My current location" : o.source === "city" ? `${o.label} (city centre)` : o.label);

export default function NearbySuppliersPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [origin, setOrigin] = useState(() => defaultLocation(user?.city));
  // True from the start when the location will be auto-detected, so nothing is searched around a placeholder first.
  const [locating, setLocating] = useState(() => {
    if (new URLSearchParams(window.location.search).get("project")) return false;
    const saved = getSavedLocation();
    return Boolean(navigator.geolocation) && window.isSecureContext && (!saved || saved.source === "gps");
  });
  const [radiusKm, setRadiusKm] = useState(() => Number(params.get("radius") ?? 25));
  const [categoryId, setCategoryId] = useState(params.get("category") || "");
  const [productId, setProductId] = useState(params.get("product") || "");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  // Text shown in the single "search around" box: what we're searching around, or what's being typed.
  const [areaText, setAreaText] = useState("");
  // { reason, message } when the last attempt to detect the location failed (shown as a banner).
  const [locationProblem, setLocationProblem] = useState(null);
  const listRefs = useRef({});

  useEffect(() => {
    const t = setTimeout(() => setQ(search), 250);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (origin.source === "project") next.set("project", origin.projectId);
    else if (requestedProject.current) next.set("project", requestedProject.current); // still loading projects
    if (productId) next.set("product", productId);
    else if (categoryId) next.set("category", categoryId);
    next.set("radius", String(radiusKm));
    setParams(next, { replace: true });
  }, [productId, categoryId, radiusKm, origin.projectId, origin.source]); // eslint-disable-line react-hooks/exhaustive-deps

  // Projects with a pinned location can be used as the search centre ("near my site").
  const { data: projects } = useAsync(() => projectService.list(), []);
  const sites = useMemo(() => (projects || []).filter((p) => Number.isFinite(p.locationLat) && Number.isFinite(p.locationLng)), [projects]);
  const siteLocation = (p) => ({ lat: p.locationLat, lng: p.locationLng, label: `${p.name} site`, source: "project", projectId: p.id, address: p.location });
  // Choices shown when the "search around" box is focused (filtered as the customer types).
  const searchPresets = useMemo(
    () => [
      { label: "Your location", items: [{ id: "gps", name: "My current location", secondary: "Detect where I am now", kind: "Location", source: "gps" }] },
      ...(sites.length
        ? [{ label: "My project sites", items: sites.map((p) => ({ id: `project:${p.id}`, name: `${p.name} site`, secondary: p.location, kind: "Project", source: "project", project: p })) }]
        : []),
      { label: "Cities", items: CITY_PRESETS.map((c) => ({ id: `city:${c.id}`, name: c.label, secondary: "City centre", kind: "City", source: "city", city: c })) },
    ],
    [sites], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Read ?project= once on arrival (the URL is rewritten from the filters right after mount).
  const requestedProject = useRef(params.get("project"));
  useEffect(() => {
    const wanted = requestedProject.current;
    const site = wanted && sites.find((p) => p.id === wanted);
    if (site) {
      requestedProject.current = null;
      setOrigin(siteLocation(site));
      setSelectedId(null);
    }
  }, [sites]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data: categories } = useAsync(() => productService.categories(), []);
  const { data: products } = useAsync(() => productService.list({ categoryId, sort: "name" }), [categoryId]);
  const product = products?.find((p) => p.id === productId);

  const { data: suppliers, loading, error, reload } = useAsync(
    () => productService.nearbySuppliers({ lat: origin.lat, lng: origin.lng, radiusKm, categoryId: productId ? "" : categoryId, productId, q }),
    [origin.lat, origin.lng, radiusKm, categoryId, productId, q],
  );

  // Every other real shop nearby (OpenStreetMap) — loads in the background, cached per area.
  // Waits while the location is being detected (but not during a slow background retry).
  const settling = locating && !locationProblem?.stillTrying;
  const osmForce = useRef(false);
  const osm = useAsync(() => {
    if (settling) return new Promise(() => {}); // wait until the search centre is settled
    const force = osmForce.current;
    osmForce.current = false;
    return fetchShopsNear({ lat: origin.lat, lng: origin.lng, radiusKm }, { force });
  }, [origin.lat, origin.lng, radiusKm, settling]);
  const retryOsm = () => {
    osmForce.current = true;
    osm.reload();
  };
  const wantedCategory = product?.category || categories?.find((c) => c.id === categoryId)?.name || null;
  const otherShops = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return (osm.data?.shops || []).filter(
      (s) => (!wantedCategory || s.categories.includes(wantedCategory)) && (!ql || `${s.name} ${s.label} ${s.categories.join(" ")}`.toLowerCase().includes(ql)),
    );
  }, [osm.data, wantedCategory, q]);
  const mapShops = useMemo(() => otherShops.slice(0, 200), [otherShops]); // keep the map responsive

  const changeOrigin = (loc) => {
    setOrigin(loc);
    saveLocation(loc);
    setSelectedId(null);
  };

  // Keep the search box showing what we're searching around.
  useEffect(() => {
    setAreaText(locating ? "" : originLabel(origin));
  }, [origin.lat, origin.lng, origin.label, origin.source, locating]); // eslint-disable-line react-hooks/exhaustive-deps


  const stopWatching = useRef(() => {});
  const attempt = useRef(0); // only the latest detection attempt may update the page
  useEffect(
    () => () => {
      attempt.current += 1;
      stopWatching.current();
    },
    [],
  );

  const detectLocation = async ({ silent = false, fresh = false } = {}) => {
    const mine = ++attempt.current;
    stopWatching.current();
    stopWatching.current = () => {};
    setLocating(true);
    try {
      const loc = await requestBrowserLocation({ fresh });
      if (mine !== attempt.current) return; // superseded by a newer attempt
      changeOrigin(loc);
      setLocationProblem(null);
      if (!silent) toast.success(`Showing suppliers around your current location${loc.accuracyM ? ` (accurate to about ${formatKm(loc.accuracyM / 1000)})` : ""}.`);
      setLocating(false);
    } catch (err) {
      if (mine !== attempt.current) return; // superseded by a newer attempt
      if (err.reason === "timeout" || err.reason === "unavailable") {
        // Slow first fix: keep listening quietly and switch over as soon as a position arrives.
        setLocationProblem({ reason: err.reason, message: err.message, stillTrying: true });
        stopWatching.current = keepTryingForLocation(
          (loc) => {
            changeOrigin(loc);
            setLocationProblem(null);
            setLocating(false);
            toast.success("Found your location — showing the stores around you now.");
          },
          (finalErr) => {
            setLocationProblem({ reason: finalErr.reason, message: finalErr.message });
            setLocating(false);
          },
        );
      } else {
        setLocationProblem({ reason: err.reason || "unavailable", message: err.message });
        setLocating(false);
      }
      if (!silent) toast.error("See the note above the results.", "Still finding your location");
    }
  };
  const useMyLocation = () => detectLocation({ fresh: true }); // a deliberate tap: always a fresh fix

  // Detect the location automatically on arrival — unless a project site was requested, or the
  // customer deliberately picked a city/site last time (respect that choice; they can still tap the button).
  useEffect(() => {
    if (requestedProject.current) return undefined;
    const saved = getSavedLocation();
    if (saved && saved.source !== "gps") return undefined;
    let permissionStatus;
    (async () => {
      const state = await geolocationPermission();
      if (state === "denied" || state === "insecure" || state === "unsupported") {
        setLocationProblem({ reason: state, message: LOCATION_HELP[state] });
        setLocating(false);
      } else {
        detectLocation({ silent: true }); // "granted" → instant; "prompt" → browser asks once
      }
      // If the customer allows location later (e.g. via site settings), pick it up straight away.
      try {
        permissionStatus = await navigator.permissions?.query({ name: "geolocation" });
        if (permissionStatus) permissionStatus.onchange = () => permissionStatus.state === "granted" && detectLocation({ silent: true });
      } catch {
        /* Permissions API not available */
      }
    })();
    return () => {
      if (permissionStatus) permissionStatus.onchange = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const select = (id) => {
    setSelectedId(id);
    listRefs.current[id]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  // With a specific product chosen, show its price on each map pin and find the cheapest nearby.
  const priceFor = useMemo(() => (productId ? (s) => (s.items[0]?.inStock ? formatCurrency(s.items[0].unitPrice) : "Out of stock") : undefined), [productId]);
  const cheapestId = useMemo(() => {
    if (!productId || !suppliers?.length) return null;
    const inStock = suppliers.filter((s) => s.items[0]?.inStock);
    return inStock.sort((a, b) => a.items[0].unitPrice - b.items[0].unitPrice)[0]?.id ?? null;
  }, [suppliers, productId]);
  const nearestId = suppliers?.[0]?.id;

  return (
    <>
      <PageHeader eyebrow="Shop locally" title="Materials Near Me" subtitle="Find stores around you that stock what you need, compare prices and get directions." />

      {/* Location & filters */}
      <div className="mb-5 space-y-3 rounded-3xl border border-line/80 bg-white p-4 shadow-soft">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="mb-1.5 text-sm font-semibold">Your location</p>
            <div className="grid grid-cols-1 items-center gap-2 sm:flex sm:flex-wrap">
              <Button variant={origin.source === "gps" ? "primary" : "secondary"} icon={locating ? Loader2 : Crosshair} onClick={useMyLocation} disabled={locating} className="whitespace-nowrap">
                {locating ? "Finding you…" : "Use my location"}
              </Button>
              <span className="hidden text-sm text-muted sm:inline">or</span>
              {/* One box: project sites, cities and any typed area/street/city. */}
              <PlaceSuggestInput
                icon="search"
                ariaLabel="Search around"
                value={areaText}
                near={origin}
                presets={searchPresets}
                selectOnFocus
                placeholder={locating ? "Detecting your location…" : "Search around a project site, area or city"}
                className="w-full sm:w-96"
                onTextChange={setAreaText}
                onPick={(item) => {
                  setLocationProblem(null); // a deliberate choice — no need to keep nagging about GPS
                  if (item.source === "gps") {
                    setAreaText(originLabel(origin));
                    useMyLocation();
                  } else if (item.source === "project") changeOrigin(siteLocation(item.project));
                  else if (item.source === "city") changeOrigin({ lat: item.city.lat, lng: item.city.lng, label: item.city.label, source: "city" });
                  else changeOrigin({ lat: item.lat, lng: item.lng, label: item.name, source: "place", address: item.text });
                }}
              />
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-sm font-semibold">Distance</p>
            <div className="flex gap-1 rounded-xl bg-beige p-1" role="radiogroup" aria-label="Search radius">
              {RADIUS_OPTIONS.map((r) => (
                <button
                  key={r}
                  role="radio"
                  aria-checked={radiusKm === r}
                  onClick={() => setRadiusKm(r)}
                  className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition lg:flex-none ${radiusKm === r ? "bg-forest text-white" : "text-charcoal/75 hover:bg-white"}`}
                >
                  {r ? `${r} km` : "Any"}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="grid gap-3 border-t border-line pt-3 md:grid-cols-[1fr_1fr_1.2fr]">
          <Select
            label="Category"
            value={categoryId}
            onChange={(e) => (setCategoryId(e.target.value), setProductId(""))}
            placeholder="All categories"
            options={(categories || []).map((c) => ({ value: c.id, label: c.name }))}
          />
          <Select label="Specific product" value={productId} onChange={(e) => setProductId(e.target.value)} placeholder="Any product" options={(products || []).map((p) => ({ value: p.id, label: `${p.name} · ${p.brand}` }))} />
          <label className="text-sm font-semibold">
            Search
            <span className="relative mt-1.5 block">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="e.g. tiles, paint, plywood"
                className="h-11 w-full rounded-xl border border-line pl-10 pr-3 font-normal focus:outline-none focus:ring-4 focus:ring-sage/25"
              />
            </span>
          </label>
        </div>
      </div>

      {locationProblem && origin.source !== "gps" && (
        <div className="mb-5 flex flex-wrap items-start gap-3 rounded-2xl border border-gold/40 bg-gold-light/60 p-4 text-sm text-[#6b5126]" role="alert">
          <MapPin className="mt-0.5 size-5 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-charcoal">
              {locationProblem.stillTrying
                ? `Still finding your location — showing ${origin.source === "project" ? origin.label : `${origin.label} city centre`} for now.`
                : `We couldn't detect your location automatically — showing ${origin.source === "project" ? origin.label : `${origin.label} city centre`} instead.`}
            </p>
            <p className="mt-1">
              {locationProblem.stillTrying
                ? "Your device is taking longer than usual to work out where it is. We'll switch to your location the moment it's found (we'll keep trying for 2 minutes)."
                : locationProblem.message}
            </p>
          </div>
          {!["insecure", "unsupported"].includes(locationProblem.reason) && (
            <Button size="sm" variant="secondary" icon={locating ? Loader2 : Crosshair} disabled={locating} onClick={useMyLocation}>
              Try again
            </Button>
          )}
        </div>
      )}

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          {/* Results */}
          <div className="order-2 min-w-0 lg:order-1">
          <section aria-label="Nearby suppliers">
            <h2 className="flex items-center gap-2 text-base font-bold">
              NestAI partner stores <Badge tone="gold">Prices & stock</Badge>
            </h2>
            <p className="mb-3 mt-0.5 text-sm text-muted">
              {loading && !suppliers ? (
                "Searching…"
              ) : (
                <>
                  <strong className="text-forest">{suppliers?.length ?? 0}</strong> store{suppliers?.length === 1 ? "" : "s"}
                  {radiusKm ? ` within ${radiusKm} km` : ""}
                  {product ? ` stocking ${product.name}` : ""}
                </>
              )}
            </p>
            {loading && !suppliers ? (
              <div className="space-y-3">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-40" />
                ))}
              </div>
            ) : !suppliers.length ? (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-sage/70 bg-white/60 p-4 text-sm text-muted">
                <Store className="size-5 shrink-0 text-forest" />
                <span className="min-w-0 flex-1">
                  No NestAI partner store {radiusKm ? `within ${radiusKm} km ` : ""}matches{product ? ` ${product.name}` : ""}. Other shops in your area are listed below.
                </span>
                {radiusKm > 0 && (
                  <Button size="sm" variant="secondary" onClick={() => setRadiusKm(0)}>
                    Search any distance
                  </Button>
                )}
              </div>
            ) : (
              <ol className={`space-y-3 ${loading ? "opacity-60" : ""}`}>
                {suppliers.map((s, i) => (
                  <li key={s.id} ref={(el) => (listRefs.current[s.id] = el)}>
                    <article
                      onClick={() => setSelectedId(s.id)}
                      className={`cursor-pointer rounded-3xl border bg-white p-4 shadow-soft transition hover:border-sage ${selectedId === s.id ? "border-gold ring-2 ring-gold/30" : "border-line/80"}`}
                    >
                      <div className="flex items-start gap-3">
                        <span className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold ${selectedId === s.id ? "bg-gold text-forest-dark" : "bg-forest text-white"}`}>{i + 1}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-bold text-forest">{s.name}</h3>
                            {s.id === nearestId && <Badge tone="sage">Nearest</Badge>}
                            {s.id === cheapestId && <Badge tone="success">Lowest price nearby</Badge>}
                          </div>
                          <p className="mt-0.5 text-xs text-muted">
                            {s.address}, {s.city} {s.pinCode}
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-charcoal/75">
                            <span className="inline-flex items-center gap-1 font-semibold text-forest">
                              <MapPin className="size-3.5" /> {formatKm(s.distanceKm)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Star className="size-3.5 fill-gold text-gold" /> {s.rating}
                            </span>
                            {s.hours && (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="size-3.5" /> {s.hours}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {s.items.length > 0 && (productId || categoryId || q) ? (
                        <ul className="mt-3 space-y-1.5 rounded-2xl bg-beige/60 p-3">
                          {s.items.slice(0, 3).map((it) => (
                            <li key={it.offerId} className="flex items-center justify-between gap-3 text-sm">
                              <span className="min-w-0 truncate">
                                {it.inStock ? <PackageCheck className="mr-1 inline size-3.5 text-success" /> : <PackageX className="mr-1 inline size-3.5 text-danger" />}
                                {it.name}
                              </span>
                              <span className="shrink-0 font-semibold text-forest">
                                {it.inStock ? (
                                  <>
                                    {formatCurrency(it.unitPrice)}
                                    <span className="text-xs font-normal text-muted">/{it.unit}</span>
                                  </>
                                ) : (
                                  <span className="text-xs text-danger">Out of stock</span>
                                )}
                              </span>
                            </li>
                          ))}
                          {s.items.length > 3 && <li className="text-xs text-muted">+{s.items.length - 3} more matching items</li>}
                          <li className="flex items-center gap-1 pt-1 text-xs text-muted">
                            <Truck className="size-3.5" /> Delivers in {s.items[0].deliveryDays} days · {formatCurrency(s.items[0].deliveryCharge)} delivery
                          </li>
                        </ul>
                      ) : (
                        <p className="mt-3 text-xs text-muted">{s.totalProducts} products in the NestAI catalogue</p>
                      )}

                      <div className="mt-3 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
                        <Button size="sm" icon={Navigation} onClick={() => window.open(directionsUrl(s), "_blank", "noopener,noreferrer")}>
                          Directions
                        </Button>
                        <Button size="sm" variant="secondary" icon={Phone} onClick={() => (window.location.href = `tel:+91${s.phone}`)}>
                          Call
                        </Button>
                        <Button size="sm" variant="ghost" icon={MapPin} onClick={() => select(s.id)}>
                          Show on map
                        </Button>
                      </div>
                    </article>
                  </li>
                ))}
              </ol>
            )}
          </section>

            <OtherShopsSection
              state={osm}
              shops={otherShops}
              wantedCategory={wantedCategory}
              productName={product?.name}
              selectedId={selectedId}
              onSelect={select}
              onRetry={() => retryOsm()}
              listRefs={listRefs}
            />
          </div>

          {/* Map */}
          <div className="order-1 lg:order-2">
            <div className="lg:sticky lg:top-24">
              <SuppliersMap onLocate={useMyLocation} locating={locating} origin={origin} otherShops={mapShops} suppliers={suppliers || []} radiusKm={radiusKm} selectedId={selectedId} onSelect={select} priceFor={priceFor} className="h-[360px] lg:h-[calc(100vh-8rem)]" />
              <p className="mt-2 flex items-start gap-1.5 px-1 text-xs text-muted">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                Distances are straight-line. {USE_MOCK ? "Partner stores and prices are sample data. " : ""}Other shops come from OpenStreetMap (community map data, may be incomplete).{USE_MOCK ? "Your location stays in this browser" : "Your location is used only to find nearby stores"} and is never shown to suppliers. Map tiles © OpenStreetMap contributors.
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
