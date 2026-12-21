import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Spinner } from "../components/ui/Feedback";

/** Requires a signed-in user with the given role; customers can never reach admin pages and vice versa. */
export function ProtectedRoute({ role }) {
  const { user, checking } = useAuth();
  const location = useLocation();
  if (checking) return <Spinner label="Checking your session…" className="min-h-screen" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (role && user.role !== role) return <Navigate to={homeFor(user)} replace />;
  return <Outlet />;
}

/** Signed-in users visiting /login etc. go to their home page. */
export function GuestRoute() {
  const { user, checking } = useAuth();
  if (checking) return <Spinner label="Checking your session…" className="min-h-screen" />;
  return user ? <Navigate to={homeFor(user)} replace /> : <Outlet />;
}

export const homeFor = (user) => (user?.role === "ADMIN" ? "/admin" : "/dashboard");
