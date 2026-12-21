import { useEffect, useState } from "react";
import { BadgeCheck, Clock, MapPin, PackageCheck, PackageX, Plus, ShoppingCart, Star, Truck } from "lucide-react";
import { OnlineOffersTable } from "../ecommerce/OnlineOffers";
import { useAsync } from "../../hooks/useAsync";
import { useAuth } from "../../context/AuthContext";
import { defaultLocation, distanceKm, formatKm } from "../../utils/location";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { Badge, SampleTag } from "../ui/Badge";
import { Input, Select } from "../ui/FormControls";
import { Spinner, ErrorState } from "../ui/Feedback";
import { ProductImage } from "../illustrations/ProductImage";
import { useToast } from "../../context/ToastContext";
import { budgetService, ecommerceService, productService, projectService } from "../../services";
import { offerTotal } from "../../utils/budget";
import { formatCurrency, formatDate, timeAgo } from "../../utils/format";

/** Same product on Indian online stores (sample prices until partner APIs are connected). */
function OnlinePricesTab({ productId, onNavigate }) {
  const { data, loading, error } = useAsync(() => ecommerceService.search({ productId }), [productId]);
  if (loading && !data) return <Spinner label="Comparing online stores…" />;
  if (error) return <ErrorState error={error} />;
  const group = data.groups[0];
  return (
    <div>
      {group ? (
        <OnlineOffersTable group={group} partnerPriceFrom={group.partnerPriceFrom} compact />
      ) : (
        <p className="rounded-2xl bg-beige p-4 text-sm text-muted">No online listings found for this product.</p>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted">{data.sample ? "Sample prices for demonstration. " : ""}“View on …” opens the real search on each site.</p>
        <Button to={`/shop-online?product=${productId}`} icon={ShoppingCart} size="sm" onClick={onNavigate}>
          Open in Shop Online
        </Button>
      </div>
    </div>
  );
}

/** Product specifications + supplier offers, with "add to project budget". */
export function ProductDetailsModal({ productId, onClose, initialTab = "details" }) {
  const [product, setProduct] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState(initialTab);
  const [quantity, setQuantity] = useState(1);
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState("");
  const [adding, setAdding] = useState(null);
  const toast = useToast();
  const { user } = useAuth();
  const here = defaultLocation(user?.city); // saved location from "Materials Near Me", else the customer's city

  useEffect(() => {
    if (!productId) return;
    setProduct(null);
    setError(null);
    setTab(initialTab);
    productService
      .get(productId)
      .then((p) => {
        setProduct(p);
        setQuantity(Math.max(...p.offers.map((o) => o.minOrderQty), 1));
      })
      .catch(setError);
    projectService
      .list()
      .then((list) => {
        setProjects(list);
        setProjectId((id) => id || list[0]?.id || "");
      })
      .catch(() => setProjects([]));
  }, [productId, initialTab]);

  const qty = Number(quantity) || 0;
  const offers = (product?.offers || [])
    .map((o) => ({ ...o, total: offerTotal(o, qty), belowMoq: qty < o.minOrderQty, insufficient: o.stock < qty }))
    .sort((a, b) => a.total - b.total);
  const eligible = offers.filter((o) => o.stock > 0 && !o.belowMoq && !o.insufficient);
  const lowestId = eligible[0]?.id;

  const add = async (offer) => {
    if (!projectId) return toast.error("Create a project first.");
    setAdding(offer.id);
    try {
      await budgetService.addItem(projectId, { productId, quantity: qty, offerId: offer.id });
      toast.success(`${qty} ${product.unit} of ${product.name} from ${offer.supplier.name} added to ${projects.find((p) => p.id === projectId)?.name}.`, "Added to budget");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setAdding(null);
    }
  };

  return (
    <Modal open={Boolean(productId)} onClose={onClose} size="xl" title={product?.name || "Product details"} subtitle={product && `${product.brand} · ${product.category}`}>
      {error ? (
        <ErrorState error={error} />
      ) : !product ? (
        <Spinner />
      ) : (
        <>
          <div className="mb-5 flex gap-1 rounded-2xl bg-beige p-1" role="tablist">
            {[
              ["details", "Specifications"],
              ["offers", `Supplier offers (${product.offers.length})`],
              ["online", "Online prices"],
            ].map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`flex-1 rounded-xl py-2 text-sm font-semibold ${tab === id ? "bg-white text-forest shadow-sm" : "text-muted"}`}>
                {label}
              </button>
            ))}
          </div>

          {tab === "online" ? (
            <OnlinePricesTab productId={product.id} onNavigate={onClose} />
          ) : tab === "details" ? (
            <div className="grid gap-6 md:grid-cols-[1fr_1.1fr]">
              <div className="overflow-hidden rounded-2xl">
                <ProductImage category={product.category} className="aspect-[4/3]" label={product.name} />
              </div>
              <div>
                <div className="flex flex-wrap gap-2">
                  <Badge tone="neutral">{product.category}</Badge>
                  {product.inStock ? <Badge tone="success" icon={PackageCheck}>In stock</Badge> : <Badge tone="danger" icon={PackageX}>Out of stock</Badge>}
                  <SampleTag />
                </div>
                <p className="mt-4 text-3xl font-bold text-forest">
                  {formatCurrency(product.priceFrom)} <span className="text-base font-medium text-muted">/ {product.unit}</span>
                </p>
                <p className="text-sm text-muted">
                  From {product.supplierCount} supplier{product.supplierCount === 1 ? "" : "s"} · up to {formatCurrency(product.priceTo)}
                </p>
                <p className="mt-4 text-sm text-charcoal/80">{product.description}</p>
                <dl className="mt-5 divide-y divide-line rounded-2xl border border-line">
                  <div className="flex justify-between px-4 py-2.5 text-sm">
                    <dt className="text-muted">Brand</dt>
                    <dd className="font-semibold">{product.brand}</dd>
                  </div>
                  <div className="flex justify-between px-4 py-2.5 text-sm">
                    <dt className="text-muted">Unit</dt>
                    <dd className="font-semibold">{product.unit}</dd>
                  </div>
                  {Object.entries(product.specs).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4 px-4 py-2.5 text-sm">
                      <dt className="text-muted">{k}</dt>
                      <dd className="text-right font-semibold">{v}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 text-xs text-muted">Prices last updated {timeAgo(product.lastUpdated)} · sample data, not a live supplier quote.</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <Button onClick={() => setTab("offers")}>Compare supplier offers</Button>
                  <Button variant="secondary" icon={MapPin} to={`/nearby?product=${product.id}`} onClick={onClose}>
                    Find near me
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-4 grid gap-3 sm:grid-cols-[180px_1fr] sm:items-end">
                <Input label="Required quantity" type="number" min="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} suffix={product.unit} />
                <Select label="Add to project" value={projectId} onChange={(e) => setProjectId(e.target.value)} options={projects.map((p) => ({ value: p.id, label: p.name }))} placeholder={projects.length ? undefined : "No projects yet"} />
              </div>
              <p className="mb-3 text-xs text-muted">
                Total cost = quantity × unit price + delivery charges. Only offers for this exact product and specification are compared; offers below the supplier's minimum order or without enough stock are not eligible.
              </p>
              <div className="overflow-x-auto rounded-2xl border border-line">
                <table className="w-full min-w-[760px] text-sm">
                  <thead className="bg-beige text-left text-xs uppercase tracking-wider text-muted">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Supplier</th>
                      <th className="px-4 py-3 font-semibold">Unit price</th>
                      <th className="px-4 py-3 font-semibold">Delivery</th>
                      <th className="px-4 py-3 font-semibold">Total cost</th>
                      <th className="px-4 py-3 font-semibold">Stock</th>
                      <th className="px-4 py-3 font-semibold">Updated</th>
                      <th className="px-4 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {offers.map((o) => {
                      const ok = !o.belowMoq && !o.insufficient && o.stock > 0;
                      return (
                        <tr key={o.id} className={o.id === lowestId ? "bg-success-light/60" : ok ? "" : "text-muted"}>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-forest">{o.supplier.name}</p>
                            <p className="flex items-center gap-2 text-xs text-muted">
                              {o.supplier.city}, {o.supplier.state}
                              {Number.isFinite(o.supplier.lat) && (
                                <span className="inline-flex items-center gap-0.5 font-semibold text-forest" title={`From ${here.label}`}>
                                  <MapPin className="size-3" /> {formatKm(distanceKm(here, o.supplier))}
                                </span>
                              )}
                              <span className="inline-flex items-center gap-0.5">
                                <Star className="size-3 fill-gold text-gold" /> {o.supplier.rating}
                              </span>
                            </p>
                            {o.id === lowestId && <Badge tone="success" icon={BadgeCheck} className="mt-1">Lowest total cost</Badge>}
                          </td>
                          <td className="px-4 py-3">
                            {formatCurrency(o.unitPrice, true)}
                            <p className="text-xs text-muted">MOQ {o.minOrderQty}</p>
                          </td>
                          <td className="px-4 py-3">
                            {formatCurrency(o.deliveryCharge)}
                            <p className="flex items-center gap-1 text-xs text-muted">
                              <Truck className="size-3" /> {o.deliveryDays} days
                            </p>
                          </td>
                          <td className="px-4 py-3 font-bold text-forest">{formatCurrency(o.total, true)}</td>
                          <td className="px-4 py-3">
                            {o.stock === 0 ? <Badge tone="danger">Out of stock</Badge> : o.insufficient ? <Badge tone="warning">Only {o.stock}</Badge> : <span>{o.stock}</span>}
                            {o.belowMoq && <p className="text-xs text-warning">Below MOQ</p>}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="size-3" /> {formatDate(o.updatedAt, { day: "numeric", month: "short" })}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button size="sm" variant={o.id === lowestId ? "primary" : "secondary"} icon={Plus} disabled={!ok || !projectId || qty <= 0} loading={adding === o.id} onClick={() => add(o)}>
                              Add
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-muted">All prices are sample values for demonstration and will be replaced by live supplier prices.</p>
            </>
          )}
        </>
      )}
    </Modal>
  );
}
