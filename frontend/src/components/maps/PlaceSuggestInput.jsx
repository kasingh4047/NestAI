import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Building2, Crosshair, FolderKanban, Loader2, MapPin, Route, Search } from "lucide-react";
import { searchPlaces } from "../../utils/placeSearch";

const KIND_ICON = { Area: MapPin, Street: Route, City: Building2, District: Building2, Place: MapPin, Project: FolderKanban, Location: Crosshair };

/**
 * Address/place box with suggestions (accessible combobox).
 * - Typing 3+ letters suggests matching areas, streets and cities (OpenStreetMap / Photon).
 * - `presets` (optional): groups shown on focus and filtered as you type, e.g.
 *   [{ label: "My project sites", items: [{ id, name, secondary, kind, ...anything }] }]
 * - onTextChange(text) on every keystroke; onPick(item) when something is chosen.
 */
export function PlaceSuggestInput({
  id,
  value,
  onTextChange,
  onPick,
  near,
  presets = [],
  placeholder = "Start typing an area, street or city",
  invalid,
  autoFocus,
  icon = "pin",
  className = "",
  ariaLabel,
  selectOnFocus = false,
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [places, setPlaces] = useState([]);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [typedText, setTypedText] = useState(null); // null = value was set from outside (e.g. after a pick)
  const nearRef = useRef(near);
  nearRef.current = near;

  const query = (typedText ?? "").trim();

  // Place search for typed text.
  useEffect(() => {
    if (query.length < 3) {
      setPlaces([]);
      setLoading(false);
      setError("");
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const list = await searchPlaces(query, { near: nearRef.current, signal: controller.signal });
        setPlaces(list.map((s) => ({ ...s, source: "place" })));
        setError("");
        setOpen(true);
      } catch (err) {
        if (err.name !== "AbortError") {
          setPlaces([]);
          setError("Area suggestions aren't available right now.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 300);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [query]);

  // Preset groups, filtered by what was typed.
  const groups = useMemo(() => {
    const q = query.toLowerCase();
    const filtered = presets
      .map((g) => ({ ...g, items: g.items.filter((it) => !q || `${it.name} ${it.secondary || ""}`.toLowerCase().includes(q)) }))
      .filter((g) => g.items.length);
    if (places.length) filtered.push({ label: "Areas & streets", items: places });
    return filtered;
  }, [presets, places, query]);
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  useEffect(() => setActive(flat.length ? 0 : -1), [flat.length, query]);

  const choose = (item) => {
    setTypedText(null);
    setOpen(false);
    setPlaces([]);
    onPick(item);
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") return setOpen(false);
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setOpen(true);
      return undefined;
    }
    if (!flat.length) return undefined;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % flat.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + flat.length) % flat.length);
    } else if (e.key === "Enter" && open && active >= 0) {
      e.preventDefault();
      choose(flat[active]);
    }
    return undefined;
  };

  const LeadIcon = icon === "search" ? Search : MapPin;
  const showEmpty = !loading && query.length >= 3 && !flat.length;
  let index = -1;

  return (
    <div className={`relative ${className}`}>
      <LeadIcon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
      <input
        id={id}
        value={value || ""}
        onChange={(e) => {
          setTypedText(e.target.value);
          setOpen(true);
          onTextChange(e.target.value);
        }}
        onKeyDown={onKeyDown}
        onFocus={(e) => {
          if (presets.length || flat.length) setOpen(true);
          if (selectOnFocus) e.target.select(); // easy to replace the current choice
        }}
        onClick={(e) => {
          // Clicking a box that shows a previous choice (not text being typed) selects it for replacing.
          if (selectOnFocus && typedText === null) e.target.select();
          if (presets.length || flat.length) setOpen(true);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete="off"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        aria-invalid={Boolean(invalid)}
        className={`h-11 w-full rounded-xl border bg-white pl-10 pr-9 text-sm transition focus:outline-none focus:ring-4 ${invalid ? "border-danger focus:ring-danger/10" : "border-line focus:border-forest/60 focus:ring-sage/25"}`}
      />
      {loading && <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted" aria-label="Searching places" />}

      {open && (flat.length > 0 || error || showEmpty || (loading && !flat.length)) && (
        <div className="absolute left-0 right-0 top-full z-[1100] mt-1 min-w-[18rem] overflow-hidden rounded-2xl border border-line bg-white shadow-lift">
          {flat.length > 0 ? (
            <div id={listId} role="listbox" className="max-h-80 overflow-y-auto py-1">
              {groups.map((g) => (
                <div key={g.label} role="group" aria-label={g.label}>
                  {(groups.length > 1 || presets.length > 0) && <p className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-muted">{g.label}</p>}
                  {g.items.map((s) => {
                    index += 1;
                    const i = index;
                    const Icon = KIND_ICON[s.kind] || MapPin;
                    return (
                      <div
                        key={`${g.label}-${s.id}`}
                        id={`${listId}-${i}`}
                        role="option"
                        aria-selected={i === active}
                        onMouseDown={(e) => e.preventDefault()} // keep focus so the click registers
                        onClick={() => choose(s)}
                        onMouseEnter={() => setActive(i)}
                        className={`flex cursor-pointer items-start gap-2.5 px-3 py-2 text-sm ${i === active ? "bg-sage-lighter" : ""}`}
                      >
                        <Icon className="mt-0.5 size-4 shrink-0 text-forest" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-forest">{s.name}</span>
                          {s.secondary && <span className="block truncate text-xs text-muted">{s.secondary}</span>}
                        </span>
                        {s.kind && <span className="shrink-0 rounded-full bg-beige px-2 py-0.5 text-[10px] font-semibold text-muted">{s.kind}</span>}
                      </div>
                    );
                  })}
                </div>
              ))}
              {loading && <p className="px-3 py-2 text-xs text-muted">Searching areas…</p>}
            </div>
          ) : loading ? (
            <p className="px-3 py-2.5 text-xs text-muted">Searching areas…</p>
          ) : (
            <p className="px-3 py-2.5 text-xs text-muted">{error || "No matching places. Keep typing, or enter the full address."}</p>
          )}
          {(places.length > 0 || query.length >= 3) && <p className="border-t border-line px-3 py-1.5 text-[10px] text-muted">Place suggestions © OpenStreetMap contributors</p>}
        </div>
      )}
    </div>
  );
}
