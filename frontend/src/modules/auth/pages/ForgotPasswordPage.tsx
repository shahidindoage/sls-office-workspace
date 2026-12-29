import { MailCheck, User } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api";
import { AuthError, AuthHeading, AuthHeroList, AuthShell, authInputClass, authLabelClass } from "../components/AuthShell";

export function ForgotPasswordPage() {
  const [loginId, setLoginId] = useState("");
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch("/auth/forgot-password", {
        method: "POST",
        body: { loginId: loginId.trim() },
      });
      setSent(true);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Account recovery"
      title={<>Forgot password?<br /><span className="text-sls-lime">Reset it in minutes.</span></>}
      lede="Enter your login ID. We will email you a secure, one-time reset link."
      heroChildren={(
        <AuthHeroList
          items={[
            { title: "One-time link", body: "Your reset link works once only." },
            { title: "No account? No problem", body: "You will see the same confirmation either way." },
            { title: "Sessions sign out", body: "Other sessions end automatically when you reset." },
          ]}
        />
      )}
    >
      {sent ? (
        <div>
          <AuthHeading title="Check your email">Reset link sent</AuthHeading>
          <p className="mt-4 flex gap-3 rounded-[12px] border border-sls-lime/70 bg-sls-lime/[0.15] px-4 py-3.5 text-sm leading-relaxed text-black">
            <MailCheck className="mt-[1px] size-5 shrink-0 text-black" aria-hidden="true" />
            <span>
              If an account exists for that login ID, a reset link has been sent to its email.
            </span>
          </p>
          <Link
            to="/login"
            className="mt-[18px] block w-fit text-[13.5px] text-muted-foreground transition-colors hover:text-black hover:underline"
          >
            Back to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate>
          <AuthHeading title="Forgot password">
            Tell us your login ID and we will send you a reset link.
          </AuthHeading>

          <div className="mt-5">
            <label htmlFor="loginId" className={authLabelClass}>
              Login ID
            </label>
            <div className="relative">
              <User
                aria-hidden="true"
                className="pointer-events-none absolute left-[13px] top-1/2 size-[17px] -translate-y-1/2 text-[#8a8a8a]"
              />
              <Input
                id="loginId"
                name="loginId"
                autoComplete="username"
                autoFocus
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                placeholder="Your login ID"
                required
                className={`${authInputClass} pl-[41px]`}
              />
            </div>
          </div>

          <AuthError>{error}</AuthError>

          <Button
            type="submit"
            disabled={submitting}
            className="mt-5 h-12 w-full rounded-full bg-sls-lime text-black hover:bg-sls-lime-hover text-[15px] font-bold uppercase tracking-[0.06em] active:translate-y-px"
          >
            {submitting ? "Sending…" : "Send reset link"}
          </Button>

          <Link
            to="/login"
            className="mx-auto mt-[18px] block w-fit text-center text-[13.5px] text-muted-foreground transition-colors hover:text-black hover:underline"
          >
            Back to sign in
          </Link>
        </form>
      )}
    </AuthShell>
  );
}