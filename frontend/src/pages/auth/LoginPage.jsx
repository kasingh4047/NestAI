import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Lock, Mail, ShieldCheck, UserRound } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Checkbox, Input } from "../../components/ui/FormControls";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { homeFor } from "../../routes/ProtectedRoute";
import { USE_MOCK } from "../../services";
import { rules, validate } from "../../utils/validation";

const schema = {
  email: [rules.required("Email address"), rules.email()],
  password: [rules.required("Password")],
};

const DEMO_ACCOUNTS = [
  { label: "Customer demo", icon: UserRound, email: "customer@nestai.demo", password: "Demo@123" },
  { label: "Admin demo", icon: ShieldCheck, email: "admin@nestai.demo", password: "Admin@123" },
];

export default function LoginPage() {
  const [values, setValues] = useState({ email: "", password: "", remember: true });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const set = (field) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((er) => ({ ...er, [field]: undefined }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const found = validate(values, schema);
    setErrors(found);
    setFormError("");
    if (Object.keys(found).length) return;
    setSubmitting(true);
    try {
      const user = await login({ email: values.email, password: values.password }, values.remember);
      toast.success(`Welcome back, ${user.fullName.split(" ")[0]}!`);
      const from = location.state?.from;
      const allowed = from && (user.role === "ADMIN" ? from.startsWith("/admin") : !from.startsWith("/admin"));
      navigate(allowed ? from : homeFor(user), { replace: true });
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight sm:text-[34px]">Welcome back</h1>
      <p className="mt-2 text-sm text-muted">Sign in to continue your design journey.</p>

      {formError && (
        <div className="mt-6 rounded-2xl border border-danger/20 bg-danger-light px-4 py-3 text-sm font-medium text-danger" role="alert">
          {formError}
        </div>
      )}

      <form onSubmit={onSubmit} noValidate className="mt-7 space-y-5">
        <Input label="Email address" type="email" icon={Mail} placeholder="you@example.com" autoComplete="email" value={values.email} onChange={set("email")} error={errors.email} />
        <Input label="Password" type="password" icon={Lock} placeholder="Enter your password" autoComplete="current-password" value={values.password} onChange={set("password")} error={errors.password} />
        <div className="flex items-center justify-between">
          <Checkbox label="Remember me" checked={values.remember} onChange={set("remember")} />
          <Link to="/forgot-password" className="text-sm font-semibold text-forest hover:text-gold">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={submitting} iconRight={ArrowRight}>
          Sign in
        </Button>
      </form>

      <div className="my-7 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
        <span className="h-px flex-1 bg-line" /> Or continue with <span className="h-px flex-1 bg-line" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {["Google", "Apple"].map((provider) => (
          <Button key={provider} variant="secondary" type="button" onClick={() => toast.info(`${provider} sign-in will be available in a later release.`, "Coming soon")}>
            {provider}
            <span className="rounded-full bg-beige px-2 py-0.5 text-[10px] font-bold text-muted">Soon</span>
          </Button>
        ))}
      </div>

      <p className="mt-8 text-center text-sm text-muted">
        New to NestAI?{" "}
        <Link to="/register" className="font-semibold text-forest hover:text-gold">
          Create an account
        </Link>
      </p>

      {USE_MOCK && (
        <div className="mt-8 rounded-2xl border border-gold/30 bg-gold-light/60 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-[#7d5f2c]">Demo mode · sample accounts</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {DEMO_ACCOUNTS.map(({ label, icon: Icon, email, password }) => (
              <button
                key={email}
                type="button"
                onClick={() => setValues((v) => ({ ...v, email, password }))}
                className="flex items-center gap-2.5 rounded-xl bg-white px-3 py-2.5 text-left text-xs hover:ring-2 hover:ring-gold/40"
              >
                <Icon className="size-4 shrink-0 text-forest" />
                <span>
                  <span className="block font-semibold text-forest">{label}</span>
                  <span className="text-muted">{email}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
