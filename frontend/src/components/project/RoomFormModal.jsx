import { useEffect, useState } from "react";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { Input, Select } from "../ui/FormControls";
import { COLOUR_PALETTES, INTERIOR_STYLES, MEASUREMENT_UNITS, ROOM_TYPES } from "../../utils/constants";
import { floorArea, formatCurrency } from "../../utils/format";
import { rules, validate } from "../../utils/validation";

const EMPTY = { name: "", type: "Living Room", length: "", width: "", height: "", unit: "ft", style: "Modern", colour: "warm-neutrals", budget: "" };

const schema = (unit) => {
  const max = unit === "ft" ? 150 : 45;
  return {
    name: [rules.required("Room name")],
    type: [rules.required("Room type")],
    length: [rules.required("Length"), rules.positive("Length"), rules.range(1, max, "Length")],
    width: [rules.required("Width"), rules.positive("Width"), rules.range(1, max, "Width")],
    height: [rules.positive("Height"), rules.range(unit === "ft" ? 6 : 2, unit === "ft" ? 40 : 12, "Height")],
    budget: [rules.positive("Room budget")],
  };
};

/** Simple visual of the floor plan, scaled to the entered dimensions. */
function FloorPlan({ length, width, unit }) {
  const l = Number(length) || 0;
  const w = Number(width) || 0;
  const max = Math.max(l, w, 1);
  const pw = l ? Math.max((l / max) * 150, 30) : 150;
  const ph = w ? Math.max((w / max) * 110, 26) : 110;
  return (
    <svg viewBox="0 0 200 160" className="h-40 w-full" aria-label="Floor plan preview">
      <rect x={(200 - pw) / 2} y={(150 - ph) / 2} width={pw} height={ph} rx="4" fill="#E4EAE2" stroke="#263B32" strokeWidth="2" strokeDasharray={l && w ? "0" : "5 4"} />
      <text x="100" y={(150 - ph) / 2 - 6} textAnchor="middle" fontSize="10" fill="#737B76">
        {l ? `${l} ${unit}` : "length"}
      </text>
      <text x={(200 + pw) / 2 + 6} y={75} fontSize="10" fill="#737B76" dominantBaseline="middle">
        {w ? `${w} ${unit}` : "width"}
      </text>
    </svg>
  );
}

export function RoomFormModal({ open, onClose, onSave, room }) {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setValues(room ? { ...EMPTY, ...room, budget: room.budget ?? "", height: room.height ?? "" } : EMPTY);
      setErrors({});
    }
  }, [open, room]);

  const set = (field) => (e) => {
    setValues((v) => ({ ...v, [field]: e.target.value }));
    if (errors[field]) setErrors((er) => ({ ...er, [field]: undefined }));
  };

  const unitInfo = MEASUREMENT_UNITS.find((u) => u.id === values.unit);
  const area = floorArea(values);

  const submit = async (e) => {
    e?.preventDefault();
    const found = validate(values, schema(values.unit));
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      await onSave({
        ...values,
        name: values.name.trim(),
        length: Number(values.length),
        width: Number(values.width),
        height: values.height === "" ? null : Number(values.height),
        budget: values.budget === "" ? null : Number(values.budget),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={room ? `Edit ${room.name}` : "Add a room"}
      subtitle="Measure wall to wall at floor level."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={submit} loading={saving}>
            {room ? "Save room" : "Add room"}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="grid gap-6 md:grid-cols-[1fr_220px]">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Room name" placeholder="e.g. Master Bedroom" value={values.name} onChange={set("name")} error={errors.name} required />
          <Select label="Room type" options={ROOM_TYPES} value={values.type} onChange={set("type")} error={errors.type} required />
          <Select label="Measurement unit" options={MEASUREMENT_UNITS.map((u) => ({ value: u.id, label: u.label }))} value={values.unit} onChange={set("unit")} />
          <div className="grid grid-cols-3 gap-2 sm:col-span-2">
            <Input label="Length" type="number" min="0" step="0.1" suffix={values.unit} value={values.length} onChange={set("length")} error={errors.length} required />
            <Input label="Width" type="number" min="0" step="0.1" suffix={values.unit} value={values.width} onChange={set("width")} error={errors.width} required />
            <Input label="Height" type="number" min="0" step="0.1" suffix={values.unit} value={values.height} onChange={set("height")} error={errors.height} />
          </div>
          <Select label="Preferred interior style" options={INTERIOR_STYLES} value={values.style} onChange={set("style")} />
          <Select label="Preferred colour" options={COLOUR_PALETTES.map((p) => ({ value: p.id, label: p.name }))} value={values.colour} onChange={set("colour")} />
          <Input className="sm:col-span-2" label="Estimated room budget" type="number" min="0" step="1000" suffix="INR" value={values.budget} onChange={set("budget")} error={errors.budget} hint={values.budget > 0 ? formatCurrency(Number(values.budget)) : "Optional"} />
        </div>
        <div className="rounded-2xl bg-beige p-4">
          <FloorPlan length={values.length} width={values.width} unit={values.unit} />
          <div className="mt-2 rounded-xl bg-white p-3 text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Floor area</p>
            <p className="mt-1 text-2xl font-bold text-forest">
              {area ? area.toLocaleString("en-IN") : "—"} <span className="text-sm font-semibold text-muted">{unitInfo.areaLabel}</span>
            </p>
          </div>
          <div className="mt-3 flex justify-center gap-1.5">
            {COLOUR_PALETTES.find((p) => p.id === values.colour)?.colors.map((c) => (
              <span key={c} className="size-5 rounded-full ring-1 ring-black/5" style={{ background: c }} />
            ))}
          </div>
        </div>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
