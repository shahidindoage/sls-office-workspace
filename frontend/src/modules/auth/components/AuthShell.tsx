import { useEffect, useState, type ReactNode } from "react";
import { APP_TIMEZONE } from "@/lib/date";
import { cn } from "@/lib/utils";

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

interface AuthHeroProps {
  eyebrow: string;
  title: ReactNode;
  lede: string;
  /** Optional feature list under the lede (login page). */
  children?: ReactNode;
}

/** Dark green hero panel of the split auth layout — identical to the login page's. */
export function AuthHero({ eyebrow, title, lede, children }: AuthHeroProps) {
  const [heroSrcIndex, setHeroSrcIndex] = useState(0);
  const [heroFailed, setHeroFailed] = useState(false);

  return (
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
            {eyebrow}
          </p>
          <h1
            className={cn(
              "mt-4 font-serif text-4xl leading-[1.06] font-medium tracking-[-0.012em] text-[#F4F1E8] sm:text-[51px]",
              riseClass,
            )}
            style={riseStyle("0.18s")}
          >
            {title}
          </h1>
          <p
            className={cn(
              "mt-4 max-w-[46ch] text-[15.5px] leading-relaxed text-sls-cream/80",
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
  "mb-[7px] block text-[11.5px] font-semibold uppercase tracking-[0.11em] text-[#57534A]";
export const authInputClass =
  "h-12 rounded-[10px] border-border bg-card text-[15px] shadow-none focus-visible:ring-sls-green";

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
    <div className="no-scrollbar grid h-dvh overflow-y-auto bg-background [grid-auto-rows:max-content] lg:grid-cols-[minmax(480px,1.06fr)_minmax(420px,0.94fr)] lg:grid-rows-1 lg:overflow-hidden">
      <AuthHero eyebrow={eyebrow} title={title} lede={lede}>
        {heroChildren}
      </AuthHero>

      <section className="no-scrollbar relative flex flex-col border-l-0 bg-background lg:overflow-y-auto lg:border-l lg:border-foreground/[0.08]">
        <div className="relative grid flex-1 place-items-center px-6 py-12 sm:px-10 lg:px-16">
          <span aria-hidden="true" className="absolute left-6 top-5 hidden text-[15px] text-[#C9C3B2] lg:block">
            +
          </span>
          <span aria-hidden="true" className="absolute bottom-5 right-6 hidden text-[15px] text-[#C9C3B2] lg:block">
            +
          </span>
          <div className="w-full max-w-[396px] motion-safe:animate-[sls-rise_0.7s_cubic-bezier(0.22,0.61,0.36,1)_0.12s_both]">
            <span aria-hidden="true" className="mb-5 block h-[3px] w-[42px] bg-sls-brass" />
            {children}
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-6 py-4 text-[12.5px] text-[#7B7668] sm:px-10 lg:px-16">
          <span>Times shown in IST ({APP_TIMEZONE})</span>
          <span>© {new Date().getFullYear()} SLS</span>
        </footer>
      </section>
    </div>
  );
}

/** Serif heading + lede block at the top of an auth form panel. */
export function AuthHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <>
      <h2 className="m-0 font-serif text-[27px] font-semibold tracking-[-0.01em]">{title}</h2>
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
    <p role="status" className="mt-4 rounded-md border border-sls-green/30 bg-sls-green/[0.06] px-3 py-2 text-sm text-sls-green-deep">
      {children}
    </p>
  );
}
/** Numbered brass list under the hero lede — same styling as Login's features. */
export function AuthHeroList({ items }: { items: { title: string; body: string }[] }) {
  return (
    <ul className="mt-10 hidden list-none gap-0 p-0 lg:mt-14 lg:block">
      {items.map((item, index) => (
        <li
          key={item.title}
          className={cn("flex items-baseline gap-[18px] border-t border-sls-cream/15 py-[15px] last:border-b", riseClass)}
          style={riseStyle((0.34 + index * 0.08).toFixed(2) + "s")}
        >
          <span aria-hidden="true" className="w-[26px] shrink-0 font-serif text-[15px] text-sls-brass-bright italic">
            {String(index + 1).padStart(2, "0")}
          </span>
          <span>
            <span className="block text-[15px] font-semibold text-[#F4F1E8]">{item.title}</span>
            <span className="mt-[3px] block text-[13.5px] leading-relaxed text-sls-cream/70">{item.body}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
