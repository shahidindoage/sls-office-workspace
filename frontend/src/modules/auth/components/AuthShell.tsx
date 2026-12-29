import { useEffect, useState, type ReactNode } from "react";
import { APP_TIMEZONE } from "@/lib/date";
import { cn } from "@/lib/utils";

const LOGO_URL = "https://slsco.in/Image/web-logo.png";

const HERO_IMAGES = [
  "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?q=80&w=1800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1431540015161-0bf868a2d407?q=80&w=1800&auto=format&fit=crop",
];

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
export function HeroClock() {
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

interface AuthHeroProps {
  eyebrow: string;
  title: ReactNode;
  lede: string;
  /** Optional feature list under the lede (login page). */
  children?: ReactNode;
}

/** Real SLS & CO logo (same reduced size as Login), text fallback if it fails. */
function HeroLogo() {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="text-[15px] font-bold uppercase tracking-[0.14em] text-white">
        SLS &amp; Co
      </span>
    );
  }
  return (
    <img
      src={LOGO_URL}
      alt="SLS and Co — Chartered Accountants"
      onError={() => setFailed(true)}
      className="h-12 w-auto sm:h-14"
    />
  );
}

/** Dark green hero panel of the split auth layout — identical to the login page's. */
export function AuthHero({ eyebrow, title, lede, children }: AuthHeroProps) {
  const [heroSrcIndex, setHeroSrcIndex] = useState(0);
  const [heroFailed, setHeroFailed] = useState(false);

  return (
    <section
      aria-label="About SLS Office Workspace"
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
        <div className={cn("flex items-center", riseClass)} style={riseStyle("0.05s")}>
          <HeroLogo />
        </div>

        <div className="mt-6 max-w-[560px] lg:mt-16">
          <p
            className={cn(
              "m-0 text-[11px] font-bold uppercase tracking-[0.24em] text-sls-lime",
              riseClass,
            )}
            style={riseStyle("0.12s")}
          >
            {eyebrow}
          </p>
          <h1
            className={cn(
              "mt-4 text-4xl font-bold uppercase leading-[1.08] tracking-[0.01em] text-white sm:text-[48px]",
              riseClass,
            )}
            style={riseStyle("0.18s")}
          >
            {title}
          </h1>
          <p
            className={cn(
              "mt-4 max-w-[46ch] text-[15.5px] leading-relaxed text-white/75",
              riseClass,
            )}
            style={riseStyle("0.26s")}
          >
            {lede}
          </p>
        </div>

        {children}

        <div className="mt-auto pt-8">
          <HeroClock />
        </div>
      </div>
    </div>
      </section>
  );
}

/** Field label / input classes matching the login form, shared by all auth forms. */
export const authLabelClass =
  "mb-[7px] block text-[11.5px] font-bold uppercase tracking-[0.12em] text-[#4b4b4b]";
export const authInputClass =
  "h-12 rounded-[10px] border-black/20 bg-white text-[15px] shadow-none focus-visible:ring-sls-lime";

interface AuthShellProps {
  eyebrow: string;
  title: ReactNode;
  lede: string;
  /** Optional extra hero content under the lede. */
  heroChildren?: ReactNode;
  /** The form / panel content for the right-hand side. */
  children: ReactNode;
}

/**
 * Full split-hero layout for signed-out auth pages — the same outer frame
 * as the login page (dark green hero left, ivory panel right, footer strip),
 * so Forgot / Reset / Session-expired feel like part of one flow.
 */
export function AuthShell({ eyebrow, title, lede, heroChildren, children }: AuthShellProps) {
  return (
    <div className="no-scrollbar grid h-dvh overflow-y-auto bg-white [grid-auto-rows:max-content] lg:grid-cols-[minmax(480px,1.06fr)_minmax(420px,0.94fr)] lg:grid-rows-1 lg:overflow-hidden">
      <AuthHero eyebrow={eyebrow} title={title} lede={lede}>
        {heroChildren}
      </AuthHero>

      <section className="no-scrollbar relative flex flex-col border-l-0 bg-white lg:overflow-y-auto lg:border-l lg:border-black/10">
        <div className="relative grid flex-1 place-items-center px-6 py-12 sm:px-10 lg:px-16">
          <span aria-hidden="true" className="absolute left-6 top-5 hidden text-[15px] text-[#C9C3B2] lg:block">
            +
          </span>
          <span aria-hidden="true" className="absolute bottom-5 right-6 hidden text-[15px] text-[#C9C3B2] lg:block">
            +
          </span>
          <div className="w-full max-w-[396px] motion-safe:animate-[sls-rise_0.7s_cubic-bezier(0.22,0.61,0.36,1)_0.12s_both]">
            <span aria-hidden="true" className="mb-5 block h-[3px] w-[42px] bg-sls-lime" />
            {children}
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-black/10 px-6 py-4 text-[12.5px] text-muted-foreground sm:px-10 lg:px-16">
          <span>Times shown in IST ({APP_TIMEZONE})</span>
          <span>© {new Date().getFullYear()} SLS &amp; Co</span>
        </footer>
      </section>
    </div>
  );
}

/** Serif heading + lede block at the top of an auth form panel. */
export function AuthHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <>
      <h2 className="m-0 text-[28px] font-bold tracking-[0.01em]">{title}</h2>
      {children ? (
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{children}</p>
      ) : null}
    </>
  );
}

/** Red error banner in the login page's style. */
export function AuthError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="mt-4 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
      {children}
    </p>
  );
}

/** Green success banner, matching the SLS palette. */
export function AuthSuccess({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="status" className="mt-4 rounded-md border border-sls-lime/70 bg-sls-lime/[0.15] px-3 py-2 text-sm text-black">
      {children}
    </p>
  );
}
/** Numbered lime list under the hero lede — same styling as Login's features. */
export function AuthHeroList({ items }: { items: { title: string; body: string }[] }) {
  return (
    <ul className="mt-10 hidden list-none gap-0 p-0 lg:mt-14 lg:block">
      {items.map((item, index) => (
        <li
          key={item.title}
          className={cn("flex items-baseline gap-[18px] border-t border-white/15 py-[15px] last:border-b", riseClass)}
          style={riseStyle((0.34 + index * 0.08).toFixed(2) + "s")}
        >
          <span aria-hidden="true" className="w-[26px] shrink-0 text-[13px] font-bold text-sls-lime">
            {String(index + 1).padStart(2, "0")}
          </span>
          <span>
            <span className="block text-[15px] font-bold text-white">{item.title}</span>
            <span className="mt-[3px] block text-[13.5px] leading-relaxed text-white/70">{item.body}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
