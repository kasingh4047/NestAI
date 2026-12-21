export function Card({ className = "", children, as: Tag = "div", ...props }) {
  return (
    <Tag className={`rounded-3xl border border-line/80 bg-white shadow-soft ${className}`} {...props}>
      {children}
    </Tag>
  );
}

export function CardHeader({ title, subtitle, action, className = "" }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 ${className}`}>
      <div>
        <h3 className="text-base font-bold text-forest">{title}</h3>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatCard({ label, value, icon: Icon, hint, tone = "sage" }) {
  const tones = {
    sage: "bg-sage-light text-forest",
    gold: "bg-gold-light text-[#8a6a33]",
    forest: "bg-forest text-white",
    beige: "bg-beige-dark text-forest",
  };
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted">{label}</p>
        {Icon && (
          <span className={`grid size-10 place-items-center rounded-2xl ${tones[tone]}`}>
            <Icon className="size-5" />
          </span>
        )}
      </div>
      <p className="mt-2 text-[28px] font-bold leading-tight tracking-tight text-forest">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </Card>
  );
}
