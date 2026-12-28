import { Clock } from "lucide-react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { AuthHeading, AuthHeroList, AuthShell } from "../components/AuthShell";

export function SessionExpiredPage() {
  const navigate = useNavigate();

  return (
    <AuthShell
      eyebrow="Session"
      title={<>Your session<br /><em className="font-normal italic">has ended.</em></>}
      lede="For your security, sessions sign out after a period of inactivity. Your work is saved — simply sign in again to continue where you left off."
      heroChildren={(
        <AuthHeroList
          items={[
            { title: "Your work is safe", body: "Anything you saved before signing out is exactly as you left it." },
            { title: "One quick sign-in", body: "Sign in again and pick up right where you left off." },
            { title: "Still locked out?", body: "Use “Forgot password” on the sign-in page to reset your password." },
          ]}
        />
      )}
    >
      <div>
        <span
          aria-hidden="true"
          className="mb-5 grid size-11 place-items-center rounded-full border border-sls-brass/40 bg-sls-brass/10 text-sls-brass"
        >
          <Clock className="size-5" />
        </span>
        <AuthHeading title="Session expired">
          You have been signed out because your session expired or you were inactive for too long.
        </AuthHeading>
        <Button
          onClick={() => navigate("/login")}
          className="mt-6 h-12 w-full rounded-[10px] text-[15px] font-semibold tracking-[0.01em] active:translate-y-px"
        >
          Sign in again
        </Button>
      </div>
    </AuthShell>
  );
}