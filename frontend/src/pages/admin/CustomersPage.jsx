import { useEffect, useRef, useState } from "react";
import { Camera, ChevronLeft, ChevronRight, Eye, Search, Trash2, Users } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card, StatCard } from "../../components/ui/Card";
import { Badge, StatusBadge } from "../../components/ui/Badge";
import { ConfirmDialog, Modal } from "../../components/ui/Modal";
import { EmptyState, ErrorState, PageHeader, Skeleton } from "../../components/ui/Feedback";
import { Select } from "../../components/ui/FormControls";
import { useToast } from "../../context/ToastContext";
import { useAsync } from "../../hooks/useAsync";
import { adminService } from "../../services";
import { PersonAvatar } from "../../components/ui/PersonAvatar";
import { DesignVisual } from "../../components/design/DesignCard";
import { prepareImageForUpload } from "../../utils/imagePrep";
import { formatCurrency, formatDate, formatNumber, timeAgo } from "../../utils/format";

const PAGE_SIZE = 25;
const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];
/** Profile photos are shrunk to this many pixels (about 10 KB) before upload, so they fit in browser storage. */
const PHOTO_SIDE = 160;
const PHOTO_TYPES = ["image/jpeg", "image/png"];

const VARIANT_LABELS = { signature: "Signature", soft: "Soft", statement: "Statement" };

