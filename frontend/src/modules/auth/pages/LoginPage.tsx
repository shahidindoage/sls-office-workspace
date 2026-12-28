import { AlertTriangle, Eye, EyeOff, Lock, User } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api";
import { useAuth, type UserType } from "@/lib/auth";
import { APP_TIMEZONE } from "@/lib/date";
import { cn } from "@/lib/utils";

/**
 * Sign-in page — split layout ported from design/login.html:
 * dark green hero (brand story, feature list, live IST clock) on the left,
 * ivory form panel on the right. Form behaviour is unchanged from the old
 * page: same login call, same error handling, same redirects.
 *
 * Notes vs the design file:
 * - The "Keep me signed in" checkbox is omitted — the session cookie is
 *   server-side with idle + absolute expiry (Module 1.1), so there is no
 *   remember-me option to send.
 * - Privacy / Terms footer links are omitted for the same reason: no pages.
 * - The hero photo uses the same Unsplash URL + fallback as the design;
 *   the green gradient remains if the image cannot load.
 */

const HERO_IMAGES = [
  "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?q=80&w=1800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1431540015161-0bf868a2d407?q=80&w=1800&auto=format&fit=crop",
];

const ROLE_SUBTEXT: Record<UserType, string> = {
  STAFF: "Use your SLS Workspace account to continue.",
  CLIENT: "Sign in to the client portal to exchange documents and track your work.",
};

const FEATURES = [
  {
    num: "01",
    title: "Plan & track every engagement",
    body: "Daily work planning and firm-wide time tracking, in one place.",
  },
  {
    num: "02",
    title: "Never miss a due date",
    body: "Individual and recurring compliance work, tracked on a single calendar.",
  },
  {
    num: "03",
    title: "Bring clients into the loop",
    body: "Onboarding, portals and secure document exchange.",
  },
] as const;

const clockTimeFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: APP_TIMEZONE,
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
const clockDateFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: APP_TIMEZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** Live IST clock for the hero footer (updates every second). */
function HeroClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="mt-8 hidden items-baseline gap-4 border-t border-sls-cream/20 pt-5 motion-safe:animate-[sls-rise_0.8s_cubic-bezier(0.22,0.61,0.36,1)_0.58s_both] lg:flex">
      <span className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-sls-cream/60">
        Local time · IST
      </span>
      <span className="text-xl font-semibold tabular-nums tracking-wide text-sls-cream">
        {clockTimeFormatter.format(now)} IST
      </span>
      <span className="ml-auto text-[12.5px] text-sls-cream/70">
        {clockDateFormatter.format(now)}
      </span>
    </div>
  );
}

const riseStyle = (delay: string) =>
  ({ "--sls-delay": delay }) as React.CSSProperties;

