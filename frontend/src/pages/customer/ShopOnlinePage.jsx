import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ExternalLink, Info, Search, ShoppingCart } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { EmptyState, ErrorState, PageHeader, Skeleton } from "../../components/ui/Feedback";
import { Select } from "../../components/ui/FormControls";
import { ProductImage } from "../../components/illustrations/ProductImage";
import { OnlineOffersTable } from "../../components/ecommerce/OnlineOffers";
import { AddOnlineToBudgetModal } from "../../components/ecommerce/AddOnlineToBudgetModal";
import { LiveListings } from "../../components/ecommerce/LiveListings";
import { useAsync } from "../../hooks/useAsync";
import { ecommerceService, liveShopService, productService } from "../../services";
import { KIND_LABEL, PLATFORMS } from "../../utils/ecommercePlatforms";

const POPULAR = ["3-seater sofa", "vitrified floor tile", "interior emulsion", "BWP plywood", "LED downlight", "laminate", "pendant light", "wallpaper"];
const SORTS = [
  { value: "price", label: "Lowest total price" },
  { value: "delivery", label: "Fastest delivery" },
  { value: "rating", label: "Top rated" },
];

export default function ShopOnlinePage() {
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(params.get("q") || "");
  const [q, setQ] = useState(params.get("q") || "");
  const [productId, setProductId] = useState(params.get("product") || "");
  const [categoryId, setCategoryId] = useState(params.get("category") || "");
  const [platforms, setPlatforms] = useState([]); // empty = all
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState("price");
  const [pending, setPending] = useState(null); // { offer, qty, group } for the add-to-budget dialog

  const { data: categories } = useAsync(() => productService.categories(), []);
  const { data: status } = useAsync(() => ecommerceService.platforms(), []);

  // A product link (e.g. from the Marketplace or an AI design's material list) pre-fills the search.
  const { data: linkedProduct } = useAsync(() => (productId ? productService.get(productId) : Promise.resolve(null)), [productId]);
  useEffect(() => {
    if (linkedProduct && !text) setText(linkedProduct.name);
  }, [linkedProduct]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const next = new URLSearchParams();
    if (productId) next.set("product", productId);
    if (q) next.set("q", q);
    if (categoryId) next.set("category", categoryId);
    setParams(next, { replace: true });
  }, [q, productId, categoryId]); // eslint-disable-line react-hooks/exhaustive-deps

  const searching = Boolean(q || productId || categoryId);
  const { data, loading, error, reload } = useAsync(
    () => (searching ? ecommerceService.search({ q, productId, categoryId, platforms, inStockOnly }) : Promise.resolve(null)),
    [q, productId, categoryId, platforms.join(","), inStockOnly],
  );

  const submit = (value = text) => {
    setProductId("");
    setText(value);
    setQ(value.trim());
  };
  const togglePlatform = (id) => setPlatforms((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const liveCount = (status || []).filter((p) => p.status === "live").length;
  const searchText = q || linkedProduct?.name || "";
  // Live listings: only for stores configured on the backend (and selected, if a platform filter is on).
  const livePlatforms = (status || []).filter((p) => p.status === "live" && (!platforms.length || platforms.includes(p.id))).map((p) => p.id);
  const live = useAsync(
    () => (searchText && livePlatforms.length ? liveShopService.search(searchText, livePlatforms) : Promise.resolve(null)),
    [searchText, livePlatforms.join(",")],
  );
  const directLinks = useMemo(() => PLATFORMS.filter((p) => !platforms.length || platforms.includes(p.id)), [platforms]);

  return (
    <>
      <PageHeader
        eyebrow="Compare across India"
        title="Shop Online"
        subtitle="Search a material once and compare prices, delivery and availability on Amazon.in, Flipkart, Pepperfry, IKEA, IndiaMART and more."
      />

      {/* Honest data status */}
      <div className="mb-5 flex gap-3 rounded-2xl border border-gold/30 bg-gold-light/60 p-4 text-sm text-[#6b5126]">
        <Info className="mt-0.5 size-5 shrink-0" />
        <p>
          {liveCount
            ? `${liveCount} platform${liveCount > 1 ? "s" : ""} show live listings from official partner APIs (see “Live listings”); the comparison tables below still use sample prices.`
            : "Prices shown are sample data until NestAI is connected to each platform's official partner API (Amazon Creators API, Flipkart Affiliate API)."}{" "}
          “View on …” links always open the real search on that site. Check the final price, specifications and seller there before buying.
        </p>
      </div>

      {/* Search */}
      <Card className="mb-4 p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="flex flex-col gap-3 md:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Search materials, furniture, lighting… e.g. “vitrified floor tile”"
              className="h-12 w-full rounded-xl border border-line pl-10 pr-3 text-sm focus:border-forest/60 focus:outline-none focus:ring-4 focus:ring-sage/25"
              aria-label="Search online stores"
            />
          </div>
          <Select className="md:w-48" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} placeholder="All categories" options={(categories || []).map((c) => ({ value: c.id, label: c.name }))} aria-label="Category" />
          <Button type="submit" size="lg" icon={Search}>
            Compare prices
          </Button>
        </form>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-muted">Popular:</span>
          {POPULAR.map((p) => (
            <button key={p} type="button" onClick={() => submit(p)} className="rounded-full bg-beige px-3 py-1 font-medium text-charcoal/75 hover:bg-sage-light">
              {p}
            </button>
          ))}
        </div>
      </Card>

      {/* Platforms & filters */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        {PLATFORMS.map((p) => {
          const on = !platforms.length || platforms.includes(p.id);
          const st = status?.find((s) => s.id === p.id)?.status;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => togglePlatform(p.id)}
              aria-pressed={platforms.includes(p.id)}
              title={`${KIND_LABEL[p.kind]} · ${st === "live" ? "live prices" : "sample prices"}${p.liveApi ? ` · live with ${p.liveApi}` : " · no public product API"}`}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${on ? "border-transparent text-white" : "border-line bg-white text-muted"}`}
              style={on ? { background: p.color } : undefined}
            >
              {p.name}
              <span className={`rounded-full px-1.5 text-[9px] uppercase ${on ? "bg-white/25" : "bg-beige"}`}>{st === "live" ? "Live" : "Sample"}</span>
            </button>
          );
        })}
        {platforms.length > 0 && (
          <button type="button" onClick={() => setPlatforms([])} className="text-xs font-semibold text-forest underline underline-offset-2">
            All platforms
          </button>
        )}
        <span className="ml-auto flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-forest" checked={inStockOnly} onChange={(e) => setInStockOnly(e.target.checked)} /> In stock only
          </label>
          <Select className="w-48" value={sort} onChange={(e) => setSort(e.target.value)} options={SORTS} aria-label="Sort offers" />
        </span>
      </div>

      {/* Results */}
      {!searching ? (
        <EmptyState icon={ShoppingCart} title="Search once, compare everywhere" message="Type a material or pick a popular search to compare prices, delivery and stock across Indian online stores." />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <div className="space-y-4">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-72" />
          ))}
        </div>
      ) : (
        <div className={`space-y-6 ${loading ? "opacity-60" : ""}`}>
          <p className="text-sm text-muted">
            {data.groups.length ? (
              <>
                <strong className="text-forest">{data.groups.length}</strong> product{data.groups.length === 1 ? "" : "s"} compared across {directLinks.length} platform{directLinks.length === 1 ? "" : "s"}
                {searchText ? ` for “${searchText}”` : ""}
              </>
            ) : (
              `No catalogue match${searchText ? ` for “${searchText}”` : ""} — search the platforms directly below.`
            )}
          </p>

          {livePlatforms.length > 0 && searchText && <LiveListings data={live.data} loading={live.loading} error={live.error} searchText={searchText} />}

          {data.groups.length > 0 && liveCount > 0 && (
            <h2 className="pt-2 text-sm font-bold uppercase tracking-wider text-muted">Like-for-like comparison of NestAI catalogue items</h2>
          )}
          {data.groups.map((g) => (
            <Card key={g.product.id} className="overflow-hidden">
              <div className="flex flex-wrap items-center gap-4 border-b border-line p-4">
                <span className="size-14 shrink-0 overflow-hidden rounded-xl">
                  <ProductImage category={g.product.category} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gold">{g.product.brand}</p>
                  <h2 className="font-bold text-forest">{g.product.name}</h2>
                  <p className="text-xs text-muted">
                    {g.product.category} · {Object.entries(g.product.specs || {})
                      .slice(0, 2)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(" · ")}
                  </p>
                </div>
                <Badge tone="neutral">{g.offers.length} listings</Badge>
                {g.offers.some((o) => o.sample) && <Badge tone="warning">Sample prices</Badge>}
              </div>
              <div className="p-4">
                <OnlineOffersTable group={g} sort={sort} partnerPriceFrom={g.partnerPriceFrom} onAdd={(offer, qty, group) => setPending({ offer, qty, group })} />
              </div>
            </Card>
          ))}

          {/* Direct search on every platform — always real */}
          {searchText && (
            <Card className="p-5">
              <h2 className="text-base font-bold">Search “{searchText}” directly</h2>
              <p className="mt-0.5 text-sm text-muted">Opens each store's own search in a new tab.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {directLinks.map((p) => (
                  <a
                    key={p.id}
                    href={p.search(searchText)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-sm font-semibold text-forest hover:border-sage hover:bg-sage-lighter"
                  >
                    <span className="size-2.5 rounded-full" style={{ background: p.color }} />
                    {p.name}
                    <ExternalLink className="size-3.5 text-muted" />
                  </a>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      <p className="mt-6 text-xs text-muted">Platform names are trademarks of their owners and are used only to link to their public search pages. NestAI is not affiliated with them.</p>

      <AddOnlineToBudgetModal pending={pending} onClose={() => setPending(null)} />
    </>
  );
}
