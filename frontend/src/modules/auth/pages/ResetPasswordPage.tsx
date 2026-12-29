import { CheckCircle2, Lock } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, apiFetch } from "@/lib/api";
import { AuthError, AuthHeading, AuthHeroList, AuthShell, authInputClass, authLabelClass } from "../components/AuthShell";

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!token) {
      setError("This reset link is missing a token. Please use the link from your email.");
      return;
    }
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch("/auth/reset-password", {
        method: "POST",
        body: { token, newPassword },
      });
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Account recovery"
      title={<>Almost there.<br /><span className="text-sls-lime">One secure step left.</span></>}
      lede="Choose a new password for your account. Once it is set, any existing sign-in sessions will be signed out — you will sign in again with the new password."
      heroChildren={(
        <AuthHeroList
          items={[
            { title: "Make it memorable", body: "At least 8 characters — a short phrase works well and is harder to guess." },
            { title: "One-time link", body: "This reset link stops working once your new password is set." },
            { title: "Other sessions sign out", body: "For safety, every other signed-in session is ended when you reset." },
          ]}
        />
      )}
    >
      {done ? (
        <div>
          <AuthHeading title="Password reset">All done</AuthHeading>
          <p className="mt-4 flex gap-3 rounded-[12px] border border-sls-lime/70 bg-sls-lime/[0.15] px-4 py-3.5 text-sm leading-relaxed text-black">
            <CheckCircle2 className="mt-[1px] size-5 shrink-0 text-black" aria-hidden="true" />
            <span>Your password has been reset. You can now sign in with your new password.</span>
          </p>
          <Link
            to="/login"
            className="mt-[18px] block w-fit text-[13.5px] text-muted-foreground transition-colors hover:text-black hover:underline"
          >
            Go to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate>
          <AuthHeading title="Set a new password">
            Choose a new password for your account.
          </AuthHeading>

          <div className="mt-5">
            <label htmlFor="newPassword" className={authLabelClass}>
              New password
            </label>
            <div className="relative">
              <Lock aria-hidden="true" className="pointer-events-none absolute left-[13px] top-1/2 size-[17px] -translate-y-1/2 text-[#8a8a8a]" />
              <Input
                id="newPassword"
                type="password"
                autoComplete="new-password"
                autoFocus
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={8}
                required
                placeholder="At least 8 characters"
                className={`${authInputClass} pl-[41px]`}
              />
            </div>
          </div>

          <div className="mt-4">
            <label htmlFor="confirmPassword" className={authLabelClass}>
              Confirm new password
            </label>
            <div className="relative">
              <Lock aria-hidden="true" className="pointer-events-none absolute left-[13px] top-1/2 size-[17px] -translate-y-1/2 text-[#8a8a8a]" />
              <Input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                minLength={8}
                required
                placeholder="Repeat the new password"
                className={`${authInputClass} pl-[41px]`}
              />
            </div>
            <p className="mt-2 text-[12.5px] text-muted-foreground">
              Use at least 8 characters.
            </p>
          </div>

          <AuthError>{error}</AuthError>

          <Button
            type="submit"
            disabled={submitting}
            className="mt-5 h-12 w-full rounded-full bg-sls-lime text-black hover:bg-sls-lime-hover text-[15px] font-bold uppercase tracking-[0.06em] active:translate-y-px"
          >
            {submitting ? "Resetting…" : "Reset password"}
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