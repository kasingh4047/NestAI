# NestAI – Frontend (Milestone 1: UI)

React + Vite + Tailwind CSS v4 + React Router + Axios + Lucide.
The Spring Boot backend is built in later phases; until then the app runs on an in-browser mock API.

## Run

Requires Node.js 20.19+ or 22.12+.

```powershell
cd NestAI\frontend
npm install
npm run dev        # http://localhost:5175
npm run build      # production build into dist/
```

Demo accounts (mock mode, also one-click on the login page):

| Role     | Email                | Password  |
|----------|----------------------|-----------|
| Customer | customer@nestai.demo | Demo@123  |
| Admin    | admin@nestai.demo    | Admin@123 |

Mock data persists in the browser's localStorage. **Admin dashboard → Reset demo data** restores it.

## Configuration

Copy `.env.example` to `.env.local` to override. Only non-secret values belong here: anything prefixed
`VITE_` is bundled into browser code. AI keys and database credentials live only in the backend.

| Variable            | Default                 | Purpose                                         |
|---------------------|-------------------------|-------------------------------------------------|
| `VITE_USE_MOCK`     | `true`                  | `false` switches every service to the REST API  |
| `VITE_API_BASE_URL` | `/api/v1`               | Base URL for Axios                              |
| `VITE_BACKEND_URL`  | `http://localhost:8080` | Dev-server proxy target for `/api`              |
| `VITE_DEV_PORT`     | `5175`                  | Dev server port                                 |

## Structure

```text
src/
  components/
    ui/              Button, form controls, Card/StatCard, Badge, Modal/ConfirmDialog,
                     feedback (Spinner, Skeleton, EmptyState, ErrorState, PageHeader), ImageUpload
    layout/          Sidebar, Topbar
    illustrations/   RoomIllustration, ProductImage (placeholder art until real images exist)
    project/         ProjectCard, RoomFormModal
    design/          DesignCard
    product/         ProductDetailsModal (specs + supplier offers)
  layouts/           AuthLayout, AppShell, CustomerLayout, AdminLayout
  pages/
    auth/            Login, Register, ForgotPassword
    customer/        Dashboard, Projects, ProjectForm, ProjectDetails, DesignStudio,
                     Marketplace, Budget, Quotations
    admin/           AdminDashboard
    ComingSoonPage   placeholder for later-phase modules
  routes/            AppRoutes, ProtectedRoute (role-based)
  context/           AuthContext, ToastContext
  services/          apiClient (Axios + JWT), tokenStorage, index.js (mock/real switch)
  mocks/             seed.js (sample data), mockDb.js, mockApi.js   ← mock-only code
  hooks/             useAsync
  utils/             constants, format, validation, budget (paise-based calculation)
```

Pages call `src/services` only. Each service has a real Axios implementation (endpoints under
`/api/v1`) and a mock implementation in `src/mocks/mockApi.js`. `VITE_USE_MOCK` picks one, so
connecting the backend needs no page changes.
