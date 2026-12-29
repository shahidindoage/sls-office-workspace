import { KeyRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { AuthError, AuthSuccess, authInputClass, authLabelClass } from "../components/AuthShell";

export function ChangePasswordPage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch("/auth/change-password", {
        method: "POST",
        body: { currentPassword, newPassword },
      });
      await refreshUser();
      setSuccess(true);
      setCurrentPassword("");
      setNewPassword("");
      setConfirm("");
      // If this was a forced change, take the user home.
      if (user?.mustChangePassword) {
        navigate("/", { replace: true });
      }
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-md items-center justify-center">
      <section className="w-full rounded-[14px] border border-border bg-card p-5 sm:p-6">
        <div className="mb-4 flex items-start gap-3">
          <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-sls-lime/25 text-black">
            <KeyRound className="size-4" />
          </span>
          <div className="min-w-0">
            <h1 className="text-[21px] font-bold leading-tight">Change password</h1>
            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
              {user?.mustChangePassword
                ? "You must change your password before continuing."
                : "Update your password. Other active sessions will be signed out."}
            </p>
          </div>
        </div>

        <form onSubmit={onSubmit} noValidate className="flex flex-col">
          <span aria-hidden="true" className="mb-4 block h-[3px] w-[42px] bg-sls-lime" />
          <div>
            <label htmlFor="currentPassword" className={authLabelClass}>
              Current password
            </label>
            <Input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className={authInputClass}
            />
          </div>
          <div className="mt-4">
            <label htmlFor="newPassword" className={authLabelClass}>
              New password
            </label>
            <Input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={8}
              required
              placeholder="At least 8 characters"
              className={authInputClass}
            />
          </div>
          <div className="mt-4">
            <label htmlFor="confirmPassword" className={authLabelClass}>
              Confirm new password
            </label>
            <Input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              minLength={8}
              required
              placeholder="Repeat the new password"
              className={authInputClass}
            />
          </div>

          <AuthError>{error}</AuthError>
          {success && !user?.mustChangePassword ? <AuthSuccess>Password changed.</AuthSuccess> : null}

          <Button
            type="submit"
            disabled={submitting}
            className="mt-5 h-11 w-full rounded-full bg-sls-lime text-black hover:bg-sls-lime-hover text-[14.5px] font-bold uppercase tracking-[0.06em] active:translate-y-px"
          >
            {submitting ? "Saving…" : "Change password"}
          </Button>
        </form>
      </section>
    </div>
  );
}