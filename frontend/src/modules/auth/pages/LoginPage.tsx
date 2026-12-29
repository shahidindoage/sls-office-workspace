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
 * Sign-in page — slsco.in style: white/black layout, lime #CCFF66 accent,
 * Century Gothic type, real SLS & CO logo. Dark photo hero on the left
 * ("at a glance" band like the homepage), clean white form panel right.
 * Behaviour is unchanged: same login call, errors, caps-lock warning,
 * Staff/Client toggle and redirects. Left/right panels scroll separately
 * on desktop; stacked single scroll on mobile.
 */

const LOGO_URL = "https://slsco.in/Image/web-logo.png";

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
    <div className="mt-8 hidden items-baseline gap-4 border-t border-white/20 pt-5 motion-safe:animate-[sls-rise_0.8s_cubic-bezier(0.22,0.61,0.36,1)_0.58s_both] lg:flex">
      <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/60">
        Local time · IST
      </span>
      <span className="text-xl font-bold tabular-nums tracking-wide text-white">
        {clockTimeFormatter.format(now)} IST
      </span>
      <span className="ml-auto text-[12.5px] text-white/70">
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
  const [logoFailed, setLogoFailed] = useState(false);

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
    <div className="no-scrollbar grid h-dvh overflow-y-auto bg-white [grid-auto-rows:max-content] lg:grid-cols-[minmax(480px,1.06fr)_minmax(420px,0.94fr)] lg:grid-rows-1 lg:overflow-hidden">
      <section
        aria-label="About SLS and Co"
        className="no-scrollbar relative isolate overflow-hidden bg-[#0b0b0b] text-white lg:overflow-y-auto"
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
              className="absolute inset-0 h-full w-full object-cover brightness-[0.5] contrast-[1.05] motion-safe:animate-[sls-hero-zoom_1.8s_cubic-bezier(0.22,0.61,0.36,1)_both]"
            />
          ) : null}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.55)_0%,rgba(0,0,0,0.35)_40%,rgba(0,0,0,0.88)_100%)]"
          />
          <div aria-hidden="true" className="sls-grain absolute inset-0 opacity-[0.08]" />

          <div className="relative flex flex-1 flex-col">
            <div className={cn("flex items-center gap-3", riseClass)} style={riseStyle("0.05s")}>
              {!logoFailed ? (
                <img
                  src={LOGO_URL}
                  alt="SLS and Co — Chartered Accountants"
                  onError={() => setLogoFailed(true)}
                  className="h-12 w-auto sm:h-14"
                />
              ) : (
                <span className="text-[15px] font-bold uppercase tracking-[0.14em]">
                  SLS &amp; Co
                </span>
              )}
            </div>

            <div className="mt-8 max-w-[560px] lg:mt-16">
              <p
                className={cn(
                  "m-0 text-[11px] font-bold uppercase tracking-[0.24em] text-sls-lime",
                  riseClass,
                )}
                style={riseStyle("0.12s")}
              >
                SLS &amp; Co · Chartered Accountants
              </p>
              <h1
                className={cn(
                  "mt-4 text-4xl font-bold uppercase leading-[1.08] tracking-[0.01em] text-white sm:text-[48px]",
                  riseClass,
                )}
                style={riseStyle("0.18s")}
              >
                Your practice,
                <br />
                <span className="text-sls-lime">in perfect order.</span>
              </h1>
              <p
                className={cn(
                  "mt-4 max-w-[46ch] text-[15.5px] leading-relaxed text-white/75",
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
                    "flex items-baseline gap-[18px] border-t border-white/15 py-[15px] last:border-b",
                    riseClass,
                  )}
                  style={riseStyle(featureDelay(index))}
                >
                  <span
                    aria-hidden="true"
                    className="w-[26px] shrink-0 text-[13px] font-bold text-sls-lime"
                  >
                    {feature.num}
                  </span>
                  <span>
                    <span className="block text-[15px] font-bold text-white">
                      {feature.title}
                    </span>
                    <span className="mt-[3px] block text-[13.5px] leading-relaxed text-white/70">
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

      <section className="no-scrollbar relative flex flex-col border-l-0 bg-white lg:overflow-y-auto lg:border-l lg:border-black/10">
        <div className="relative grid flex-1 place-items-center px-6 py-12 sm:px-10 lg:px-16">
          <form
            onSubmit={onSubmit}
            autoComplete="on"
            className="w-full max-w-[396px] motion-safe:animate-[sls-rise_0.7s_cubic-bezier(0.22,0.61,0.36,1)_0.12s_both]"
          >
            <span aria-hidden="true" className="mb-5 block h-[3px] w-[42px] bg-sls-lime" />
            <h2 className="m-0 text-[28px] font-bold tracking-[0.01em]">
              Sign in
            </h2>
            <p aria-live="polite" className="mt-2 min-h-11 text-sm leading-relaxed text-muted-foreground">
              {ROLE_SUBTEXT[mode]}
            </p>

            <div
              role="group"
              aria-label="Account type"
              className="mt-5 grid grid-cols-2 gap-1 rounded-full border border-black/15 bg-[#f3f3f3] p-1"
            >
              {(["STAFF", "CLIENT"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={mode === tab}
                  onClick={() => setMode(tab)}
                  className={cn(
                    "rounded-full py-2 text-[13.5px] font-bold transition-all",
                    mode === tab
                      ? "bg-black text-[#ccff66] shadow-sm"
                      : "text-muted-foreground hover:text-black",
                  )}
                >
                  {tab === "STAFF" ? "Staff" : "Client"}
                </button>
              ))}
            </div>

            <div className="mt-4">
              <label
                htmlFor="loginId"
                className="mb-[7px] block text-[11.5px] font-bold uppercase tracking-[0.12em] text-[#4b4b4b]"
              >
                Login ID
              </label>
              <div className="relative">
                <User
                  aria-hidden="true"
                  className="pointer-events-none absolute left-[13px] top-1/2 size-[17px] -translate-y-1/2 text-[#8a8a8a]"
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
                  className="h-12 rounded-[10px] border-black/20 bg-white pl-[41px] text-[15px] shadow-none focus-visible:ring-sls-lime"
                />
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="password"
                className="mb-[7px] block text-[11.5px] font-bold uppercase tracking-[0.12em] text-[#4b4b4b]"
              >
                Password
              </label>
              <div className="relative">
                <Lock
                  aria-hidden="true"
                  className="pointer-events-none absolute left-[13px] top-1/2 size-[17px] -translate-y-1/2 text-[#8a8a8a]"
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
                  className="h-12 rounded-[10px] border-black/20 bg-white pl-[41px] pr-11 text-[15px] shadow-none focus-visible:ring-sls-lime"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1.5 top-1/2 grid size-[35px] -translate-y-1/2 place-items-center rounded-lg text-[#8a8a8a] transition-colors hover:bg-black/[0.05] hover:text-black"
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
              <p role="alert" className="mt-4 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}

            <Button
              type="submit"
              disabled={submitting}
              className="mt-5 h-12 w-full gap-2.5 rounded-full bg-sls-lime text-[15px] font-bold uppercase tracking-[0.06em] text-black hover:bg-sls-lime-hover active:translate-y-px"
            >
              {submitting ? (
                <>
                  <span
                    aria-hidden="true"
                    className="size-4 animate-spin rounded-full border-2 border-black/25 border-t-black"
                  />
                  Signing in…
                </>
              ) : (
                "Sign in"
              )}
            </Button>

            <Link
              to="/forgot-password"
              className="mx-auto mt-[18px] block w-fit text-center text-[13.5px] text-muted-foreground transition-colors hover:text-black hover:underline"
            >
              Login help — forgot password?
            </Link>
          </form>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-black/10 px-6 py-4 text-[12.5px] text-muted-foreground sm:px-10 lg:px-16">
          <span>Times shown in IST ({APP_TIMEZONE})</span>
          <span>© {new Date().getFullYear()} SLS &amp; Co</span>
        </footer>
      </section>
    </div>
  );
}