import { Compass } from "lucide-react";
import { Button } from "../components/ui/Button";
import { useAuth } from "../context/AuthContext";
import { homeFor } from "../routes/ProtectedRoute";

export default function NotFoundPage() {
  const { user } = useAuth();
  return (
    <div className="grid min-h-screen place-items-center bg-beige px-6 text-center">
      <div>
        <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-sage-light text-forest">
          <Compass className="size-8" />
        </span>
        <p className="mt-6 text-sm font-bold uppercase tracking-[0.18em] text-gold">404</p>
        <h1 className="mt-2 font-display text-4xl">This room doesn't exist</h1>
        <p className="mt-3 text-muted">The page you're looking for has moved or never existed.</p>
        <Button to={user ? homeFor(user) : "/login"} className="mt-8" size="lg">
          {user ? "Back to dashboard" : "Go to sign in"}
        </Button>
      </div>
    </div>
  );
}
