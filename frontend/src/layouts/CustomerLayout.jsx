import { Calculator, FolderKanban, LayoutDashboard, MapPin, ShoppingBag, ShoppingCart, Sparkles, UserRound } from "lucide-react";
import { AppShell } from "./AppShell";
import { AgentPanel } from "../components/agents/AgentPanel";

export const CUSTOMER_NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/projects", label: "My Projects", icon: FolderKanban },
  { to: "/design-studio", label: "AI Design Studio", icon: Sparkles },
  { to: "/marketplace", label: "Material Marketplace", icon: ShoppingBag },
  { to: "/nearby", label: "Materials Near Me", icon: MapPin },
  { to: "/shop-online", label: "Shop Online", icon: ShoppingCart },
  { to: "/budget", label: "Budget Estimator", icon: Calculator },
  { to: "/profile", label: "My Profile", icon: UserRound },
];

const TITLES = {
  "/dashboard": "Dashboard",
  "/projects": "My Projects",
  "/projects/new": "My Projects / New project",
  "/design-studio": "AI Design Studio",
  "/marketplace": "Material Marketplace",
  "/nearby": "Materials Near Me",
  "/shop-online": "Shop Online",
  "/budget": "Budget Estimator",
  "/profile": "My Profile",
};

export default function CustomerLayout() {
  return (
    <>
      <AppShell items={CUSTOMER_NAV} titles={TITLES} subtitle="Interior Studio" roleLabel="Customer" profilePath="/profile" />
      <AgentPanel audience="customer" />
    </>
  );
}
