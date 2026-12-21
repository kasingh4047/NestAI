import { useMemo, useState } from "react";
import { BadgeCheck, ExternalLink, PackageCheck, PackagePlus, PackageX, Star, Truck } from "lucide-react";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { formatCurrency } from "../../utils/format";
import { KIND_LABEL } from "../../utils/ecommercePlatforms";

export const AVAILABILITY = {
  in_stock: { label: "In stock", tone: "success", icon: PackageCheck },
  low: { label: "Few left", tone: "warning", icon: PackageCheck },
  out: { label: "Out of stock", tone: "danger", icon: PackageX },
  on_request: { label: "Price on request", tone: "neutral", icon: PackageCheck },
};

/** Total to buy `qty` units from this offer = max(qty, MOQ) × price + delivery. */
export function effectiveTotal(offer, qty) {
  if (offer.price == null) return null;
  const units = Math.max(Number(qty) || 1, offer.moq || 1);
  return Math.round((units * offer.price + (offer.deliveryCharge || 0)) * 100) / 100;
}

export function PlatformBadge({ offer }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-bold text-white" style={{ background: offer.platformColor || "#263B32" }}>
      {offer.platformName}
    </span>
  );
}

/**
 * Comparison of one product's listings across platforms.
 * Exact matches (same product) are ranked together; "similar item" listings are shown separately
 * so different specifications are never presented as the same product.
 */
