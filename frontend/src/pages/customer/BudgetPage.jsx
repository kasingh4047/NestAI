import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ExternalLink, FileText, Info, MapPin, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card, CardHeader } from "../../components/ui/Card";
import { Badge } from "../../components/ui/Badge";
import { Modal } from "../../components/ui/Modal";
import { EmptyState, ErrorState, PageHeader, Skeleton, Spinner } from "../../components/ui/Feedback";
import { Input, Select } from "../../components/ui/FormControls";
import { ProductImage } from "../../components/illustrations/ProductImage";
import { useToast } from "../../context/ToastContext";
import { useAsync } from "../../hooks/useAsync";
import { budgetService, productService, projectService } from "../../services";
import { formatCurrency } from "../../utils/format";
import { computeBudget } from "../../utils/budget";
import { WhereToBuyModal } from "../../components/budget/WhereToBuyModal";

function QuantityInput({ value, unit, onCommit, disabled }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const n = Number(draft);
    if (!(n > 0)) return setDraft(String(value));
    if (n !== value) onCommit(n);
  };
  return (
    <div className="flex items-center gap-1.5">
      <input
        type="number"
        min="0.01"
        step="any"
        value={draft}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className="h-9 w-20 rounded-lg border border-line px-2 text-right text-sm focus:border-forest/60 focus:outline-none focus:ring-4 focus:ring-sage/25"
        aria-label="Quantity"
      />
      <span className="text-xs text-muted">{unit}</span>
    </div>
  );
}

