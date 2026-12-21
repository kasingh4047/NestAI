import { AlertTriangle, ExternalLink, Radio } from "lucide-react";
import { Badge } from "../ui/Badge";
import { Card } from "../ui/Card";
import { Skeleton } from "../ui/Feedback";
import { formatCurrency } from "../../utils/format";
import { platformById } from "../../utils/ecommercePlatforms";
import { AVAILABILITY } from "./OnlineOffers";

const LIVE_AVAILABILITY = {
  ...AVAILABILITY,
  preorder: { label: "Pre-order / later", tone: "neutral" },
  unknown: { label: "Check on site", tone: "neutral" },
};

const time = (iso) => new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

/**
 * Real listings returned by stores' official partner APIs. They are search results for the typed words,
 * not matched to a NestAI catalogue product, so they're shown separately and never mixed into the
 * like-for-like comparison tables.
 */
export function LiveListings({ data, loading, error, searchText }) {
  if (loading && !data) {
    return (
      <Card className="p-5">
        <p className="mb-3 flex items-center gap-2 font-bold text-forest">
          <Radio className="size-4 text-success" /> Fetching live prices…
        </p>
        <Skeleton className="h-28" />
      </Card>
    );
  }
  if (error) {
    return (
      <Card className="flex gap-3 p-4 text-sm text-danger">
        <AlertTriangle className="size-5 shrink-0" /> Live prices couldn't be loaded: {error.message}
      </Card>
    );
  }
  if (!data) return null;
  const results = data.results.filter((r) => r.status !== "not_configured");
  if (!results.length) return null;
  const listings = results.flatMap((r) => r.listings.map((l) => ({ ...l, fetchedAt: r.fetchedAt })));

  return (
    <Card className={`overflow-hidden ${loading ? "opacity-60" : ""}`} aria-label="Live listings">
      <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 font-bold text-forest">
            <Radio className="size-4 text-success" /> Live listings for “{searchText}”
          </h2>
          <p className="text-xs text-muted">
            Straight from each store's official partner API. These are the store's own search results — check the specifications match what you need.
          </p>
        </div>
        <Badge tone="success">Live prices</Badge>
      </div>

      {results
        .filter((r) => r.status === "error")
        .map((r) => (
          <p key={r.platformId} className="flex items-center gap-2 border-b border-line bg-warning-light/50 px-4 py-2 text-xs text-[#6b5126]">
            <AlertTriangle className="size-3.5 shrink-0" /> {r.platformName}: {r.message}
          </p>
        ))}

      {listings.length === 0 ? (
        <p className="p-4 text-sm text-muted">No live listings found.</p>
      ) : (
        <ul className="divide-y divide-line">
          {listings.map((l) => {
            const platform = platformById(l.platformId);
            const avail = LIVE_AVAILABILITY[l.availability] || LIVE_AVAILABILITY.unknown;
            return (
              <li key={l.id} className="grid gap-3 p-4 sm:grid-cols-[64px_1fr_auto] sm:items-center">
                <span className="size-16 overflow-hidden rounded-xl bg-beige">
                  {l.imageUrl && <img src={l.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-contain" />}
                </span>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-white" style={{ background: platform?.color || "#555" }}>
                      {platform?.name || l.platformId}
                    </span>
                    {l.brand && <span className="text-gold">{l.brand}</span>}
                  </p>
                  <p className="mt-1 line-clamp-2 font-semibold text-forest">{l.title}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {l.seller && `Sold by ${l.seller} · `}
                    {l.availabilityText || avail.label}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end sm:text-right">
                  <div>
                    {l.price != null ? (
                      <p className="text-lg font-bold text-forest">
                        {formatCurrency(l.price, true)}
                        {l.mrp && <span className="ml-2 text-xs font-medium text-muted line-through">{formatCurrency(l.mrp, true)}</span>}
                        {l.discountPct > 0 && <span className="ml-1 text-xs font-semibold text-success">{l.discountPct}% off</span>}
                      </p>
                    ) : (
                      <p className="max-w-56 text-xs text-muted">{l.priceNote || "See price on the store."}</p>
                    )}
                    <p className="text-[11px] text-muted">
                      <Badge tone={avail.tone} className="mr-1 !px-2 !py-0.5 !text-[10px]">
                        {avail.label}
                      </Badge>
                      {l.fetchedAt && `Price as of ${time(l.fetchedAt)}`}
                    </p>
                  </div>
                  {l.url && (
                    <a
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer sponsored"
                      className="inline-flex items-center gap-1 rounded-xl border border-line bg-white px-3 py-1.5 text-sm font-semibold text-forest hover:border-sage hover:bg-sage-lighter"
                    >
                      View on {platform?.name || l.platformId} <ExternalLink className="size-3.5" />
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="border-t border-line px-4 py-2 text-[11px] text-muted">
        Prices and availability can change and may differ from what you see at checkout (delivery address, seller, offers). NestAI may earn a commission from these links.
      </p>
    </Card>
  );
}
