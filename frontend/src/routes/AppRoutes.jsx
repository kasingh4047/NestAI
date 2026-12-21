import { Navigate, Route, Routes } from "react-router-dom";
import AuthLayout from "../layouts/AuthLayout";
import CustomerLayout from "../layouts/CustomerLayout";
import AdminLayout from "../layouts/AdminLayout";
import { GuestRoute, ProtectedRoute } from "./ProtectedRoute";
import LoginPage from "../pages/auth/LoginPage";
import RegisterPage from "../pages/auth/RegisterPage";
import ForgotPasswordPage from "../pages/auth/ForgotPasswordPage";
import DashboardPage from "../pages/customer/DashboardPage";
import ProjectsPage from "../pages/customer/ProjectsPage";
import ProjectFormPage from "../pages/customer/ProjectFormPage";
import ProjectDetailsPage from "../pages/customer/ProjectDetailsPage";
import DesignStudioPage from "../pages/customer/DesignStudioPage";
import MarketplacePage from "../pages/customer/MarketplacePage";
import NearbySuppliersPage from "../pages/customer/NearbySuppliersPage";
import ShopOnlinePage from "../pages/customer/ShopOnlinePage";
import BudgetPage from "../pages/customer/BudgetPage";
import AdminDashboardPage from "../pages/admin/AdminDashboardPage";
import CustomersPage from "../pages/admin/CustomersPage";
import ComingSoonPage from "../pages/ComingSoonPage";
import NotFoundPage from "../pages/NotFoundPage";

/** Modules scheduled for later phases: navigable now, built after milestone approval. */
const UPCOMING_CUSTOMER = [
  {
    path: "profile",
    title: "My Profile",
    phase: "Phase 2",
    description: "Manage your personal details, address and account security.",
    features: ["Edit name, mobile number and city", "Change password", "Notification preferences", "Saved favourite designs"],
    links: [{ to: "/dashboard", label: "Back to dashboard" }],
  },
];

const UPCOMING_ADMIN = [
  { path: "projects", title: "Projects", phase: "Phase 8", description: "Oversee all customer projects.", features: ["Project list across customers", "Status overview", "Drill into rooms, designs and budgets"] },
  { path: "categories", title: "Material Categories", phase: "Phase 5", description: "Maintain the category tree used by the marketplace.", features: ["Add and rename categories", "Activate or deactivate categories", "Category ordering"] },
  { path: "products", title: "Products", phase: "Phase 5", description: "Full product management with images and specifications.", features: ["Edit products and specifications", "Upload product images", "Bulk import"] },
  { path: "suppliers", title: "Suppliers", phase: "Phase 5", description: "Supplier records and contacts.", features: ["Add and update suppliers", "Address, city, state and PIN code", "Activate or deactivate suppliers", "Supplier self-service price updates"] },
  { path: "prices", title: "Supplier Prices", phase: "Phase 6", description: "Prices, stock and delivery terms per supplier product.", features: ["Unit price, stock, minimum order quantity", "Delivery charges and lead times", "Stale price review queue"] },
  { path: "quotations", title: "Quotations", phase: "Phase 8", description: "All quotation records.", features: ["Search by reference or customer", "View and download PDFs", "Quotation status tracking"] },
].map((p) => ({ ...p, links: [{ to: "/admin", label: "Back to admin dashboard" }] }));

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />

      <Route element={<GuestRoute />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute role="CUSTOMER" />}>
        <Route element={<CustomerLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/projects/new" element={<ProjectFormPage />} />
          <Route path="/projects/:id" element={<ProjectDetailsPage />} />
          <Route path="/projects/:id/edit" element={<ProjectFormPage />} />
          <Route path="/design-studio" element={<DesignStudioPage />} />
          <Route path="/marketplace" element={<MarketplacePage />} />
          <Route path="/nearby" element={<NearbySuppliersPage />} />
          <Route path="/shop-online" element={<ShopOnlinePage />} />
          <Route path="/budget" element={<BudgetPage />} />
          {UPCOMING_CUSTOMER.map(({ path, ...props }) => (
            <Route key={path} path={`/${path}`} element={<ComingSoonPage {...props} />} />
          ))}
        </Route>
      </Route>

      <Route element={<ProtectedRoute role="ADMIN" />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminDashboardPage />} />
          <Route path="customers" element={<CustomersPage />} />
          {UPCOMING_ADMIN.map(({ path, ...props }) => (
            <Route key={path} path={path} element={<ComingSoonPage {...props} />} />
          ))}
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
