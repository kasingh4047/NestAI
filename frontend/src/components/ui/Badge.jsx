const TONES = {
  sage: "bg-sage-light text-forest",
  gold: "bg-gold-light text-[#7d5f2c]",
  neutral: "bg-beige-dark text-charcoal/80",
  success: "bg-success-light text-success",
  danger: "bg-danger-light text-danger",
  warning: "bg-warning-light text-warning",
  forest: "bg-forest text-white",
};

export function Badge({ tone = "sage", className = "", icon: Icon, children }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${TONES[tone]} ${className}`}>
      {Icon && <Icon className="size-3.5" />}
      {children}
    </span>
  );
}

const STATUS_TONES = {
  Draft: "neutral",
  "In Progress": "sage",
  "Design Generated": "gold",
  "Quotation Ready": "success",
  Completed: "forest",
  Issued: "success",
  Active: "success",
  Inactive: "neutral",
};

export function StatusBadge({ status, className = "" }) {
  return (
    <Badge tone={STATUS_TONES[status] || "neutral"} className={className}>
      <span className="size-1.5 rounded-full bg-current opacity-70" />
      {status}
    </Badge>
  );
}

/** Marks prices/data that come from sample data rather than live supplier feeds. */
export function SampleTag({ className = "" }) {
  return (
    <Badge tone="warning" className={className}>
      Sample price
    </Badge>
  );
}
