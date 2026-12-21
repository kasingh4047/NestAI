import { useEffect, useState } from "react";
import { Boxes, FileText, FolderKanban, Plus, RotateCcw, Search, Truck, Users, AlarmClock } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card, CardHeader, StatCard } from "../../components/ui/Card";
import { Badge, StatusBadge } from "../../components/ui/Badge";
import { ConfirmDialog, Modal } from "../../components/ui/Modal";
import { ErrorState, PageHeader, Skeleton } from "../../components/ui/Feedback";
import { Input, Select, Textarea } from "../../components/ui/FormControls";
import { ProductImage } from "../../components/illustrations/ProductImage";
import { PersonAvatar } from "../../components/ui/PersonAvatar";
import { useToast } from "../../context/ToastContext";
import { useAsync } from "../../hooks/useAsync";
import { USE_MOCK, adminService } from "../../services";
import { formatCurrency, formatDate, timeAgo } from "../../utils/format";
import { rules, validate } from "../../utils/validation";

const UNITS = ["sheet", "sq.ft", "litre", "piece", "pair", "roll", "panel", "set", "kg"];
const EMPTY_PRODUCT = { name: "", brand: "", categoryId: "", unit: "piece", specs: "", description: "", supplierId: "", price: "", stock: "", deliveryCharge: "" };

function AddProductModal({ open, onClose, onCreated }) {
  const [values, setValues] = useState(EMPTY_PRODUCT);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const { data: categories } = useAsync(() => (open ? adminService.categories() : Promise.resolve([])), [open]);
  const { data: suppliers } = useAsync(() => (open ? adminService.suppliers() : Promise.resolve([])), [open]);
  const toast = useToast();

  useEffect(() => {
    if (open) {
      setValues(EMPTY_PRODUCT);
      setErrors({});
    }
  }, [open]);

  const set = (f) => (e) => {
    setValues((v) => ({ ...v, [f]: e.target.value }));
    if (errors[f]) setErrors((er) => ({ ...er, [f]: undefined }));
  };

  const submit = async () => {
    const found = validate(values, {
      name: [rules.required("Product name")],
      brand: [rules.required("Brand")],
      categoryId: [rules.required("Category")],
      unit: [rules.required("Unit")],
      ...(values.supplierId ? { price: [rules.required("Unit price"), rules.positive("Unit price")], stock: [rules.range(0, 1000000, "Stock")] } : {}),
    });
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const product = await adminService.createProduct(values);
      toast.success(`${product.name} was added to the catalogue.`);
      onCreated();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Add product"
      subtitle="Products appear in the marketplace once they have at least one supplier price."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={saving}>
            Add product
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Input className="sm:col-span-2" label="Product name" value={values.name} onChange={set("name")} error={errors.name} required placeholder="e.g. BWP Marine Plywood 19 mm" />
        <Input label="Brand" value={values.brand} onChange={set("brand")} error={errors.brand} required />
        <Select label="Category" value={values.categoryId} onChange={set("categoryId")} error={errors.categoryId} required placeholder="Select category" options={(categories || []).map((c) => ({ value: c.id, label: c.name }))} />
        <Select label="Unit of measurement" value={values.unit} onChange={set("unit")} options={UNITS} required />
        <div className="rounded-2xl border border-dashed border-line px-4 py-3 text-xs text-muted">Product image upload connects to file storage in Phase 5. A category illustration is used meanwhile.</div>
        <Textarea className="sm:col-span-2" label="Specifications" rows={3} value={values.specs} onChange={set("specs")} placeholder={"One per line, e.g.\nThickness: 19 mm\nGrade: BWP"} />
        <p className="text-sm font-bold text-forest sm:col-span-2">First supplier offer (optional)</p>
        <Select label="Supplier" value={values.supplierId} onChange={set("supplierId")} placeholder="None yet" options={(suppliers || []).filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))} />
        <Input label="Unit price" type="number" min="0" suffix="INR" value={values.price} onChange={set("price")} error={errors.price} disabled={!values.supplierId} />
        <Input label="Available stock" type="number" min="0" value={values.stock} onChange={set("stock")} error={errors.stock} disabled={!values.supplierId} />
        <Input label="Delivery charge" type="number" min="0" suffix="INR" value={values.deliveryCharge} onChange={set("deliveryCharge")} disabled={!values.supplierId} />
      </div>
    </Modal>
  );
}

