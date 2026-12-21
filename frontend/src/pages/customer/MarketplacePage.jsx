import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Info, PackageCheck, PackageX, Search, SlidersHorizontal, Store, X } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Badge, SampleTag } from "../../components/ui/Badge";
import { EmptyState, ErrorState, PageHeader, Skeleton } from "../../components/ui/Feedback";
import { Select } from "../../components/ui/FormControls";
import { ProductImage } from "../../components/illustrations/ProductImage";
import { ProductDetailsModal } from "../../components/product/ProductDetailsModal";
import { useAsync } from "../../hooks/useAsync";
import { USE_MOCK, productService } from "../../services";
import { formatCurrency } from "../../utils/format";

const SORTS = [
  { value: "popularity", label: "Most popular" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "name", label: "Name A–Z" },
];

const EMPTY_FILTERS = { q: "", categoryId: "", brand: "", minPrice: "", maxPrice: "", sort: "popularity" };

export default function MarketplacePage() {
  const [params] = useSearchParams();
  const [filters, setFilters] = useState({ ...EMPTY_FILTERS, categoryId: params.get("category") || "" });
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [detail, setDetail] = useState(null); // { id, tab }

  useEffect(() => {
    const t = setTimeout(() => setFilters((f) => ({ ...f, q: search })), 250);
    return () => clearTimeout(t);
  }, [search]);

  const { data: categories } = useAsync(() => productService.categories(), []);
  const { data: brands } = useAsync(() => productService.brands(), []);
  const { data: products, loading, error, reload } = useAsync(() => productService.list(filters), [JSON.stringify(filters)]);

  const set = (field) => (e) => setFilters((f) => ({ ...f, [field]: e.target.value }));
  const active = Object.entries(filters).filter(([k, v]) => k !== "sort" && k !== "q" && v !== "").length;

  return (
    <>
      <PageHeader eyebrow="Shop" title="Material Marketplace" subtitle="Browse finishes, furniture and hardware, then compare supplier offers for the exact same product." />

      {USE_MOCK && (
        <div className="mb-5 flex items-center gap-2.5 rounded-2xl bg-warning-light/70 px-4 py-3 text-sm text-[#6b5126]">
          <Info className="size-4 shrink-0" /> Products, brands and prices shown are sample data for demonstration — not live supplier prices.
        </div>
      )}

      {/* Search & filters */}
      <div className="mb-4 rounded-3xl border border-line/80 bg-white p-3 shadow-soft">
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search materials, brands…"
              className="h-11 w-full rounded-xl bg-beige/60 pl-10 pr-3 text-sm placeholder:text-muted/80 focus:bg-white focus:outline-none focus:ring-4 focus:ring-sage/25"
              aria-label="Search materials"
            />
          </div>
          <div className="flex gap-2">
            <Select className="w-full md:w-52" value={filters.sort} onChange={set("sort")} options={SORTS} aria-label="Sort by" />
            <Button variant={showFilters || active ? "soft" : "secondary"} icon={SlidersHorizontal} onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
              Filters{active ? ` (${active})` : ""}
            </Button>
          </div>
        </div>
        {showFilters && (
          <div className="mt-3 grid animate-slide-up gap-3 border-t border-line pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select label="Brand" value={filters.brand} onChange={set("brand")} placeholder="All brands" options={brands || []} />
            <Select label="Category" value={filters.categoryId} onChange={set("categoryId")} placeholder="All categories" options={(categories || []).map((c) => ({ value: c.id, label: c.name }))} />
            <div className="grid grid-cols-2 gap-2 lg:col-span-2">
              <label className="text-sm font-semibold">
                Min price (₹)
                <input type="number" min="0" value={filters.minPrice} onChange={set("minPrice")} className="mt-1.5 h-11 w-full rounded-xl border border-line px-3 font-normal focus:outline-none focus:ring-4 focus:ring-sage/25" placeholder="0" />
              </label>
              <label className="text-sm font-semibold">
                Max price (₹)
                <input type="number" min="0" value={filters.maxPrice} onChange={set("maxPrice")} className="mt-1.5 h-11 w-full rounded-xl border border-line px-3 font-normal focus:outline-none focus:ring-4 focus:ring-sage/25" placeholder="Any" />
              </label>
            </div>
            {active > 0 && (
              <button onClick={() => setFilters((f) => ({ ...EMPTY_FILTERS, q: f.q, sort: f.sort }))} className="inline-flex items-center gap-1 text-sm font-semibold text-danger sm:col-span-2 lg:col-span-4">
                <X className="size-4" /> Clear filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Category chips */}
      <div className="mb-6 flex gap-2 overflow-x-auto pb-1">
        {[{ id: "", name: "All categories" }, ...(categories || [])].map((c) => (
          <button
            key={c.id || "all"}
            onClick={() => setFilters((f) => ({ ...f, categoryId: c.id }))}
            className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${filters.categoryId === c.id ? "bg-forest text-white" : "bg-white text-charcoal/75 ring-1 ring-line hover:bg-sage-lighter"}`}
          >
            {c.name}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !products ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-[340px]" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <EmptyState icon={Store} title="No materials match" message="Try a different search, category or price range." action={<Button variant="secondary" onClick={() => (setSearch(""), setFilters(EMPTY_FILTERS))}>Reset filters</Button>} />
      ) : (
        <>
          <p className="mb-3 text-sm text-muted">{products.length} products</p>
          <div className={`grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 ${loading ? "opacity-60" : ""}`}>
            {products.map((p) => (
              <article key={p.id} className="group flex flex-col overflow-hidden rounded-3xl border border-line/80 bg-white shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift">
                <button onClick={() => setDetail({ id: p.id, tab: "details" })} className="relative block overflow-hidden" aria-label={`View ${p.name}`}>
                  <ProductImage category={p.category} className="aspect-[3/2] transition duration-500 group-hover:scale-105" label={p.name} />
                  <span className="absolute left-3 top-3">
                    <Badge tone="neutral" className="bg-white/90">{p.category}</Badge>
                  </span>
                </button>
                <div className="flex flex-1 flex-col p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gold">{p.brand}</p>
                  <h3 className="mt-0.5 font-bold leading-snug text-forest">{p.name}</h3>
                  <p className="mt-1 line-clamp-1 text-xs text-muted">{Object.values(p.specs).slice(0, 2).join(" · ")}</p>
                  <div className="mt-3 flex items-end justify-between gap-2">
                    <p className="text-lg font-bold text-forest">
                      {formatCurrency(p.priceFrom)}
                      <span className="text-xs font-medium text-muted"> / {p.unit}</span>
                    </p>
                    <SampleTag />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    {p.inStock ? (
                      <span className="inline-flex items-center gap-1 font-medium text-success">
                        <PackageCheck className="size-3.5" /> Available
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-medium text-danger">
                        <PackageX className="size-3.5" /> Out of stock
                      </span>
                    )}
                    <span className="text-muted">
                      {p.supplierCount} supplier{p.supplierCount === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
                    <Button size="sm" variant="secondary" onClick={() => setDetail({ id: p.id, tab: "offers" })}>
                      Compare
                    </Button>
                    <Button size="sm" onClick={() => setDetail({ id: p.id, tab: "details" })}>
                      View details
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      <ProductDetailsModal productId={detail?.id} initialTab={detail?.tab} onClose={() => setDetail(null)} />
    </>
  );
}
