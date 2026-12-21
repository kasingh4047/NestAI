export function LogoMark({ className = "size-9" }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#263B32" />
      <path d="M14 34 32 18l18 16v14a2 2 0 0 1-2 2H16a2 2 0 0 1-2-2Z" fill="none" stroke="#C5A46D" strokeWidth="4" strokeLinejoin="round" />
      <circle cx="32" cy="38" r="5" fill="#A9B9A5" />
    </svg>
  );
}

export function Logo({ light = false, subtitle = "Interior Studio" }) {
  return (
    <div className="flex items-center gap-3">
      <LogoMark className={`size-10 ${light ? "ring-1 ring-white/15 rounded-2xl" : ""}`} />
      <div className="leading-tight">
        <p className={`text-xl font-bold tracking-tight ${light ? "text-white" : "text-forest"}`}>NestAI</p>
        {subtitle && <p className={`text-[10px] font-bold uppercase tracking-[0.18em] ${light ? "text-sage" : "text-muted"}`}>{subtitle}</p>}
      </div>
    </div>
  );
}
