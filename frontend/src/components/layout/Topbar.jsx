import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, ChevronDown, LogOut, Menu, UserRound } from "lucide-react";
import { initials, timeAgo } from "../../utils/format";

function useClickOutside(onOutside) {
  const ref = useRef(null);
  useEffect(() => {
    const handler = (e) => ref.current && !ref.current.contains(e.target) && onOutside();
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onOutside]);
  return ref;
}

export function Topbar({ title, user, onMenu, onLogout, notifications = [], profilePath, roleLabel }) {
  const [openMenu, setOpenMenu] = useState(null);
  const close = () => setOpenMenu(null);
  const ref = useClickOutside(close);
  const [read, setRead] = useState(false);
  const unread = read ? 0 : notifications.length;

  return (
    <header className="sticky top-0 z-20 border-b border-line/70 bg-beige/85 backdrop-blur-md">
      <div ref={ref} className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-10">
        <button onClick={onMenu} className="rounded-xl p-2 text-forest hover:bg-white lg:hidden" aria-label="Open menu">
          <Menu className="size-5" />
        </button>
        <p className="truncate text-sm font-semibold text-muted">{title}</p>

        <div className="ml-auto flex items-center gap-2">
          <div className="relative">
            <button
              onClick={() => {
                setOpenMenu(openMenu === "bell" ? null : "bell");
                setRead(true);
              }}
              className="relative grid size-10 place-items-center rounded-xl text-forest hover:bg-white"
              aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`}
              aria-expanded={openMenu === "bell"}
            >
              <Bell className="size-5" />
              {unread > 0 && <span className="absolute right-2 top-2 size-2 rounded-full bg-gold ring-2 ring-beige" />}
            </button>
            {openMenu === "bell" && (
              <div className="absolute right-0 mt-2 w-80 animate-slide-up rounded-2xl border border-line bg-white p-2 shadow-lift">
                <p className="px-3 py-2 text-xs font-bold uppercase tracking-wider text-muted">Notifications</p>
                {notifications.length === 0 ? (
                  <p className="px-3 py-6 text-center text-sm text-muted">You're all caught up.</p>
                ) : (
                  notifications.map((n) => (
                    <Link key={n.id} to={n.to} onClick={close} className="block rounded-xl px-3 py-2.5 hover:bg-beige">
                      <p className="text-sm text-charcoal">{n.text}</p>
                      <p className="mt-0.5 text-xs text-muted">{timeAgo(n.at)}</p>
                    </Link>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="relative">
            <button
              onClick={() => setOpenMenu(openMenu === "user" ? null : "user")}
              className="flex items-center gap-2.5 rounded-xl py-1.5 pl-1.5 pr-2.5 hover:bg-white"
              aria-expanded={openMenu === "user"}
              aria-label="Account menu"
            >
              <span className="grid size-8 place-items-center rounded-lg bg-sage text-xs font-bold text-forest">{initials(user?.fullName)}</span>
              <span className="hidden text-left leading-tight sm:block">
                <span className="block text-sm font-semibold text-forest">{user?.fullName}</span>
                <span className="block text-[11px] text-muted">{roleLabel}</span>
              </span>
              <ChevronDown className="hidden size-4 text-muted sm:block" />
            </button>
            {openMenu === "user" && (
              <div className="absolute right-0 mt-2 w-56 animate-slide-up rounded-2xl border border-line bg-white p-2 shadow-lift">
                <div className="px-3 py-2">
                  <p className="text-sm font-semibold">{user?.fullName}</p>
                  <p className="truncate text-xs text-muted">{user?.email}</p>
                </div>
                {profilePath && (
                  <Link to={profilePath} onClick={close} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm hover:bg-beige">
                    <UserRound className="size-4 text-muted" /> My profile
                  </Link>
                )}
                <button onClick={onLogout} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-danger hover:bg-danger-light">
                  <LogOut className="size-4" /> Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
