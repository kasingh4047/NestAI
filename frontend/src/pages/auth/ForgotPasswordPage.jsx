import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, MailCheck, Mail } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/FormControls";
import { authService } from "../../services";
import { rules, validate } from "../../utils/validation";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(null);

  const onSubmit = async (e) => {
    e.preventDefault();
    const found = validate({ email }, { email: [rules.required("Registered email"), rules.email()] });
    setError(found.email || "");
    if (found.email) return;
    setSubmitting(true);
    try {
      const res = await authService.forgotPassword(email.trim());
      setSent(res.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (sent) {
    return (
      <div className="text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-sage-light text-forest">
          <MailCheck className="size-8" />
        </span>
        <h1 className="mt-6 text-2xl font-bold">Check your inbox</h1>
        <p className="mt-2 text-sm text-muted">{sent}</p>
        <p className="mt-1 text-sm font-semibold text-forest">{email}</p>
        <p className="mt-6 text-xs text-muted">Didn't get it? Check your spam folder, or try again in a few minutes.</p>
        <div className="mt-8 flex flex-col gap-3">
          <Button to="/login" size="lg">
            Back to sign in
          </Button>
          <Button variant="ghost" onClick={() => setSent(null)}>
            Use a different email
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <Link to="/login" className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-forest">
        <ArrowLeft className="size-4" /> Back to sign in
      </Link>
      <h1 className="text-3xl font-bold tracking-tight">Forgot your password?</h1>
      <p className="mt-2 text-sm text-muted">Enter the email you registered with and we'll send you a link to reset it.</p>
      <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
        <Input
          label="Registered email"
          type="email"
          icon={Mail}
          placeholder="you@example.com"
          autoComplete="email"
          value={email}
          onChange={(e) => (setEmail(e.target.value), setError(""))}
          error={error}
        />
        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          Send reset link
        </Button>
      </form>
    </>
  );
}