export default function AdminDashboardPage() {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => adminService.dashboard(), []);
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [toggling, setToggling] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const { data: products, loading: loadingProducts, reload: reloadProducts, setData: setProducts } = useAsync(() => adminService.products({ q: debounced, categoryId }), [debounced, categoryId]);
  const { data: categories } = useAsync(() => adminService.categories(), []);

  const toggle = async (p) => {
    setToggling(p.id);
    try {
      const updated = await adminService.setProductActive(p.id, !p.active);
      setProducts((list) => list.map((x) => (x.id === p.id ? updated : x)));
      toast.success(`${p.name} ${updated.active ? "activated" : "deactivated"}.`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setToggling(null);
    }
  };

  const s = data?.stats;

  return (
    <>
      <PageHeader
        eyebrow="Administrator"
        title="Admin Dashboard"
        subtitle="Maintain the product catalogue, supplier coverage and active prices."
        actions={
          <>
            {USE_MOCK && (
              <Button variant="secondary" icon={RotateCcw} onClick={() => setResetOpen(true)}>
                Reset demo data
              </Button>
            )}
            <Button icon={Plus} onClick={() => setAddOpen(true)}>
              Add product
            </Button>
          </>
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
          {loading
            ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[124px]" />)
            : [
                { label: "Total customers", value: s.customers, icon: Users, hint: `${s.activeCustomers} active` },
                { label: "Total projects", value: s.projects, icon: FolderKanban, tone: "beige" },
                { label: "Total products", value: s.products, icon: Boxes, tone: "gold", hint: `${s.activeProducts} active` },
                { label: "Total suppliers", value: s.suppliers, icon: Truck, hint: `${s.activeSuppliers} active` },
                { label: "Total quotations", value: s.quotations, icon: FileText, tone: "forest", hint: `${formatCurrency(s.quotedValue)} quoted` },
                { label: "Prices to review", value: String(s.staleOffers).padStart(2, "0"), icon: AlarmClock, tone: "gold", hint: "Not updated in 7+ days" },
              ].map((stat) => <StatCard key={stat.label} {...stat} />)}
        </section>
      )}

      <Card className="mt-8 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-5 sm:flex-row sm:items-center">
          <h2 className="flex-1 text-base font-bold">Product catalogue</h2>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products" className="h-10 w-full rounded-xl border border-line pl-9 pr-3 text-sm focus:outline-none focus:ring-4 focus:ring-sage/25 sm:w-56" aria-label="Search products" />
          </div>
          <Select className="sm:w-48" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} placeholder="All categories" options={(categories || []).map((c) => ({ value: c.id, label: c.name }))} aria-label="Filter by category" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-beige/70 text-left text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-5 py-3 font-semibold">Product</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Suppliers</th>
                <th className="px-4 py-3 font-semibold">Price from</th>
                <th className="px-4 py-3 font-semibold">Last updated</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className={`divide-y divide-line ${loadingProducts ? "opacity-60" : ""}`}>
              {!products ? (
                <tr>
                  <td colSpan={7} className="p-5">
                    <Skeleton className="h-40" />
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-muted">
                    No products match these filters.
                  </td>
                </tr>
              ) : (
                products.map((p) => (
                  <tr key={p.id} className="hover:bg-beige/40">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="size-10 shrink-0 overflow-hidden rounded-lg">
                          <ProductImage category={p.category} />
                        </span>
                        <div>
                          <p className="font-semibold text-forest">{p.name}</p>
                          <p className="text-xs text-muted">{p.brand}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">{p.category}</td>
                    <td className="px-4 py-3">{p.supplierCount}</td>
                    <td className="px-4 py-3 font-semibold">{p.priceFrom ? `${formatCurrency(p.priceFrom)} / ${p.unit}` : <span className="text-muted">No prices</span>}</td>
                    <td className="px-4 py-3 text-xs text-muted">{p.lastUpdated ? timeAgo(p.lastUpdated) : "—"}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.active ? "Active" : "Inactive"} />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Button size="sm" variant={p.active ? "ghost" : "soft"} loading={toggling === p.id} onClick={() => toggle(p)}>
                        {p.active ? "Deactivate" : "Activate"}
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {data && (
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <Card className="p-6">
            <CardHeader
              title="Newest customers"
              action={
                <Button size="sm" variant="ghost" to="/admin/customers">
                  View all
                </Button>
              }
            />
            <ul className="mt-4 divide-y divide-line">
              {data.recentCustomers.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-3">
                  <PersonAvatar id={c.id} name={c.fullName} photo={c.photo} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{c.fullName}</p>
                    <p className="truncate text-xs text-muted">
                      {c.email} · {c.city || "—"}
                    </p>
                  </div>
                  <div className="text-right">
                    <StatusBadge status={c.active ? "Active" : "Inactive"} />
                    <p className="mt-1 text-xs text-muted">Joined {formatDate(c.createdAt, { day: "numeric", month: "short" })}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="p-6">
            <CardHeader title="Recent quotations" />
            <ul className="mt-4 divide-y divide-line">
              {data.recentQuotations.map((q) => (
                <li key={q.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-forest">{q.reference}</p>
                    <p className="truncate text-xs text-muted">
                      {q.customer} · {q.projectName}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold">{formatCurrency(q.total)}</p>
                    <Badge tone={q.status === "Issued" ? "success" : "neutral"}>{q.status}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      <AddProductModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={() => {
          setAddOpen(false);
          reloadProducts();
          reload();
        }}
      />
      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset demo data?"
        confirmLabel="Reset data"
        message="All projects, designs, budgets and quotations created in this browser will be replaced with the original sample data."
        onConfirm={() => {
          adminService.resetDemoData();
          setResetOpen(false);
          toast.success("Demo data restored.");
          reload();
          reloadProducts();
        }}
      />
    </>
  );
}
