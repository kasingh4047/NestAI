import { BadgeIndianRupee, Boxes, FileText, FolderKanban, Gauge, Layers, ShieldCheck, Truck, Users } from "lucide-react";
import { AppShell } from "./AppShell";
import { AgentPanel } from "../components/agents/AgentPanel";

export const ADMIN_NAV = [
  { to: "/admin", label: "Admin Dashboard", icon: Gauge, end: true },
  { to: "/admin/customers", label: "Customers", icon: Users },
  { to: "/admin/projects", label: "Projects", icon: FolderKanban },
  { to: "/admin/categories", label: "Material Categories", icon: Layers },
  { to: "/admin/products", label: "Products", icon: Boxes },
  { to: "/admin/suppliers", label: "Suppliers", icon: Truck },
  { to: "/admin/prices", label: "Supplier Prices", icon: BadgeIndianRupee },
  { to: "/admin/quotations", label: "Quotations", icon: FileText },
];

const TITLES = {
  "/admin": "Administrator / Dashboard",
  "/admin/customers": "Administrator / Customers",
  "/admin/projects": "Administrator / Projects",
  "/admin/categories": "Administrator / Material categories",
  "/admin/products": "Administrator / Products",
  "/admin/suppliers": "Administrator / Suppliers",
  "/admin/prices": "Administrator / Supplier prices",
  "/admin/quotations": "Administrator / Quotations",
};

export default function AdminLayout() {
  return (
    <>
      <AppShell
        items={ADMIN_NAV}
        titles={TITLES}
        subtitle="Admin Console"
        roleLabel="Administrator"
        footerNote={
          <div className="mx-2 flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2.5 text-xs text-sage">
            <ShieldCheck className="size-4 text-gold" /> Role-protected area
          </div>
        }
      />
      <AgentPanel audience="admin" />
    </>
  );
}
