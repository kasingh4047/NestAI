import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

const ToastContext = createContext(null);

const STYLES = {
  success: { icon: CheckCircle2, className: "border-success/20 text-success" },
  error: { icon: AlertCircle, className: "border-danger/20 text-danger" },
  info: { icon: Info, className: "border-forest/15 text-forest" },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const push = useCallback(
    (type, message, title) => {
      const id = Math.random().toString(36).slice(2);
      setToasts((t) => [...t.slice(-3), { id, type, message, title }]);
      setTimeout(() => dismiss(id), type === "error" ? 6000 : 4000);
    },
    [dismiss],
  );

  const toast = useMemo(
    () => ({
      success: (message, title) => push("success", message, title),
      error: (message, title) => push("error", message, title),
      info: (message, title) => push("info", message, title),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 top-4 z-[100] flex flex-col items-end gap-2 sm:left-auto sm:right-6 sm:top-6" aria-live="polite">
        {toasts.map(({ id, type, message, title }) => {
          const { icon: Icon, className } = STYLES[type];
          return (
            <div key={id} role="status" className={`pointer-events-auto flex w-full max-w-sm animate-slide-up items-start gap-3 rounded-2xl border bg-white p-4 shadow-lift ${className}`}>
              <Icon className="mt-0.5 size-5 shrink-0" />
              <div className="min-w-0 flex-1 text-sm">
                {title && <p className="font-semibold text-charcoal">{title}</p>}
                <p className="text-charcoal/80">{message}</p>
              </div>
              <button onClick={() => dismiss(id)} className="rounded-lg p-1 text-muted hover:bg-beige hover:text-charcoal" aria-label="Dismiss notification">
                <X className="size-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