const riseClass =
  "motion-safe:animate-[sls-rise_0.8s_cubic-bezier(0.22,0.61,0.36,1)_var(--sls-delay,0s)_both]";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/";
  const loginIdRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<UserType>("STAFF");
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [heroSrcIndex, setHeroSrcIndex] = useState(0);
  const [heroFailed, setHeroFailed] = useState(false);

  useEffect(() => {
    loginIdRef.current?.focus();
  }, []);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login({ loginId: loginId.trim(), password, mode });
      if (user.mustChangePassword) {
        navigate("/change-password", { replace: true });
      } else {
        navigate(from, { replace: true });
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Sign-in failed. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const updateCapsLock = (e: KeyboardEvent<HTMLInputElement>) => {
    setCapsLock(e.getModifierState?.("CapsLock") ?? false);
  };

  const featureDelay = (index: number) => (0.34 + index * 0.08).toFixed(2) + "s";

  return (
    <div className="no-scrollbar grid h-dvh overflow-y-auto bg-background [grid-auto-rows:max-content] lg:grid-cols-[minmax(480px,1.06fr)_minmax(420px,0.94fr)] lg:grid-rows-1 lg:overflow-hidden">
      <section
        aria-label="About SLS Office Workspace"
        className="no-scrollbar relative isolate overflow-hidden bg-[linear-gradient(160deg,#14382B_0%,#0B2118_55%,#071710_100%)] text-sls-cream lg:overflow-y-auto"
      >
        <div className="relative flex min-h-full flex-col p-7 sm:p-10 lg:p-[52px]">
      {!heroFailed ? (
          <img
            src={HERO_IMAGES[heroSrcIndex]}
            alt="Contemporary office architecture"
            onError={() => {
              if (heroSrcIndex < HERO_IMAGES.length - 1) {
                setHeroSrcIndex((i) => i + 1);
              } else {
                setHeroFailed(true);
              }
            }}
            loading="eager"
            className="absolute inset-0 h-full w-full object-cover brightness-[0.92] saturate-[0.8] contrast-[1.03] motion-safe:animate-[sls-hero-zoom_1.8s_cubic-bezier(0.22,0.61,0.36,1)_both]"
          />
        ) : null}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(900px_520px_at_88%_-6%,rgba(169,133,72,0.16),transparent_62%),linear-gradient(198deg,rgba(11,29,21,0.34)_0%,rgba(11,29,21,0.52)_52%,rgba(7,20,14,0.9)_100%)]"
        />
        <div aria-hidden="true" className="sls-grain absolute inset-0 opacity-[0.08]" />

        <div className="relative flex flex-1 flex-col">
          <div className={cn("flex items-center gap-3", riseClass)} style={riseStyle("0.05s")}>
            <span
              aria-hidden="true"
              className="grid size-[37px] shrink-0 place-items-center rounded-full border border-sls-cream/50 text-[11px] font-semibold tracking-[0.09em] text-sls-cream"
            >
              SLS
            </span>
            <span className="text-[15px] font-semibold tracking-[0.01em]">Office Workspace</span>
          </div>

          <div className="mt-6 max-w-[560px] lg:mt-16">
            <p
              className={cn(
                "m-0 text-[11px] font-semibold uppercase tracking-[0.2em] text-sls-brass-bright",
                riseClass,
              )}
              style={riseStyle("0.12s")}
            >
              SLS · Chartered Accountants
            </p>
            <h1
              className={cn(
                "mt-4 font-serif text-4xl leading-[1.06] font-medium tracking-[-0.012em] text-[#F4F1E8] sm:text-[51px]",
                riseClass,
              )}
              style={riseStyle("0.18s")}
            >
              Your practice,
              <br />
              <em className="font-normal italic">in perfect order.</em>
            </h1>
            <p
              className={cn(
                "mt-4 max-w-[46ch] text-[15.5px] leading-relaxed text-sls-cream/80",
                riseClass,
              )}
              style={riseStyle("0.26s")}
            >
              One workspace for engagements, compliance, clients and billing — from first
              onboarding to final collection.
            </p>
          </div>

          <ul className="mt-10 hidden list-none gap-0 p-0 lg:mt-14 lg:block">
            {FEATURES.map((feature, index) => (
              <li
                key={feature.num}
                className={cn(
                  "flex items-baseline gap-[18px] border-t border-sls-cream/15 py-[15px] last:border-b",
                  riseClass,
                )}
                style={riseStyle(featureDelay(index))}
              >
                <span
                  aria-hidden="true"
                  className="w-[26px] shrink-0 font-serif text-[15px] text-sls-brass-bright italic"
                >
                  {feature.num}
                </span>
                <span>
                  <span className="block text-[15px] font-semibold text-[#F4F1E8]">
                    {feature.title}
                  </span>
                  <span className="mt-[3px] block text-[13.5px] leading-relaxed text-sls-cream/70">
                    {feature.body}
                  </span>
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-auto pt-8">
            <HeroClock />
          </div>
        </div>
      </div>
      </section>

      <section className="no-scrollbar relative flex flex-col border-l-0 bg-background lg:overflow-y-auto lg:border-l lg:border-foreground/[0.08]">
        <div className="relative grid flex-1 place-items-center px-6 py-12 sm:px-10 lg:px-16">
          <span aria-hidden="true" className="absolute left-6 top-5 hidden text-[15px] text-[#C9C3B2] lg:block">
            +
          </span>
          <span aria-hidden="true" className="absolute bottom-5 right-6 hidden text-[15px] text-[#C9C3B2] lg:block">
            +
          </span>

          <form
            onSubmit={onSubmit}
            autoComplete="on"
            className="w-full max-w-[396px] motion-safe:animate-[sls-rise_0.7s_cubic-bezier(0.22,0.61,0.36,1)_0.12s_both]"
          >
            <span aria-hidden="true" className="mb-5 block h-[3px] w-[42px] bg-sls-brass" />
            <h2 className="m-0 font-serif text-[27px] font-semibold tracking-[-0.01em]">
              Sign in
            </h2>
            <p aria-live="polite" className="mt-2 min-h-11 text-sm leading-relaxed text-muted-foreground">
              {ROLE_SUBTEXT[mode]}
            </p>

            <div
              role="group"
              aria-label="Account type"
              className="mt-5 grid grid-cols-2 gap-1 rounded-[11px] border border-border bg-[#ECE8DC] p-1"
            >
              {(["STAFF", "CLIENT"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={mode === tab}
                  onClick={() => setMode(tab)}
                  className={cn(
                    "rounded-lg py-2 text-[13.5px] font-semibold transition-all",
                    mode === tab
                      ? "bg-foreground text-sls-cream shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab === "STAFF" ? "Staff" : "Client"}
                </button>
              ))}
            </div>

            <div className="mt-4">
              <label
                htmlFor="loginId"
                className="mb-[7px] block text-[11.5px] font-semibold uppercase tracking-[0.11em] text-[#57534A]"
              >
                Login ID
              </label>
              <div className="relative">
                <User
                  aria-hidden="true"
                  className="pointer-events-none absolute left-[13px] top-1/2 size-[17px] -translate-y-1/2 text-[#8B857A]"
                />
                <Input
                  ref={loginIdRef}
                  id="loginId"
                  name="loginId"
                  autoComplete="username"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder={mode === "STAFF" ? "e.g. partner" : "e.g. client1"}
                  required
                  className="h-12 rounded-[10px] border-border bg-card pl-[41px] text-[15px] shadow-none focus-visible:ring-sls-green"
                />
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="password"
                className="mb-[7px] block text-[11.5px] font-semibold uppercase tracking-[0.11em] text-[#57534A]"
              >
                Password
              </label>
              <div className="relative">
                <Lock
                  aria-hidden="true"
                  className="pointer-events-none absolute left-[13px] top-1/2 size-[17px] -translate-y-1/2 text-[#8B857A]"
                />
                <Input
                  id="password"
                  name="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={updateCapsLock}
                  onKeyUp={updateCapsLock}
                  onBlur={() => setCapsLock(false)}
                  type={showPassword ? "text" : "password"}
                  required
                  className="h-12 rounded-[10px] border-border bg-card pl-[41px] pr-11 text-[15px] shadow-none focus-visible:ring-sls-green"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1.5 top-1/2 grid size-[35px] -translate-y-1/2 place-items-center rounded-lg text-[#8B857A] transition-colors hover:bg-foreground/[0.05] hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="size-[18px]" aria-hidden="true" />
                  ) : (
                    <Eye className="size-[18px]" aria-hidden="true" />
                  )}
                </button>
              </div>
              {capsLock ? (
                <p className="mt-2 flex items-center gap-[7px] rounded-lg border border-[#EFDFB6] bg-[#FBF3DF] px-3 py-[7px] text-[12.5px] text-[#8A5A00]">
                  <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                  Caps Lock is on
                </p>
              ) : null}
            </div>

            {error ? (
              <p className="mt-4 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}

            <Button
              type="submit"
              disabled={submitting}
              className="mt-5 h-12 w-full gap-2.5 rounded-[10px] text-[15px] font-semibold tracking-[0.01em] active:translate-y-px"
            >
              {submitting ? (
                <>
                  <span
                    aria-hidden="true"
                    className="size-4 animate-spin rounded-full border-2 border-sls-cream/35 border-t-sls-cream"
                  />
                  Signing in…
                </>
              ) : (
                "Sign in"
              )}
            </Button>

            <Link
              to="/forgot-password"
              className="mx-auto mt-[18px] block w-fit text-center text-[13.5px] text-muted-foreground transition-colors hover:text-foreground hover:underline"
            >
              Login help — forgot password?
            </Link>
          </form>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-6 py-4 text-[12.5px] text-[#7B7668] sm:px-10 lg:px-16">
          <span>Times shown in IST ({APP_TIMEZONE})</span>
          <span>© {new Date().getFullYear()} SLS</span>
        </footer>
      </section>
    </div>
  );
}