export function OnlineOffersTable({ group, sort = "price", onAdd, partnerPriceFrom, compact = false }) {
  const [qty, setQty] = useState(1);
  const ranked = useMemo(() => {
    const withTotal = group.offers.map((o) => ({ ...o, total: effectiveTotal(o, qty) }));
    const sorter = {
      price: (a, b) => (a.total ?? Infinity) - (b.total ?? Infinity),
      delivery: (a, b) => a.deliveryDays - b.deliveryDays || (a.total ?? Infinity) - (b.total ?? Infinity),
      rating: (a, b) => b.rating - a.rating,
    }[sort];
    const available = (o) => o.availability !== "out";
    const exact = withTotal.filter((o) => o.matchType === "exact").sort((a, b) => Number(available(b)) - Number(available(a)) || sorter(a, b));
    const similar = withTotal.filter((o) => o.matchType !== "exact").sort((a, b) => Number(available(b)) - Number(available(a)) || sorter(a, b));
    const bestExact = exact.filter((o) => available(o) && o.total != null).sort((a, b) => a.total - b.total)[0];
    return { exact, similar, bestId: bestExact?.id };
  }, [group.offers, qty, sort]);

  const unit = group.product.unit;
  const partnerTotal = partnerPriceFrom != null ? Math.round(Math.max(Number(qty) || 1, 1) * partnerPriceFrom) : null;
  const best = ranked.exact.find((o) => o.id === ranked.bestId);

  const Row = ({ o }) => {
    const av = AVAILABILITY[o.availability];
    const isBest = o.id === ranked.bestId;
    return (
      <tr className={isBest ? "bg-success-light/60" : o.availability === "out" ? "text-muted" : ""}>
        <td className="px-3 py-3 align-top">
          <PlatformBadge offer={o} />
          <p className="mt-1 text-[11px] text-muted">{KIND_LABEL[o.platformKind]}</p>
        </td>
        <td className="px-3 py-3 align-top">
          <p className="font-semibold text-forest">{o.title}</p>
          <p className="text-xs text-muted">
            Sold by {o.seller}
            {o.moq > 1 ? ` · min. order ${o.moq} ${unit}` : ""}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
            {isBest && <Badge tone="success" icon={BadgeCheck}>Best online price</Badge>}
            {o.matchType !== "exact" && <Badge tone="neutral">Similar item — check specs</Badge>}
            <span className="inline-flex items-center gap-0.5 text-charcoal/75">
              <Star className="size-3 fill-gold text-gold" /> {o.rating} ({o.reviews.toLocaleString("en-IN")})
            </span>
          </p>
        </td>
        <td className="whitespace-nowrap px-3 py-3 align-top">
          {o.price != null ? (
            <>
              <p className="font-bold text-forest">
                {formatCurrency(o.price)}
                <span className="text-xs font-normal text-muted">/{unit}</span>
              </p>
              {o.mrp && (
                <p className="text-xs text-muted">
                  <s>{formatCurrency(o.mrp)}</s> <span className="font-semibold text-success">{o.discountPct}% off</span>
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-muted">
              Approx. {formatCurrency(o.priceRange[0])}–{formatCurrency(o.priceRange[1])}
            </p>
          )}
        </td>
        {!compact && (
          <td className="whitespace-nowrap px-3 py-3 align-top text-xs">
            <p className="inline-flex items-center gap-1">
              <Truck className="size-3.5" /> {o.deliveryDays} days
            </p>
            <p className="text-muted">{o.deliveryCharge ? `${formatCurrency(o.deliveryCharge)} delivery` : "Free delivery"}</p>
          </td>
        )}
        <td className="whitespace-nowrap px-3 py-3 align-top">
          <Badge tone={av.tone} icon={av.icon}>
            {o.availability === "low" ? `Only ${o.stockLeft} left` : av.label}
          </Badge>
        </td>
        <td className="whitespace-nowrap px-3 py-3 text-right align-top font-bold text-forest">{o.total != null ? formatCurrency(o.total) : "Get a quote"}</td>
        <td className="px-3 py-3 text-right align-top">
          <div className="flex flex-col items-end gap-1.5">
            <a href={o.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-forest underline underline-offset-2 hover:text-gold">
              View on {o.platformName} <ExternalLink className="size-3" />
            </a>
            {onAdd && o.price != null && o.availability !== "out" && (
              <Button size="sm" variant={isBest ? "primary" : "secondary"} icon={PackagePlus} onClick={() => onAdd(o, qty, group)}>
                Add to budget
              </Button>
            )}
          </div>
        </td>
      </tr>
    );
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <label className="inline-flex items-center gap-2 font-semibold">
          Quantity
          <input
            type="number"
            min="1"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className="h-9 w-24 rounded-lg border border-line px-2 text-right font-normal focus:outline-none focus:ring-4 focus:ring-sage/25"
            aria-label={`Quantity of ${group.product.name}`}
          />
          <span className="font-normal text-muted">{unit}</span>
        </label>
        {best && (
          <span className="text-charcoal/80">
            Best online: <strong className="text-forest">{formatCurrency(best.total)}</strong> on {best.platformName}
          </span>
        )}
        {partnerTotal != null && best && (
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${partnerTotal < best.total ? "bg-success-light text-success" : "bg-beige text-charcoal/75"}`}>
            NestAI partner stores from {formatCurrency(partnerTotal)}
            {partnerTotal < best.total ? " — cheaper" : ""}
          </span>
        )}
      </div>
      <div className="overflow-x-auto rounded-2xl border border-line">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-beige text-left text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="px-3 py-2.5 font-semibold">Platform</th>
              <th className="px-3 py-2.5 font-semibold">Listing</th>
              <th className="px-3 py-2.5 font-semibold">Price</th>
              {!compact && <th className="px-3 py-2.5 font-semibold">Delivery</th>}
              <th className="px-3 py-2.5 font-semibold">Availability</th>
              <th className="px-3 py-2.5 text-right font-semibold">Total ({Math.max(Number(qty) || 1, 1)} {unit})</th>
              <th className="px-3 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {ranked.exact.map((o) => (
              <Row key={o.id} o={o} />
            ))}
            {ranked.similar.length > 0 && (
              <tr>
                <td colSpan={compact ? 6 : 7} className="bg-beige/60 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                  Similar items from brand stores — different specifications, compare before buying
                </td>
              </tr>
            )}
            {ranked.similar.map((o) => (
              <Row key={o.id} o={o} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
