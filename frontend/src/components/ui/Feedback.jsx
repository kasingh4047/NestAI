import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { Button } from "./Button";

export function Spinner({ label = "Loading…", className = "" }) {
  return (
    <div className={`flex items-center justify-center gap-3 py-16 text-sm text-muted ${className}`} role="status">
      <Loader2 className="size-5 animate-spin text-forest" />
      {label}
    </div>
  );
}

export function Skeleton({ className = "" }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

export function EmptyState({ icon: Icon, title, message, action, illustration }) {
  return (
    <div className="flex flex-col items-center rounded-3xl border border-dashed border-sage/70 bg-white/60 px-6 py-14 text-center">
      {illustration ||
        (Icon && (
          <span className="grid size-16 place-items-center rounded-3xl bg-sage-light text-forest">
            <Icon className="size-7" />
          </span>
        ))}
      <h3 className="mt-5 text-lg font-bold">{title}</h3>
      {message && <p className="mt-1.5 max-w-md text-sm text-muted">{message}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="flex flex-col items-center rounded-3xl border border-danger/20 bg-danger-light/50 px-6 py-12 text-center">
      <AlertCircle className="size-8 text-danger" />
      <h3 className="mt-3 font-bold text-charcoal">We couldn't load this</h3>
      <p className="mt-1 text-sm text-muted">{error?.message || "Something went wrong."}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-5" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function PageHeader({ title, subtitle, eyebrow, actions }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="mb-1.5 text-xs font-bold uppercase tracking-[0.14em] text-gold">{eyebrow}</p>}
        <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </div>
  );
}