function AddMaterialModal({ open, onClose, rooms, onAdd }) {
  const [q, setQ] = useState("");
  const [chosen, setChosen] = useState(null);
  const [quantity, setQuantity] = useState("1");
  const [roomId, setRoomId] = useState("");
  const [saving, setSaving] = useState(false);
  const { data: products, loading } = useAsync(() => (open ? productService.list({ q }) : Promise.resolve([])), [open, q]);

  useEffect(() => {
    if (open) {
      setChosen(null);
      setQ("");
      setQuantity("1");
      setRoomId(rooms[0]?.id || "");
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    setSaving(true);
    try {
      await onAdd({ productId: chosen.id, quantity: Number(quantity), roomId: roomId || null });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Add material"
      subtitle="The lowest-total in-stock supplier offer is selected; you can change it afterwards."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!chosen || !(Number(quantity) > 0)} loading={saving}>
            Add to budget
          </Button>
        </>
      }
    >
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products…" className="h-11 w-full rounded-xl border border-line pl-10 pr-3 text-sm focus:outline-none focus:ring-4 focus:ring-sage/25" aria-label="Search products" />
      </div>
      <ul className="mt-3 max-h-64 space-y-1.5 overflow-y-auto">
        {loading && !products ? (
          <Spinner />
        ) : (
          (products || []).map((p) => (
            <li key={p.id}>
              <button
                onClick={() => setChosen(p)}
                className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left transition ${chosen?.id === p.id ? "border-forest bg-sage-lighter" : "border-transparent hover:bg-beige"}`}
              >
                <span className="size-12 shrink-0 overflow-hidden rounded-lg">
                  <ProductImage category={p.category} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-forest">{p.name}</span>
                  <span className="text-xs text-muted">
                    {p.brand} · {p.category}
                  </span>
                </span>
                <span className="text-sm font-bold text-forest">
                  {formatCurrency(p.priceFrom)}
                  <span className="text-xs font-normal text-muted">/{p.unit}</span>
                </span>
              </button>
            </li>
          ))
        )}
      </ul>
      {chosen && (
        <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
          <Input label="Quantity" type="number" min="0" value={quantity} onChange={(e) => setQuantity(e.target.value)} suffix={chosen.unit} />
          <Select label="Room" value={roomId} onChange={(e) => setRoomId(e.target.value)} options={[...rooms.map((r) => ({ value: r.id, label: r.name })), { value: "", label: "Whole project" }]} />
        </div>
      )}
    </Modal>
  );
}

export default function BudgetPage() {
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const { data: projects, loading: loadingProjects, error: projectsError } = useAsync(() => projectService.list(), []);
  const [projectId, setProjectId] = useState(params.get("project") || "");
  const [roomFilter, setRoomFilter] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [buyItem, setBuyItem] = useState(null); // material whose shops and online stores are shown

  useEffect(() => {
    if (projects?.length && !projects.some((p) => p.id === projectId)) setProjectId(projects[0].id);
  }, [projects]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (projectId) setParams({ project: projectId }, { replace: true });
    setRoomFilter("");
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data: budget, loading, error, reload, setData } = useAsync(() => (projectId ? budgetService.get(projectId) : Promise.resolve(null)), [projectId]);
  const [settingsDraft, setSettingsDraft] = useState({ labourRate: "", additionalCharges: "" });
  useEffect(() => {
    if (budget) setSettingsDraft({ labourRate: String(Math.round(budget.settings.labourRate * 1000) / 10), additionalCharges: String(budget.settings.additionalCharges || 0) });
  }, [budget?.settings.labourRate, budget?.settings.additionalCharges]); // eslint-disable-line react-hooks/exhaustive-deps

  const mutate = async (fn, success) => {
    setPending(true);
    try {
      const next = await fn();
      setData(next);
      if (success) toast.success(success);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPending(false);
    }
  };

  const items = useMemo(() => (budget?.items || []).filter((i) => !roomFilter || i.roomId === roomFilter), [budget, roomFilter]);

  const saveSettings = () => {
    const labour = Number(settingsDraft.labourRate);
    const extra = Number(settingsDraft.additionalCharges);
    if (!(labour >= 0 && labour <= 50) || !(extra >= 0)) {
      toast.error("Labour must be 0–50% and additional charges cannot be negative.");
      return;
    }
    if (labour / 100 === budget.settings.labourRate && extra === budget.settings.additionalCharges) return;
    mutate(() => budgetService.updateSettings(projectId, { labourRate: labour / 100, additionalCharges: extra }), "Charges updated and total recalculated.");
  };

  if (loadingProjects) return <Spinner label="Loading projects…" />;
  if (projectsError) return <ErrorState error={projectsError} />;
  if (!projects.length)
    return (
      <>
        <PageHeader eyebrow="Plan" title="Budget Estimator" />
        <EmptyState icon={FileText} title="No projects yet" message="Create a project to start estimating its budget." action={<Button to="/projects/new">Create project</Button>} />
      </>
    );

  const project = budget?.project;
  // One room picked: its own totals and its own budget (additional charges belong to the whole project).
  const room = roomFilter ? project?.rooms.find((r) => r.id === roomFilter) : null;
  const t = budget ? (room ? computeBudget(items, { ...budget.settings, additionalCharges: 0 }) : budget.totals) : null;
  const limit = room ? Number(room.budget) || 0 : project?.budget;
  const within = limit ? t.total <= limit : null;
  const usage = limit ? Math.min(100, (t.total / limit) * 100) : 0;
  const shownDesigns = budget ? budget.selectedDesigns.filter((d) => !room || d.roomId === room.id) : [];

  return (
    <>
      <PageHeader
        eyebrow="Plan"
        title="Budget Estimator"
        subtitle="A transparent cost breakdown: change quantities or suppliers and the total recalculates instantly."
        actions={
          <Select className="w-64" value={projectId} onChange={(e) => setProjectId(e.target.value)} options={projects.map((p) => ({ value: p.id, label: p.name }))} aria-label="Select project" />
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !budget ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
          <Card className={`min-w-0 p-5 sm:p-6 ${pending ? "opacity-80" : ""}`}>
            <CardHeader
              title={room ? `${room.name} cost breakdown` : "Project cost breakdown"}
              subtitle={shownDesigns.length ? `${room ? "Selected design" : "Selected designs"}: ${shownDesigns.map((d) => d.title).join(", ")}` : room ? `No design selected for ${room.name} yet` : "No preferred design selected yet"}
              action={
                <div className="flex gap-2">
                  {project.rooms.length > 0 && (
                    <Select className="w-44" value={roomFilter} onChange={(e) => setRoomFilter(e.target.value)} options={[{ value: "", label: "All rooms" }, ...project.rooms.map((r) => ({ value: r.id, label: r.name }))]} aria-label="Filter by room" />
                  )}
                  <Button size="md" icon={Plus} onClick={() => setAddOpen(true)}>
                    Add material
                  </Button>
                </div>
              }
            />

            {items.length === 0 ? (
              <div className="mt-6">
                <EmptyState icon={Plus} title="No materials yet" message="Add materials from the catalogue, or from a product's supplier offers in the Marketplace." action={<Button icon={Plus} onClick={() => setAddOpen(true)}>Add material</Button>} />
              </div>
            ) : (
              <div className="-mx-5 mt-5 overflow-x-auto sm:-mx-6">
                <table className="w-full min-w-[760px] text-sm">
                  <thead className="border-y border-line bg-beige/60 text-left text-xs uppercase tracking-wider text-muted">
                    <tr>
                      <th className="px-5 py-3 font-semibold sm:px-6">Material</th>
                      <th className="px-3 py-3 font-semibold">Quantity</th>
                      <th className="px-3 py-3 font-semibold">Supplier offer</th>
                      <th className="px-3 py-3 text-right font-semibold">Amount</th>
                      <th className="px-3 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-5 py-3 sm:px-6">
                          <div className="flex items-center gap-3">
                            <button type="button" onClick={() => setBuyItem(item)} className="size-10 shrink-0 overflow-hidden rounded-lg" aria-label={`Where to buy ${item.productName}`}>
                              <ProductImage category={item.category} />
                            </button>
                            <div className="min-w-0">
                              <button type="button" onClick={() => setBuyItem(item)} className="text-left font-semibold text-forest hover:underline underline-offset-2">
                                {item.productName}
                              </button>
                              <p className="text-xs text-muted">
                                {item.brand} · {item.category} · {item.roomName}
                              </p>
                              <button type="button" onClick={() => setBuyItem(item)} className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-forest hover:text-gold">
                                <MapPin className="size-3" /> Shops & directions · Online
                              </button>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <QuantityInput value={item.quantity} unit={item.unit} disabled={pending} onCommit={(quantity) => mutate(() => budgetService.updateItem(projectId, item.id, { quantity }))} />
                        </td>
                        <td className="px-3 py-3">
                          {item.online ? (
                            <div className="w-56 text-xs">
                              <p className="font-semibold text-forest">
                                Online · {item.online.platformName} · {formatCurrency(item.unitPrice, true)}/{item.unit}
                              </p>
                              <a href={item.online.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-forest underline underline-offset-2 hover:text-gold">
                                View on {item.online.platformName} <ExternalLink className="size-3" />
                              </a>
                              <p className="mt-0.5 text-[11px] text-muted">
                                Price from {new Date(item.online.addedAt).toLocaleDateString("en-IN")}
                                {item.online.sample ? " (sample)" : ""} · delivery {formatCurrency(item.deliveryCharge)}
                              </p>
                            </div>
                          ) : (
                          <>
                          <select
                            value={item.offerId}
                            disabled={pending}
                            onChange={(e) => mutate(() => budgetService.updateItem(projectId, item.id, { offerId: e.target.value }), "Supplier changed.")}
                            className="h-9 w-56 rounded-lg border border-line bg-white px-2 text-xs focus:outline-none focus:ring-4 focus:ring-sage/25"
                            aria-label={`Supplier for ${item.productName}`}
                          >
                            {[...item.offers]
                              .sort((a, b) => a.total - b.total)
                              .map((o, i) => (
                                <option key={o.id} value={o.id} disabled={o.stock === 0}>
                                  {o.supplierName} · {formatCurrency(o.unitPrice, true)}/{item.unit}
                                  {i === 0 ? " · lowest" : ""}
                                  {o.stock === 0 ? " · out of stock" : ""}
                                </option>
                              ))}
                          </select>
                          <p className="mt-1 text-[11px] text-muted">Delivery {formatCurrency(item.deliveryCharge)}</p>
                          </>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-bold text-forest">{formatCurrency(item.amount, true)}</td>
                        <td className="px-3 py-3 text-right">
                          <button onClick={() => mutate(() => budgetService.removeItem(projectId, item.id), `${item.productName} removed.`)} disabled={pending} className="rounded-lg p-2 text-muted hover:bg-danger-light hover:text-danger" aria-label={`Remove ${item.productName}`}>
                            <Trash2 className="size-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-6 grid gap-4 rounded-2xl bg-beige/70 p-4 sm:grid-cols-2">
              <Input label="Labour & installation" type="number" min="0" max="50" step="0.5" suffix="%" value={settingsDraft.labourRate} onChange={(e) => setSettingsDraft((s) => ({ ...s, labourRate: e.target.value }))} onBlur={saveSettings} hint="Applied to non-furniture materials" />
              <Input label="Additional charges" type="number" min="0" step="100" suffix="INR" value={settingsDraft.additionalCharges} onChange={(e) => setSettingsDraft((s) => ({ ...s, additionalCharges: e.target.value }))} onBlur={saveSettings} hint="e.g. design fee, site cleaning" />
            </div>
          </Card>

          {/* Summary */}
          <div className="space-y-4 lg:sticky lg:top-24">
            <Card className="bg-sage-lighter p-6">
              <p className="text-sm font-semibold text-muted">{room ? `${room.name} estimate` : "Estimated total"}</p>
              <p className="mt-1 text-4xl font-bold tracking-tight text-forest">{formatCurrency(t.total)}</p>
              {limit ? (
                <>
                  <div className="mt-3">
                    {within ? (
                      <Badge tone="success" icon={CheckCircle2}>{room ? "Within room budget" : "Within budget"}</Badge>
                    ) : (
                      <Badge tone="danger" icon={AlertTriangle}>{room ? "Over room budget" : "Over budget"} by {formatCurrency(t.total - limit)}</Badge>
                    )}
                  </div>
                  <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white">
                    <div className={`h-full rounded-full ${within ? "bg-forest" : "bg-danger"}`} style={{ width: `${usage}%` }} />
                  </div>
                  <p className="mt-2 text-xs text-muted">
                    {room ? `${room.name} budget` : "Budget limit"}: <strong className="text-forest">{formatCurrency(limit)}</strong> · {Math.round((t.total / limit) * 100)}% used
                  </p>
                </>
              ) : (
                <p className="mt-3 text-xs text-muted">{room ? `Set a budget for ${room.name} to compare against this estimate.` : "Set a project budget to compare against this estimate."}</p>
              )}

              <dl className="mt-6 space-y-2.5 text-sm">
                {[
                  ["Material subtotal", t.materials],
                  ["Furniture", t.furniture],
                  [`Labour (${Math.round(t.labourRate * 1000) / 10}%)`, t.labour],
                  ["Delivery charges", t.delivery],
                  [`GST (${Math.round(t.taxRate * 100)}%)`, t.tax],
                  ...(room ? [] : [["Additional charges", t.additional]]),
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between">
                    <dt className="text-charcoal/75">{label}</dt>
                    <dd className="font-semibold text-forest">{formatCurrency(value, true)}</dd>
                  </div>
                ))}
                <div className="flex justify-between border-t border-sage/60 pt-3 text-base">
                  <dt className="font-bold text-forest">Total</dt>
                  <dd className="font-bold text-forest">{formatCurrency(t.total, true)}</dd>
                </div>
              </dl>
              {room && (
                <p className="mt-4 border-t border-sage/60 pt-3 text-xs text-muted">
                  Whole project: <strong className="text-forest">{formatCurrency(budget.totals.total)}</strong>
                  {project.budget ? <> of {formatCurrency(project.budget)}</> : null}.{" "}
                  <button type="button" onClick={() => setRoomFilter("")} className="font-semibold text-forest underline underline-offset-2">
                    Show all rooms
                  </button>
                </p>
              )}
            </Card>
            <p className="flex gap-2 px-1 text-xs text-muted">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              Delivery is charged once per supplier{room ? " (a room's estimate counts its own suppliers' delivery; additional charges count only in the project total)" : ""}. GST applies to materials, furniture, labour and delivery. Prices are sample values; final amounts are calculated on the server.
            </p>
          </div>
        </div>
      )}

      <WhereToBuyModal item={buyItem} onClose={() => setBuyItem(null)} />

      {budget && (
        <AddMaterialModal
          open={addOpen}
          onClose={() => setAddOpen(false)}
          rooms={project.rooms}
          onAdd={(item) =>
            mutate(async () => {
              const next = await budgetService.addItem(projectId, item);
              setAddOpen(false);
              return next;
            }, "Material added and total recalculated.")
          }
        />
      )}
    </>
  );
}
