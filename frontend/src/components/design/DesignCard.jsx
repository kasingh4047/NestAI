import { useState } from "react";
import { CheckCircle2, Eye, Heart, ListChecks, Sparkles, Trash2 } from "lucide-react";
import { formatCurrency } from "../../utils/format";
import { RoomIllustration, variantForRoom } from "../illustrations/RoomIllustration";
import { Badge } from "../ui/Badge";
import { COLOUR_PALETTES } from "../../utils/constants";
import { formatDate } from "../../utils/format";

export const paletteOf = (id) => COLOUR_PALETTES.find((p) => p.id === id);

/** Real AI image when the design has one; otherwise the sample illustration. */
export function DesignVisual({ design, roomType, className = "", showLabel = true }) {
  const [broken, setBroken] = useState(false);
  const hasImage = design.imageUrl && !broken;
  return (
    <div className={`relative overflow-hidden bg-beige ${className}`}>
      {hasImage ? (
        <img src={design.imageUrl} alt={`${design.title} — ${design.sample ? "sample concept picture" : "AI-generated concept"}`} loading="lazy" onError={() => setBroken(true)} className="h-full w-full object-cover" />
      ) : (
        <RoomIllustration variant={variantForRoom(roomType)} palette={paletteOf(design.palette)?.colors} label={`${design.title} concept`} />
      )}
      {showLabel && (
        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-forest backdrop-blur">
          {hasImage && design.sample ? (
            "Sample concept, not AI"
          ) : hasImage ? (
            <>
              <Sparkles className="size-3 text-gold" /> AI-generated concept
            </>
          ) : design.imageUrl ? (
            "Image unavailable"
          ) : (
            "Sample illustration"
          )}
        </span>
      )}
    </div>
  );
}

/**
 * The individual materials a concept uses. `limit` shows the first few with a "+N more" link
 * (onShowAll opens the full priced list); `detailed` adds brand, specification and quantity.
 */
export function MaterialsUsed({ materials, limit, onShowAll, detailed = false }) {
  if (!materials?.length) return null;
  const shown = limit ? materials.slice(0, limit) : materials;
  const more = materials.length - shown.length;
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Materials used</p>
      <ul className={`mt-1.5 ${detailed ? "divide-y divide-line rounded-xl border border-line" : "space-y-1"}`}>
        {shown.map((m) => (
          <li key={m.productId + m.name} className={detailed ? "flex items-start justify-between gap-3 px-3 py-2 text-sm" : "flex items-baseline gap-2 text-xs"}>
            {detailed ? (
              <>
                <span className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-gold">{m.category}</span>
                  <span className="block font-semibold text-forest">{m.name}</span>
                  <span className="block text-xs text-muted">
                    {m.brand}
                    {m.spec && ` · ${m.spec}`}
                  </span>
                </span>
                <span className="shrink-0 pt-3 text-xs font-semibold text-charcoal/80">
                  {m.quantity.toLocaleString("en-IN")} {m.unit}
                </span>
              </>
            ) : (
              <>
                <span className="w-20 shrink-0 truncate font-semibold text-gold">{m.category}</span>
                <span className="min-w-0 truncate text-charcoal/80" title={`${m.name} · ${m.brand}`}>
                  {m.name} <span className="text-muted">· {m.brand}</span>
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
      {more > 0 &&
        (onShowAll ? (
          <button onClick={onShowAll} className="mt-1.5 text-xs font-semibold text-forest underline underline-offset-2 hover:text-gold">
            +{more} more materials
          </button>
        ) : (
          <p className="mt-1.5 text-xs text-muted">+{more} more materials</p>
        ))}
    </div>
  );
}

export function DesignCard({ design, roomType, index, comparing, onToggleCompare, onPreview, onFavourite, onSelect, onMaterials, onDelete, busy, active }) {
  const palette = paletteOf(design.palette);
  return (
    <article className={`overflow-hidden rounded-3xl border bg-white shadow-soft transition ${design.selected ? "border-forest ring-2 ring-forest/15" : "border-line/80"}`}>
      <div className="relative">
        <button onClick={() => onPreview(design)} className="block w-full" aria-label={`Preview ${design.title}`}>
          <DesignVisual design={design} roomType={roomType} className="aspect-[4/3]" />
        </button>
        <div className="absolute left-3 top-3 flex gap-1.5">
          {index != null && <Badge tone="neutral" className="bg-white/90">Concept {String(index + 1).padStart(2, "0")}</Badge>}
          {design.selected && <Badge tone="forest" icon={CheckCircle2}>Selected</Badge>}
        </div>
        <div className="absolute right-3 top-3 flex gap-1.5">
        {onDelete && (
          <button
            onClick={() => onDelete(design)}
            className="grid size-9 place-items-center rounded-full bg-white/90 text-muted backdrop-blur transition hover:scale-105 hover:text-danger"
            aria-label={`Delete ${design.title}`}
            title="Delete design"
          >
            <Trash2 className="size-4" />
          </button>
        )}
        <button
          onClick={() => onFavourite(design)}
          className={`grid size-9 place-items-center rounded-full bg-white/90 backdrop-blur transition hover:scale-105 ${design.favourite ? "text-danger" : "text-muted"}`}
          aria-label={design.favourite ? "Remove from favourites" : "Save to favourites"}
          aria-pressed={design.favourite}
        >
          <Heart className={`size-4 ${design.favourite ? "fill-current" : ""}`} />
        </button>
        </div>
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate font-bold text-forest">{design.title}</h3>
            <p className="text-xs text-muted">
              {design.style} · {formatDate(design.createdAt)}
            </p>
          </div>
          <span className="flex shrink-0 gap-1 pt-1">
            {palette?.colors.map((c) => (
              <span key={c} className="size-3.5 rounded-full ring-1 ring-black/5" style={{ background: c }} title={palette.name} />
            ))}
          </span>
        </div>
        <p className="mt-2 line-clamp-2 text-sm text-charcoal/70">{design.summary}</p>
        <div className="mt-3">
          <MaterialsUsed materials={design.materials} limit={4} onShowAll={onMaterials ? () => onMaterials(design) : undefined} />
        </div>
        {onMaterials && design.estimatedTotal != null && (
          <button
            onClick={() => onMaterials(design)}
            className={`mt-3 flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${active ? "border-forest bg-sage-lighter" : "border-line hover:border-sage hover:bg-sage-lighter"}`}
            aria-label={`Materials and budget for ${design.title}`}
          >
            <span>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">Est. cost · {design.materialCount} materials</span>
              <span className="block text-base font-bold text-forest">{formatCurrency(design.estimatedTotal)}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-forest">
              <ListChecks className="size-4 text-gold" /> Materials & budget
            </span>
          </button>
        )}
        <div className="mt-4 flex items-center gap-2">
          <Badge tone="sage" className="cursor-pointer hover:bg-sage/40">
            <button onClick={() => onPreview(design)} className="inline-flex items-center gap-1">
              <Eye className="size-3.5" /> Preview
            </button>
          </Badge>
          <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-xs font-medium text-muted">
            <input type="checkbox" className="size-4 accent-forest" checked={comparing} onChange={() => onToggleCompare(design)} /> Compare
          </label>
        </div>
        <button
          onClick={() => onSelect(design)}
          disabled={design.selected || busy}
          className={`mt-4 w-full rounded-xl py-2.5 text-sm font-semibold transition ${design.selected ? "bg-sage-light text-forest" : "bg-forest text-white hover:bg-forest-dark disabled:opacity-60"}`}
        >
          {design.selected ? "Preferred design" : "Select as preferred"}
        </button>
      </div>
    </article>
  );
}
