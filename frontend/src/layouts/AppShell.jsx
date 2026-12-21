import { useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { Sidebar } from "../components/layout/Sidebar";
import { Topbar } from "../components/layout/Topbar";
import { Modal } from "../components/ui/Modal";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { dashboardService } from "../services";
import { useAsync } from "../hooks/useAsync";

/** Shared authenticated shell; CustomerLayout and AdminLayout configure it. */
export function AppShell({ items, titles, subtitle, roleLabel, profilePath, footerNote }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const title = Object.entries(titles)
    .sort((a, b) => b[0].length - a[0].length)
    .find(([prefix]) => pathname.startsWith(prefix))?.[1];

  const handleLogout = () => {
    logout();
    toast.info("You have been signed out.");
    navigate("/login", { replace: true });
  };

  // Customer notifications; refreshed on navigation. Admin console has none yet.
  const { data: notifications } = useAsync(
    () => (user?.role === "CUSTOMER" ? dashboardService.notifications().catch(() => []) : Promise.resolve([])),
    [pathname, user?.id],
  );

  return (
    <div className="flex min-h-screen">
      <Sidebar items={items} open={menuOpen} onClose={() => setMenuOpen(false)} onLogout={handleLogout} onHelp={() => setHelpOpen(true)} subtitle={subtitle} footerNote={footerNote} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar title={title} user={user} roleLabel={roleLabel} onMenu={() => setMenuOpen(true)} onLogout={handleLogout} notifications={notifications || []} profilePath={profilePath} />
        <main className="mx-auto w-full max-w-[1320px] flex-1 animate-fade-in px-4 py-7 sm:px-6 lg:px-10 lg:py-9" key={pathname}>
          <Outlet />
        </main>
        <footer className="px-4 pb-6 text-center text-xs text-muted sm:px-6 lg:px-10">
          © {new Date().getFullYear()} NestAI · AI-generated designs are conceptual visualisations, not construction-accurate plans.
        </footer>
      </div>

      <Modal open={helpOpen} onClose={() => setHelpOpen(false)} title="Help & support" subtitle="We usually reply within one working day.">
        <div className="space-y-3">
          {[
            { icon: Mail, label: "Email", value: "support@nestai.app" },
            { icon: Phone, label: "Phone", value: "+91 80 4000 1234 · Mon–Sat, 9am–7pm" },
            { icon: MessageCircle, label: "Live chat", value: "Available after launch" },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-center gap-4 rounded-2xl bg-beige p-4">
              <span className="grid size-10 place-items-center rounded-xl bg-white text-forest">
                <Icon className="size-5" />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</p>
                <p className="text-sm font-semibold">{value}</p>
              </div>
            </div>
          ))}
          <p className="pt-2 text-xs text-muted">Support contact details are placeholders for this preview build.</p>
        </div>
      </Modal>
    </div>
  );
}
