import { NavLink } from "react-router-dom";
import { LifeBuoy, LogOut, X } from "lucide-react";
import { Logo } from "../Logo";

export function Sidebar({ items, open, onClose, onLogout, onHelp, subtitle, footerNote }) {
  return (
    <>
      {/* Mobile backdrop */}
      <div className={`fixed inset-0 z-30 bg-forest-dark/40 transition-opacity lg:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`} onClick={onClose} />
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[272px] flex-col bg-forest px-4 pb-5 pt-6 text-white transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-label="Main navigation"
      >
        <div className="flex items-center justify-between px-2">
          <Logo light subtitle={subtitle} />
          <button onClick={onClose} className="rounded-lg p-1.5 text-sage hover:bg-white/10 lg:hidden" aria-label="Close menu">
            <X className="size-5" />
          </button>
        </div>

        <nav className="mt-9 flex-1 space-y-1 overflow-y-auto">
          {items.map(({ to, label, icon: Icon, end, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onClose}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive ? "bg-forest-soft text-white shadow-inner" : "text-white/75 hover:bg-white/5 hover:text-white"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className={`size-[18px] ${isActive ? "text-gold" : "text-sage/80 group-hover:text-sage"}`} />
                  <span className="flex-1">{label}</span>
                  {badge && <span className="rounded-full bg-gold/20 px-2 py-0.5 text-[10px] font-bold text-gold">{badge}</span>}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {footerNote}
        <div className="mt-4 space-y-1 border-t border-white/10 pt-4">
          <button onClick={onHelp} className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2 text-sm text-white/75 hover:bg-white/5 hover:text-white">
            <LifeBuoy className="size-[18px] text-sage/80" />
            Help & support
          </button>
          <button onClick={onLogout} className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2 text-sm text-white/75 hover:bg-white/5 hover:text-white">
            <LogOut className="size-[18px] text-sage/80" />
            Sign out
          </button>
        </div>
      </aside>
    </>
  );
}
