import { useState } from "react";
import { Clock, ExternalLink, Globe, MapPin, Navigation, Phone, Star, Store, Truck } from "lucide-react";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { Skeleton } from "../ui/Feedback";
import { useAuth } from "../../context/AuthContext";
import { useAsync } from "../../hooks/useAsync";
import { ecommerceService, productService } from "../../services";
import { formatCurrency } from "../../utils/format";
import { defaultLocation, directionsUrl, formatKm } from "../../utils/location";

const AVAILABILITY = {
  in_stock: ["In stock", "success"],
  low: ["Few left", "warning"],
  out: ["Out of stock", "danger"],
  on_request: ["Price on request", "neutral"],
};

/**
 * Where to buy one budget material: shops near the customer (with Google Maps directions and a call
 * button) and the same item on online stores (opens the store's page). Opened by clicking a material.
 */
export function WhereToBuyModal({ item, onClose }) {
  const { user } = useAuth();
  const [tab, setTab] = useState("shops");
  const origin = defaultLocation(user?.city);
  const productId = item?.productId || "";
  const name = item?.productName || "";

  const shops = useAsync(
    () => (item ? productService.nearbySuppliers({ lat: origin.lat, lng: origin.lng, radiusKm: 0, productId, q: productId ? "" : name }) : Promise.resolve([])),
    [item?.id],
  );
  const online = useAsync(
    () => (item ? ecommerceService.search(productId ? { productId } : { q: name }) : Promise.resolve(null)),
    [item?.id],
  );
  const offers = (online.data?.groups || []).flatMap((g) => g.offers).sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  const shopList = (shops.data || []).slice(0, 8);

  return (
    <Modal
      open={Boolean(item)}
      onClose={onClose}
      size="lg"
      title={`Where to buy: ${name}`}
      subtitle={item ? `${item.brand} · ${item.category} · ${item.quantity} ${item.unit} for ${item.roomName}` : ""}
    >
      <div className="mb-4 flex gap-2" role="tablist">
        {[
          ["shops", Store, `Shops near you${shops.data ? ` (${shops.data.length})` : ""}`],
          ["online", Globe, `Online${online.data ? ` (${offers.length})` : ""}`],
        ].map(([id, Icon, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${tab === id ? "border-forest bg-forest text-white" : "border-line text-forest hover:bg-beige"}`}
          >
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>

      {tab === "shops" ? (
        <>
          <p className="mb-3 flex items-center gap-1.5 text-xs text-muted">
            <MapPin className="size-3.5" /> Distances from {origin.label || "your location"}. Directions open in Google Maps from where you are.
          </p>
          {shops.loading ? (
            <div className="space-y-2.5">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-24" />
              ))}
            </div>
          ) : shops.error ? (
            <p className="text-sm text-danger">{shops.error.message}</p>
          ) : !shopList.length ? (
            <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">No shop on NestAI stocks this item yet. Try the Online tab.</p>
          ) : (
            <ul className="space-y-2.5">
              {shopList.map((s) => {
                const stock = s.items.find((i) => i.productId === productId) || s.items[0];
                const isCurrent = item.supplierId === s.id;
                return (
                  <li key={s.id} className={`rounded-2xl border p-3.5 ${isCurrent ? "border-forest bg-sage-lighter" : "border-line"}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-forest">
                          {s.name} {isCurrent && <Badge tone="forest" className="ml-1 align-middle">In your budget</Badge>}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {s.address}, {s.city} · <strong className="text-forest">{formatKm(s.distanceKm)}</strong> away
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-charcoal/75">
                          {s.rating != null && (
                            <span className="inline-flex items-center gap-1">
                              <Star className="size-3.5 text-gold" /> {s.rating}
                            </span>
                          )}
                          {s.hours && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="size-3.5" /> {s.hours}
                            </span>
                          )}
                          {stock && (
                            <span className="inline-flex items-center gap-1">
                              <Truck className="size-3.5" /> delivery in {stock.deliveryDays} day{stock.deliveryDays === 1 ? "" : "s"}
                            </span>
                          )}
                        </p>
                      </div>
                      {stock && (
                        <div className="text-right">
                          <p className="font-bold text-forest">
                            {formatCurrency(stock.unitPrice, true)}
                            <span className="text-xs font-normal text-muted">/{stock.unit}</span>
                          </p>
                          <Badge tone={stock.inStock ? "success" : "danger"}>{stock.inStock ? `${stock.stock} in stock` : "Out of stock"}</Badge>
                        </div>
                      )}
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <Button size="sm" icon={Navigation} onClick={() => window.open(directionsUrl(s), "_blank", "noopener,noreferrer")}>
                        Directions
                      </Button>
                      {s.phone && (
                        <Button size="sm" variant="secondary" icon={Phone} onClick={() => (window.location.href = `tel:${s.phone.replace(/\s+/g, "")}`)}>
                          {s.phone}
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : online.loading ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : online.error ? (
        <p className="text-sm text-danger">{online.error.message}</p>
      ) : !offers.length ? (
        <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">No online store lists this item. Try the Shops tab.</p>
      ) : (
        <>
          {online.data?.sample && <p className="mb-3 text-xs text-muted">Sample prices; the link opens a search for this item on the store's own site.</p>}
          <ul className="space-y-2.5">
            {offers.map((o) => {
              const [avail, tone] = AVAILABILITY[o.availability] || ["", "neutral"];
              return (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-forest">
                      <span className="mr-1.5 inline-block size-2.5 rounded-full align-middle" style={{ background: o.platformColor }} />
                      {o.platformName}
                      {o.matchType === "similar" && <span className="ml-1.5 text-xs font-normal text-muted">(similar item)</span>}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted">{o.title}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-charcoal/75">
                      {avail && <Badge tone={tone}>{avail}</Badge>}
                      <span className="inline-flex items-center gap-1">
                        <Truck className="size-3.5" /> {o.deliveryDays} days · {o.deliveryCharge ? `${formatCurrency(o.deliveryCharge)} delivery` : "free delivery"}
                      </span>
                      {o.moq > 1 && <span>min. order {o.moq} {o.unit}</span>}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-forest">
                      {o.price != null ? formatCurrency(o.price, true) : o.priceRange ? `${formatCurrency(o.priceRange[0])}–${formatCurrency(o.priceRange[1])}` : "—"}
                      <span className="text-xs font-normal text-muted">/{o.unit}</span>
                    </p>
                    <a href={o.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-forest underline underline-offset-2 hover:text-gold">
                      View on {o.platformName} <ExternalLink className="size-3" />
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Modal>
  );
}
