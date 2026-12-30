import { KeyRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { AuthError, AuthSuccess, authLabelClass } from "../components/AuthShell";

const inputClass = "h-11 rounded-full border-black/15 bg-secondary/60 px-[13px] text-[14px] shadow-none focus-visible:bg-white focus-visible:ring-sls-lime";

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
    <div className="mx-auto flex w-full max-w-md flex-col">
      <div>
        <span aria-hidden="true" className="mb-3 block h-[3px] w-[42px] bg-sls-lime" />
        <h1 className="text-[31px] font-semibold leading-tight tracking-[-0.012em]">Change password</h1>
        <p className="mt-[7px] text-[14.5px] text-muted-foreground">
          {user?.mustChangePassword
            ? "You must change your password before continuing."
            : "Update your password. Other active sessions will be signed out."}
        </p>
      </div>

      <section className="mt-6 rounded-[14px] border border-black/10 bg-card p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-3">
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-black text-sls-lime">
            <KeyRound className="size-4" />
          </span>
          <p className="text-[15px] font-semibold leading-snug">Secure your account</p>
        </div>

        <form onSubmit={onSubmit} noValidate className="flex flex-col">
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
              className={inputClass}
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
              className={inputClass}
            />
            <p className="mt-1.5 text-[12.5px] text-muted-foreground">At least 8 characters.</p>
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
              className={inputClass}
            />
          </div>

          <AuthError>{error}</AuthError>
          {success && !user?.mustChangePassword ? <AuthSuccess>Password changed.</AuthSuccess> : null}

          <Button
            type="submit"
            disabled={submitting}
            className="mt-5 h-11 w-full rounded-full bg-black text-[14.5px] font-semibold text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime active:translate-y-px"
          >
            {submitting ? "Saving…" : "Change password"}
          </Button>
        </form>
      </section>
    </div>
  );
}