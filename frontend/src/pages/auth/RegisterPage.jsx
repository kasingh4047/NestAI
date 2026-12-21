import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Lock, Mail, Phone, UserRound } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Checkbox, Input } from "../../components/ui/FormControls";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { rules, validate } from "../../utils/validation";

const schema = {
  fullName: [rules.required("Full name"), rules.minLength(2, "Full name")],
  email: [rules.required("Email"), rules.email()],
  mobile: [rules.required("Mobile number"), rules.mobile()],
  password: [rules.required("Password"), rules.minLength(8, "Password"), rules.strongPassword()],
  confirmPassword: [rules.required("Confirm password"), rules.matches("password", "Passwords do not match")],
  terms: [rules.checked("Please accept the terms and conditions")],
};

function strength(pw) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) score++;
  return score;
}

export default function RegisterPage() {
  const [values, setValues] = useState({ fullName: "", email: "", mobile: "", password: "", confirmPassword: "", terms: false });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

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
      const { confirmPassword, terms, ...payload } = values;
      await register(payload);
      toast.success("Your NestAI account is ready.", "Welcome to NestAI");
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const score = strength(values.password);
  const meter = ["bg-line", "bg-danger", "bg-warning", "bg-gold", "bg-success"];

  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Create your account</h1>
      <p className="mt-2 text-sm text-muted">Start planning a space you'll love — it takes less than a minute.</p>

      {formError && (
        <div className="mt-6 rounded-2xl border border-danger/20 bg-danger-light px-4 py-3 text-sm font-medium text-danger" role="alert">
          {formError}
        </div>
      )}

      <form onSubmit={onSubmit} noValidate className="mt-7 space-y-4">
        <Input label="Full name" icon={UserRound} placeholder="e.g. Aarav Mehta" autoComplete="name" value={values.fullName} onChange={set("fullName")} error={errors.fullName} required />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Email" type="email" icon={Mail} placeholder="you@example.com" autoComplete="email" value={values.email} onChange={set("email")} error={errors.email} required />
          <Input label="Mobile number" type="tel" icon={Phone} placeholder="98765 43210" autoComplete="tel" value={values.mobile} onChange={set("mobile")} error={errors.mobile} required />
        </div>
        <div>
          <Input label="Password" type="password" icon={Lock} placeholder="At least 8 characters" autoComplete="new-password" value={values.password} onChange={set("password")} error={errors.password} required />
          {values.password && !errors.password && (
            <div className="mt-2 flex gap-1.5" aria-label={`Password strength ${score} of 4`}>
              {[1, 2, 3, 4].map((i) => (
                <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= score ? meter[score] : "bg-line"}`} />
              ))}
            </div>
          )}
        </div>
        <Input label="Confirm password" type="password" icon={Lock} placeholder="Re-enter your password" autoComplete="new-password" value={values.confirmPassword} onChange={set("confirmPassword")} error={errors.confirmPassword} required />
        <Checkbox
          checked={values.terms}
          onChange={set("terms")}
          error={errors.terms}
          label={
            <>
              I agree to the <span className="font-semibold text-forest">Terms & Conditions</span> and <span className="font-semibold text-forest">Privacy Policy</span>.
            </>
          }
        />
        <Button type="submit" size="lg" className="w-full" loading={submitting} iconRight={ArrowRight}>
          Create account
        </Button>
      </form>

      <p className="mt-8 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link to="/login" className="font-semibold text-forest hover:text-gold">
          Sign in
        </Link>
      </p>
    </>
  );
}
