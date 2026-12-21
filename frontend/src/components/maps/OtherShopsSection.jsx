import { useEffect, useState } from "react";
import { Clock, ExternalLink, Info, Loader2, MapPin, Navigation, Phone, RefreshCw, Store } from "lucide-react";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { Skeleton } from "../ui/Feedback";
import { directionsUrl, formatKm } from "../../utils/location";

const PAGE = 20;

/**
 * Real shops near the search centre from OpenStreetMap — including small shops that sell a single
 * material (a paint shop, a tile shop). Not NestAI partners, so no prices: call to check stock.
 * state: useAsync result for fetchShopsNear(); shops: already filtered by category/search.
 */
export function OtherShopsSection({ state, shops, wantedCategory, productName, selectedId, onSelect, onRetry, listRefs }) {
  const [shown, setShown] = useState(PAGE);
  useEffect(() => setShown(PAGE), [state.data, wantedCategory]);
  const radius = state.data?.radiusKm;
  const total = state.data?.shops.length ?? 0;

  return (
    <section aria-label="Other shops nearby" className="mt-8">
      <h2 className="flex flex-wrap items-center gap-2 text-base font-bold">
        Other shops nearby <Badge tone="neutral">OpenStreetMap</Badge>
      </h2>
      <p className="mb-3 mt-0.5 text-sm text-muted">
        Local shops that aren't on NestAI yet — including small shops that sell just one kind of material. Call to check stock and price.
      </p>

      {state.loading && !state.data ? (
        <div className="space-y-3" aria-live="polite">
          <p className="inline-flex items-center gap-2 text-sm text-muted">
            <Loader2 className="size-4 animate-spin text-forest" /> Searching OpenStreetMap for shops nearby… the first search in an area can take up to a minute (the public map servers are busy). After that, results for this area load instantly.
          </p>
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : state.error ? (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-warning/30 bg-warning-light/60 p-4 text-sm text-[#6b5126]" role="alert">
          <Info className="size-5 shrink-0" />
          <span className="min-w-0 flex-1">{state.error.message}</span>
          <Button size="sm" variant="secondary" icon={RefreshCw} onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          <p className="mb-3 text-sm text-muted">
            <strong className="text-forest">{shops.length}</strong> shop{shops.length === 1 ? "" : "s"} within {radius} km
            {wantedCategory ? ` that usually sell ${productName ? `${wantedCategory.toLowerCase()} like ${productName}` : wantedCategory.toLowerCase()}` : ""}
            {wantedCategory && total !== shops.length ? ` (of ${total} home & building shops)` : ""}
            {state.data?.cached ? " · saved results" : ""}
          </p>
          {shops.length === 0 ? (
            <div className="flex items-center gap-3 rounded-2xl border border-dashed border-sage/70 bg-white/60 p-4 text-sm text-muted">
              <Store className="size-5 shrink-0 text-forest" /> No matching shops are mapped in this area yet. Try another category or a wider search.
            </div>
          ) : (
            <ul className={`space-y-2.5 ${state.loading ? "opacity-60" : ""}`}>
              {shops.slice(0, shown).map((s) => (
                <li key={s.id} ref={(el) => (listRefs.current[s.id] = el)}>
                  <article
                    onClick={() => onSelect(s.id)}
                    className={`cursor-pointer rounded-2xl border bg-white p-3.5 transition hover:border-sage ${selectedId === s.id ? "border-gold ring-2 ring-gold/30" : "border-line/80"}`}
                  >
                    <div className="flex items-start gap-3">
                      <span className={`mt-1 size-3 shrink-0 rounded-full ring-2 ring-white ${selectedId === s.id ? "bg-gold" : "bg-[#8a6a33]"}`} aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <h3 className={`font-semibold ${s.named ? "text-forest" : "italic text-charcoal/70"}`}>{s.name}</h3>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-forest">
                            <MapPin className="size-3.5" /> {formatKm(s.distanceKm)}
                          </span>
                        </div>
                        <p className="text-xs text-muted">
                          {s.label}
                          {s.brand && s.brand !== s.name ? ` · ${s.brand}` : ""}
                          {s.address ? ` · ${s.address}` : ""}
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {s.categories.map((c) => (
                            <span key={c} className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${c === wantedCategory ? "bg-forest text-white" : "bg-beige text-charcoal/75"}`}>
                              {c}
                            </span>
                          ))}
                        </div>
                        {s.hours && (
                          <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-charcoal/75">
                            <Clock className="size-3.5" /> {s.hours}
                          </p>
                        )}
                        <div className="mt-2.5 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
                          <Button size="sm" variant="secondary" icon={Navigation} onClick={() => window.open(directionsUrl(s), "_blank", "noopener,noreferrer")}>
                            Directions
                          </Button>
                          {s.phone && (
                            <Button size="sm" variant="secondary" icon={Phone} onClick={() => (window.location.href = `tel:${s.phone.split(/[;,]/)[0].replace(/\s+/g, "")}`)}>
                              Call
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" icon={MapPin} onClick={() => onSelect(s.id)}>
                            Show on map
                          </Button>
                          {s.website && (
                            <a href={s.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-2 text-xs font-semibold text-forest underline underline-offset-2">
                              Website <ExternalLink className="size-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          )}
          {shops.length > shown && (
            <Button variant="secondary" size="sm" className="mt-3 w-full" onClick={() => setShown((n) => n + PAGE)}>
              Show {Math.min(PAGE, shops.length - shown)} more of {shops.length - shown} remaining
            </Button>
          )}
          <p className="mt-3 text-xs text-muted">
            Shop data © OpenStreetMap contributors. Missing a shop?{" "}
            <a href="https://www.openstreetmap.org/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              Anyone can add it to OpenStreetMap
            </a>
            .
          </p>
        </>
      )}
    </section>
  );
}
