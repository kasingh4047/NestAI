import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ChevronDown, Download, Info, PackageCheck, ShoppingCart, Truck } from "lucide-react";
import { Button } from "../ui/Button";
import { Badge, SampleTag } from "../ui/Badge";
import { ProductImage } from "../illustrations/ProductImage";
import { formatCurrency } from "../../utils/format";

const CATEGORY_ORDER = ["Flooring", "Tiles", "Paints", "Wallpaper", "Decorative", "Lighting", "Furniture", "Plywood", "Laminates", "Hardware"];

/** Downloads the plan as CSV (opens in Excel). */
function downloadCsv(plan, title) {
  const rows = [["Category", "Item", "Brand", "Quantity", "Unit", "How calculated", "Supplier", "Unit price (INR)", "Amount (INR)"]];
  plan.lines.forEach((l) => rows.push([l.category, l.name, l.brand, l.quantity, l.unit, l.basis, l.supplierName, l.unitPrice, l.amount]));
  rows.push([]);
  const t = plan.totals;
  [
    ["Material subtotal", t.materials],
    ["Furniture", t.furniture],
    [`Labour (${Math.round(t.labourRate * 1000) / 10}%)`, t.labour],
    ["Delivery", t.delivery],
    [`GST (${Math.round(t.taxRate * 100)}%)`, t.tax],
    ["Estimated total", t.total],
  ].forEach(([k, v]) => rows.push(["", k, "", "", "", "", "", "", v]));
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${title.replace(/[^\w\- ]+/g, "").trim() || "materials"}.csv` });
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Priced bill of materials with an automatic budget for one design concept.
 * plan: result of designService.materials(id)
 */
export function MaterialPlan({ plan, title, onApply, applying }) {
  const [open, setOpen] = useState(() => new Set(CATEGORY_ORDER));
  const groups = useMemo(() => {
    const map = new Map();
    plan.lines.forEach((l) => map.set(l.category, [...(map.get(l.category) || []), l]));
    return [...map.entries()].sort((a, b) => CATEGORY_ORDER.indexOf(a[0]) - CATEGORY_ORDER.indexOf(b[0]));
  }, [plan]);
  const t = plan.totals;
  const usage = plan.roomBudget ? Math.round((t.total / plan.roomBudget) * 100) : null;
  const toggle = (c) => setOpen((s) => (s.has(c) ? new Set([...s].filter((x) => x !== c)) : new Set([...s, c])));

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[1fr_340px]">
      {/* Bill of materials */}
      <div className="min-w-0 overflow-hidden rounded-3xl border border-line/80 bg-white shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <p className="font-bold text-forest">Materials used · {plan.lines.length} items</p>
            <p className="text-xs text-muted">
              {plan.room.name} · {plan.room.floorSqft} sq.ft floor · {plan.room.wallSqft} sq.ft walls · {plan.tier} finish level
            </p>
          </div>
          <div className="flex items-center gap-2">
            <SampleTag />
            <Button size="sm" variant="secondary" icon={Download} onClick={() => downloadCsv(plan, title)}>
              CSV
            </Button>
          </div>
        </div>

        {groups.map(([category, lines]) => {
          const subtotal = lines.reduce((s, l) => s + l.amount, 0);
          const isOpen = open.has(category);
          return (
            <div key={category} className="border-b border-line last:border-b-0">
              <button onClick={() => toggle(category)} className="flex w-full items-center justify-between gap-3 bg-beige/50 px-5 py-2.5 text-left hover:bg-beige" aria-expanded={isOpen}>
                <span className="flex items-center gap-2 text-sm font-bold text-forest">
                  <ChevronDown className={`size-4 transition ${isOpen ? "" : "-rotate-90"}`} />
                  {category}
                  <span className="font-medium text-muted">({lines.length})</span>
                </span>
                <span className="text-sm font-semibold text-forest">{formatCurrency(subtotal)}</span>
              </button>
              {isOpen && (
                <ul className="divide-y divide-line">
                  {lines.map((l) => (
                    <li key={l.productId + l.basis} className="grid gap-3 px-5 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
                      <div className="flex min-w-0 gap-3">
                        <span className="size-11 shrink-0 overflow-hidden rounded-lg">
                          <ProductImage category={l.category} />
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-forest">{l.name}</p>
                          <p className="text-xs text-muted">
                            {l.brand}
                            {l.spec && ` · ${l.spec}`}
                          </p>
                          <p className="mt-1 text-xs text-charcoal/70">
                            <Info className="mr-1 inline size-3 text-gold" />
                            {l.basis}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-end justify-between gap-6 sm:justify-end sm:text-right">
                        <div className="text-xs text-muted">
                          <p className="text-sm font-semibold text-charcoal">
                            {l.quantity.toLocaleString("en-IN")} {l.unit} × {formatCurrency(l.unitPrice, true)}
                          </p>
                          <p className="inline-flex items-center gap-1">
                            <Truck className="size-3" /> {l.supplierName} · {l.deliveryDays} days
                          </p>
                          {l.lowStock && <p className="text-warning">Limited stock — may need a second supplier</p>}
                          <Link to={`/shop-online?product=${l.productId}`} className="inline-flex items-center gap-1 font-semibold text-forest underline underline-offset-2 hover:text-gold">
                            <ShoppingCart className="size-3" /> Compare online
                          </Link>
                        </div>
                        <p className="w-28 shrink-0 text-base font-bold text-forest">{formatCurrency(l.amount)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
        {plan.missing.length > 0 && (
          <p className="border-t border-line bg-warning-light/60 px-5 py-3 text-xs text-[#6b5126]">
            Not priced (no in-stock supplier): {plan.missing.join("; ")}.
          </p>
        )}
      </div>

      {/* Auto budget */}
      <div className="space-y-3 xl:sticky xl:top-24">
        <div className="rounded-3xl bg-sage-lighter p-6 ring-1 ring-sage/40">
          <p className="text-sm font-semibold text-muted">Estimated cost for this design</p>
          <p className="mt-1 text-3xl font-bold tracking-tight text-forest">{formatCurrency(t.total)}</p>
          {plan.roomBudget ? (
            <>
              <div className="mt-2">
                {plan.withinBudget ? (
                  <Badge tone="success" icon={CheckCircle2}>Within room budget</Badge>
                ) : (
                  <Badge tone="danger" icon={AlertTriangle}>Over by {formatCurrency(t.total - plan.roomBudget)}</Badge>
                )}
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
                <div className={`h-full rounded-full ${plan.withinBudget ? "bg-forest" : "bg-danger"}`} style={{ width: `${Math.min(100, usage)}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-muted">
                {usage}% of {formatCurrency(plan.roomBudget)} room budget
              </p>
            </>
          ) : (
            <p className="mt-2 text-xs text-muted">Add a budget to the room to compare against it.</p>
          )}
          <dl className="mt-5 space-y-2 text-sm">
            {[
              ["Materials", t.materials],
              ["Furniture", t.furniture],
              [`Labour (${Math.round(t.labourRate * 1000) / 10}%)`, t.labour],
              ["Delivery", t.delivery],
              [`GST (${Math.round(t.taxRate * 100)}%)`, t.tax],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between">
                <dt className="text-charcoal/75">{k}</dt>
                <dd className="font-semibold text-forest">{formatCurrency(v, true)}</dd>
              </div>
            ))}
            <div className="flex justify-between border-t border-sage/60 pt-2.5 text-base">
              <dt className="font-bold text-forest">Total</dt>
              <dd className="font-bold text-forest">{formatCurrency(t.total, true)}</dd>
            </div>
          </dl>
          {onApply && (
            <Button className="mt-5 w-full" icon={PackageCheck} loading={applying} onClick={onApply}>
              Add to project budget
            </Button>
          )}
        </div>
        <ul className="space-y-1.5 px-1 text-xs text-muted">
          {plan.notes.map((n) => (
            <li key={n} className="flex gap-1.5">
              <Info className="mt-0.5 size-3 shrink-0" /> {n}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
