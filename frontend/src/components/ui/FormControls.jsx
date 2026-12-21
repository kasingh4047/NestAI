import { forwardRef, useId, useState } from "react";
import { ChevronDown, Eye, EyeOff } from "lucide-react";

const base =
  "w-full rounded-xl border bg-white px-3.5 text-sm text-charcoal placeholder:text-muted/70 transition focus:outline-none focus:ring-4 disabled:bg-beige disabled:text-muted";
const state = (error) => (error ? "border-danger focus:border-danger focus:ring-danger/10" : "border-line focus:border-forest/60 focus:ring-sage/25");

export function Field({ label, error, hint, required, children, className = "", htmlFor }) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-charcoal">
          {label}
          {required && <span className="ml-0.5 text-gold">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="mt-1.5 text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>
      )}
    </div>
  );
}

export const Input = forwardRef(function Input({ label, error, hint, required, className = "", icon: Icon, suffix, type = "text", ...props }, ref) {
  const id = useId();
  const [reveal, setReveal] = useState(false);
  const isPassword = type === "password";
  return (
    <Field label={label} error={error} hint={hint} required={required} className={className} htmlFor={id}>
      <div className="relative">
        {Icon && <Icon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />}
        <input
          ref={ref}
          id={id}
          type={isPassword && reveal ? "text" : type}
          aria-invalid={Boolean(error)}
          className={`${base} ${state(error)} h-11 ${Icon ? "pl-10" : ""} ${isPassword || suffix ? "pr-11" : ""}`}
          {...props}
        />
        {isPassword && (
          <button type="button" onClick={() => setReveal((r) => !r)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted hover:text-forest" aria-label={reveal ? "Hide password" : "Show password"}>
            {reveal ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
        {suffix && !isPassword && <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted">{suffix}</span>}
      </div>
    </Field>
  );
});

export function Select({ label, error, hint, required, className = "", options = [], placeholder, ...props }) {
  const id = useId();
  return (
    <Field label={label} error={error} hint={hint} required={required} className={className} htmlFor={id}>
      <div className="relative">
        <select id={id} aria-invalid={Boolean(error)} className={`${base} ${state(error)} h-11 appearance-none pr-10`} {...props}>
          {placeholder != null && <option value="">{placeholder}</option>}
          {options.map((o) => {
            const { value, label } = typeof o === "string" ? { value: o, label: o } : o;
            return (
              <option key={value} value={value}>
                {label}
              </option>
            );
          })}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
      </div>
    </Field>
  );
}

export function Textarea({ label, error, hint, required, className = "", rows = 4, ...props }) {
  const id = useId();
  return (
    <Field label={label} error={error} hint={hint} required={required} className={className} htmlFor={id}>
      <textarea id={id} rows={rows} aria-invalid={Boolean(error)} className={`${base} ${state(error)} resize-y py-3`} {...props} />
    </Field>
  );
}

export function Checkbox({ label, error, className = "", ...props }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-2.5 text-sm text-charcoal">
        <input id={id} type="checkbox" className="mt-0.5 size-4 shrink-0 cursor-pointer rounded accent-forest" {...props} />
        <span>{label}</span>
      </label>
      {error && <p className="mt-1 text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}

/** Pill-style single or multi selector. */
export function ChipGroup({ options, value, onChange, multiple = false, className = "" }) {
  const selected = (v) => (multiple ? value.includes(v) : value === v);
  const toggle = (v) => onChange(multiple ? (value.includes(v) ? value.filter((x) => x !== v) : [...value, v]) : v);
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {options.map((o) => {
        const { value: v, label } = typeof o === "string" ? { value: o, label: o } : o;
        return (
          <button
            type="button"
            key={v}
            onClick={() => toggle(v)}
            aria-pressed={selected(v)}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
              selected(v) ? "border-forest bg-forest text-white" : "border-line bg-white text-charcoal hover:border-sage hover:bg-sage-lighter"
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