/** One project in the customer window: budget, and per room its budget, photo and design concept pictures. */
function CustomerProject({ project: p }) {
  const allocated = p.rooms.reduce((s, r) => s + (r.budget || 0), 0);
  const usedShare = p.budget ? Math.min(100, Math.round((allocated / p.budget) * 100)) : 0;
  return (
    <article className="overflow-hidden rounded-2xl border border-line">
      <header className="flex flex-wrap items-start justify-between gap-3 bg-beige/50 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate font-bold text-forest">{p.name}</p>
          <p className="truncate text-xs text-muted">
            {[p.propertyType, p.location].filter(Boolean).join(" · ") || "—"} · updated {timeAgo(p.updatedAt)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted">Project budget</p>
          <p className="text-lg font-bold text-forest">{p.budget ? formatCurrency(p.budget) : "—"}</p>
          <StatusBadge status={p.status} />
        </div>
      </header>
      {p.budget > 0 && allocated > 0 && (
        <div className="px-4 pt-3">
          <div className="flex justify-between text-xs text-muted">
            <span>Shared out to rooms: {formatCurrency(allocated)}</span>
            <span>{usedShare}% of budget</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-beige">
            <div className="h-full rounded-full bg-sage" style={{ width: `${usedShare}%` }} />
          </div>
        </div>
      )}
      {p.rooms.length === 0 ? (
        <p className="px-4 py-3 text-sm text-muted">No rooms yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {p.rooms.map((r) => (
            <li key={r.id} className="grid gap-3 px-4 py-3 md:grid-cols-[160px_1fr]">
              <div>
                {r.photo ? (
                  <a href={r.photo} target="_blank" rel="noreferrer" title="Open the room photo">
                    <img src={r.photo} alt={`${r.name} photo`} loading="lazy" className="aspect-[3/2] w-full rounded-xl object-cover" />
                  </a>
                ) : (
                  <span className="grid aspect-[3/2] w-full place-items-center rounded-xl bg-beige text-xs text-muted">No room photo</span>
                )}
                <p className="mt-1.5 truncate text-sm font-semibold">{r.name}</p>
                <p className="text-xs text-muted">
                  {r.type}
                  {r.style ? ` · ${r.style}` : ""}
                </p>
                <p className="text-sm font-bold">{r.budget ? formatCurrency(r.budget) : "—"}</p>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-semibold text-muted">Design concepts ({r.designs.length})</p>
                {r.designs.length === 0 ? (
                  <p className="text-sm text-muted">No designs yet.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {r.designs.map((d) => (
                      <figure key={d.id} className="min-w-0">
                        <a href={d.imageUrl || undefined} target="_blank" rel="noreferrer" title={d.imageUrl ? "Open the picture" : undefined} className={`block overflow-hidden rounded-xl ${d.selected ? "ring-2 ring-gold" : ""}`}>
                          <DesignVisual design={d} roomType={r.type} className="aspect-[3/2] w-full" showLabel={false} />
                        </a>
                        <figcaption className="mt-1 flex items-center gap-1 text-xs">
                          <span className="truncate font-semibold">{VARIANT_LABELS[d.variant] || d.title}</span>
                          {d.selected && <Badge tone="gold">Chosen</Badge>}
                        </figcaption>
                        <p className="text-[10px] text-muted">{d.sample ? "Sample concept, not AI" : d.imageUrl ? "AI-generated" : "Sample illustration"}</p>
                      </figure>
                    ))}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

/** A customer's account details, photo, projects and quotations. */
function CustomerDetailsModal({ customerId, onClose, onPhotoChanged }) {
  const toast = useToast();
  const fileInput = useRef(null);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const { data: c, loading, error, reload, setData } = useAsync(() => (customerId ? adminService.customer(customerId) : Promise.resolve(null)), [customerId]);

  const savePhoto = async (file) => {
    setSavingPhoto(true);
    try {
      const updated = await adminService.setCustomerPhoto(c.id, file);
      setData((d) => ({ ...d, photo: updated.photo }));
      onPhotoChanged(updated);
      toast.success(file ? "Photo updated." : "Photo removed.");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingPhoto(false);
    }
  };

  const choosePhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow choosing the same file again
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) {
      toast.error("Please choose a JPG or PNG photo.");
      return;
    }
    try {
      await savePhoto(await prepareImageForUpload(file, PHOTO_SIDE));
    } catch {
      toast.error("This photo could not be read. Try another one.");
    }
  };

  return (
    <Modal open={Boolean(customerId)} onClose={onClose} size="xl" title={c ? c.fullName : "Customer"} subtitle={c ? `Customer since ${formatDate(c.createdAt)}` : undefined}>
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading || !c ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-4">
            <PersonAvatar id={c.id} name={c.fullName} photo={c.photo} className="size-20" />
            <div className="flex flex-wrap gap-2">
              <input ref={fileInput} type="file" accept="image/jpeg,image/png" className="hidden" onChange={choosePhoto} />
              <Button size="sm" variant="secondary" icon={Camera} loading={savingPhoto} onClick={() => fileInput.current?.click()}>
                {c.photo ? "Change photo" : "Upload photo"}
              </Button>
              {c.photo && (
                <Button size="sm" variant="ghost" icon={Trash2} disabled={savingPhoto} onClick={() => savePhoto(null)}>
                  Remove photo
                </Button>
              )}
              <p className="w-full text-xs text-muted">{c.photo ? "Uploaded photo." : "No photo yet: a drawn picture is shown."} JPG or PNG; it is shrunk to {PHOTO_SIDE} px.</p>
            </div>
          </div>
          <dl className="grid gap-4 rounded-2xl bg-beige/50 p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted">Email</dt>
              <dd className="font-semibold break-all">{c.email}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Mobile</dt>
              <dd className="font-semibold">{c.mobile || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">City</dt>
              <dd className="font-semibold">{c.city || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Account</dt>
              <dd>
                <StatusBadge status={c.active ? "Active" : "Inactive"} />
              </dd>
            </div>
          </dl>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Projects", formatNumber(c.projects.length)],
              ["Total budget", formatCurrency(c.totals.budget)],
              ["Rooms", formatNumber(c.totals.rooms)],
              ["Design concepts", formatNumber(c.totals.designs)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-line px-4 py-3">
                <p className="text-xs text-muted">{label}</p>
                <p className="mt-0.5 text-lg font-bold text-forest">{value}</p>
              </div>
            ))}
          </div>

          <section className="space-y-4">
            <h3 className="text-sm font-bold text-forest">Projects ({c.projects.length})</h3>
            {c.projects.length === 0 ? (
              <p className="text-sm text-muted">No projects yet.</p>
            ) : (
              c.projects.map((p) => <CustomerProject key={p.id} project={p} />)
            )}
          </section>

          <section>
            <h3 className="text-sm font-bold text-forest">Quotations ({c.quotations.length})</h3>
            {c.quotations.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No quotations yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line rounded-2xl border border-line">
                {c.quotations.map((q) => (
                  <li key={q.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-forest">{q.reference}</p>
                      <p className="truncate text-xs text-muted">
                        {q.projectName} · {formatDate(q.createdAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold">{formatCurrency(q.total)}</p>
                      <Badge tone={q.status === "Issued" ? "success" : "neutral"}>{q.status}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Modal>
  );
}

export default function CustomersPage() {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState("");
  const [city, setCity] = useState("");
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  // Any new filter starts again from page 1.
  useEffect(() => setPage(1), [debounced, status, city]);

  const { data, loading, error, reload, setData } = useAsync(
    () => adminService.customers({ q: debounced, status, city, page, size: PAGE_SIZE }),
    [debounced, status, city, page],
  );

  const setActive = async (customer, active) => {
    setToggling(true);
    try {
      const updated = await adminService.setCustomerActive(customer.id, active);
      setData((d) => ({
        ...d,
        items: d.items.map((x) => (x.id === updated.id ? { ...x, active: updated.active } : x)),
        counts: { ...d.counts, active: d.counts.active + (active ? 1 : -1) },
      }));
      toast.success(`${customer.fullName} ${active ? "can sign in again" : "can no longer sign in"}.`);
      setConfirming(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setToggling(false);
    }
  };

  const filtered = Boolean(debounced || status || city);
  const first = data && data.total ? (data.page - 1) * data.size + 1 : 0;
  const last = data ? Math.min(data.page * data.size, data.total) : 0;

  return (
    <>
      <PageHeader eyebrow="Administrator" title="Customers" subtitle="Every customer account, with their projects and quotations." />

      <section className="grid gap-4 sm:grid-cols-3">
        {!data ? (
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-[124px]" />)
        ) : (
          <>
            <StatCard label="Total customers" value={formatNumber(data.counts.all)} icon={Users} />
            <StatCard label="Active" value={formatNumber(data.counts.active)} icon={Users} tone="forest" hint="Can sign in" />
            <StatCard label="Inactive" value={formatNumber(data.counts.all - data.counts.active)} icon={Users} tone="beige" hint="Sign-in blocked" />
          </>
        )}
      </section>

      <Card className="mt-8 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-5 lg:flex-row lg:items-center">
          <h2 className="flex-1 text-base font-bold">All customers</h2>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Name, email, mobile or city"
              className="h-10 w-full rounded-xl border border-line pl-9 pr-3 text-sm focus:outline-none focus:ring-4 focus:ring-sage/25 lg:w-64"
              aria-label="Search customers"
            />
          </div>
          <Select className="lg:w-40" value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All statuses" options={STATUS_OPTIONS} aria-label="Filter by status" />
          <Select className="lg:w-44" value={city} onChange={(e) => setCity(e.target.value)} placeholder="All cities" options={data?.cities || []} aria-label="Filter by city" />
        </div>

        {error ? (
          <div className="p-5">
            <ErrorState error={error} onRetry={reload} />
          </div>
        ) : !data ? (
          <div className="p-5">
            <Skeleton className="h-64" />
          </div>
        ) : data.total === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={Users}
              title={filtered ? "No customers match" : "No customers yet"}
              message={filtered ? "Try a different search or clear the filters." : "Customers appear here as soon as they register."}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead className="bg-beige/70 text-left text-xs uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Customer</th>
                    <th className="px-4 py-3 font-semibold">Mobile</th>
                    <th className="px-4 py-3 font-semibold">City</th>
                    <th className="px-4 py-3 font-semibold">Projects</th>
                    <th className="px-4 py-3 font-semibold">Joined</th>
                    <th className="px-4 py-3 font-semibold">Last active</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody className={`divide-y divide-line ${loading ? "opacity-60" : ""}`}>
                  {data.items.map((c) => (
                    <tr key={c.id} className="hover:bg-beige/40">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <PersonAvatar id={c.id} name={c.fullName} photo={c.photo} />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-forest">{c.fullName}</p>
                            <p className="truncate text-xs text-muted">{c.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">{c.mobile || "—"}</td>
                      <td className="px-4 py-3">{c.city || "—"}</td>
                      <td className="px-4 py-3">{c.projectCount}</td>
                      <td className="px-4 py-3 text-xs text-muted">{formatDate(c.createdAt)}</td>
                      <td className="px-4 py-3 text-xs text-muted">{timeAgo(c.lastActive)}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={c.active ? "Active" : "Inactive"} />
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="ghost" icon={Eye} onClick={() => setViewing(c.id)}>
                            View
                          </Button>
                          <Button size="sm" variant={c.active ? "ghost" : "soft"} onClick={() => (c.active ? setConfirming(c) : setActive(c, true))}>
                            {c.active ? "Deactivate" : "Activate"}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm">
              <p className="text-muted">
                Showing {formatNumber(first)}–{formatNumber(last)} of {formatNumber(data.total)} {data.total === 1 ? "customer" : "customers"}
              </p>
              {data.pages > 1 && (
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" icon={ChevronLeft} disabled={data.page <= 1 || loading} onClick={() => setPage(data.page - 1)}>
                    Previous
                  </Button>
                  <span className="text-muted">
                    Page {data.page} of {data.pages}
                  </span>
                  <Button size="sm" variant="secondary" iconRight={ChevronRight} disabled={data.page >= data.pages || loading} onClick={() => setPage(data.page + 1)}>
                    Next
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </Card>

      <CustomerDetailsModal
        customerId={viewing}
        onClose={() => setViewing(null)}
        onPhotoChanged={(updated) => setData((d) => ({ ...d, items: d.items.map((x) => (x.id === updated.id ? { ...x, photo: updated.photo } : x)) }))}
      />
      <ConfirmDialog
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        title={`Deactivate ${confirming?.fullName}?`}
        confirmLabel="Deactivate"
        loading={toggling}
        message="They will no longer be able to sign in. Their projects and quotations are kept, and you can activate the account again at any time."
        onConfirm={() => setActive(confirming, false)}
      />
    </>
  );
}
