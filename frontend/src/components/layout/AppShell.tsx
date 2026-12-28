import { Bell, KeyRound, LogOut, Menu, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { NAV_SECTIONS, navForRole } from "./nav";
import { cn } from "@/lib/utils";
import { ROLE_LABELS, useAuth } from "@/lib/auth";
import { APP_TIMEZONE } from "@/lib/date";

/**
 * Public auth pages render full-bleed, without the app header/footer/padding.
 * The login page is a split hero design that must span the whole viewport
 * edge to edge (see design/login.html) — inside the shell it looked boxed in.
 * Change-password is NOT bare: it is used while signed in.
 */
const BARE_PATHS = new Set([
  "/login",
  "/forgot-password",
  "/reset-password",
  "/session-expired",
]);

/** Two-letter avatar initials, like the design files' .avatar-user chip. */
function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((part) => part.charAt(0).toUpperCase());
  return letters.join("") || "?";
}

/** Breadcrumb for the top bar: "Work / To-do Tasks" (design .crumb). */
function TopbarBreadcrumb() {
  const { pathname } = useLocation();
  let sectionTitle: string | null = null;
  let label: string | null = null;
  let best = -1;
  for (const section of NAV_SECTIONS) {
    for (const item of section.items) {
      const matches =
        item.to === pathname ||
        (item.to !== "/" && pathname.startsWith(item.to + "/"));
      if (matches && item.to.length > best) {
        best = item.to.length;
        sectionTitle = section.title;
        label = item.label;
      }
    }
  }
  // Change password is not a sidebar page — give it its own breadcrumb.
  if (!label && pathname === "/change-password") {
    label = "Change Password";
    sectionTitle = "Account";
  }
  if (!label) return null;
  // Clients sits in a "Clients" sidebar section — show "Workspace / Clients" instead of the duplicate.
  const displaySection = sectionTitle === "Clients" && label === "Clients" ? "Workspace" : sectionTitle;
  const sectionHref = displaySection === "Workspace" ? "/" : null;
  return (
    <span className="hidden text-[12.5px] text-muted-foreground md:inline">
      {sectionHref ? (
        <Link to={sectionHref} className="transition-colors hover:text-foreground">{displaySection}</Link>
      ) : (
        <span>{displaySection}</span>
      )}{" "}
      <span className="mx-[7px] text-[#B9B3A4]">/</span>
      <Link to={pathname} className="font-semibold text-foreground transition-colors hover:text-sls-green hover:underline">{label}</Link>
    </span>
  );
}

const sidebarLinkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "relative flex items-center gap-3 rounded-[9px] px-3 py-2 text-[13.5px] font-medium text-sls-cream/75 transition-colors hover:bg-white/[0.06] hover:text-sls-cream",
    isActive &&
      "bg-white/10 font-semibold text-sls-cream before:absolute before:left-0 before:top-2 before:bottom-2 before:w-[3px] before:rounded-r-[3px] before:bg-sls-brass-bright",
  );

/** Header profile button + dropdown (avatar, name/role, change password, sign out). */
function ProfileMenu({ onSignOut }: { onSignOut: () => void }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Close on outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!user) return null;

  const itemClass =
    "flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] text-secondary-foreground transition-colors hover:bg-accent hover:text-foreground";

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen((v) => !v)}
        className="group flex h-10 items-center gap-0 rounded-full border border-border bg-card py-1 pl-1 pr-2.5 shadow-none transition-all duration-300 hover:gap-2.5 hover:border-[#C9C3B2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-green"
      >
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-full bg-foreground text-xs font-semibold tracking-wide text-sls-cream"
        >
          {initialsOf(user.loginId)}
        </span>
        <span className="max-w-0 overflow-hidden text-left leading-tight opacity-0 transition-all duration-300 group-hover:max-w-[140px] group-hover:opacity-100 group-focus-visible:max-w-[140px] group-focus-visible:opacity-100">
          <span className="block max-w-[140px] truncate text-[13.5px] font-semibold">
            {user.loginId}
          </span>
          <span className="block text-[11.5px] text-muted-foreground">
            {ROLE_LABELS[user.role]}
          </span>
        </span>
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Account"
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-60 rounded-xl border border-border bg-card p-1.5 shadow-lg"
        >
          <div className="flex items-center gap-3 px-3 pb-2 pt-2.5">
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-full bg-foreground text-xs font-semibold tracking-wide text-sls-cream"
            >
              {initialsOf(user.loginId)}
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-semibold">{user.loginId}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {ROLE_LABELS[user.role]}
              </span>
              <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
            </span>
          </div>

          <div className="my-1.5 border-t border-border" role="separator" />

          <Link
            to="/change-password"
            role="menuitem"
            onClick={() => setOpen(false)}
            className={itemClass}
          >
            <KeyRound className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            Change password
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
            className={cn(itemClass, "w-full text-left")}
          >
            <LogOut className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  const sections = navForRole(user?.role ?? null);

  if (!user) {
    return (
      <p className="px-3 py-2 text-sm text-sls-cream/60">
        Sign in to see your work.
      </p>
    );
  }

  return (
    <nav className="flex flex-1 flex-col gap-5">
      {sections.map((section) => (
        <div key={section.title}>
          <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-sls-cream/40">
            {section.title}
          </p>
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === "/"}
                  onClick={onNavigate}
                  className={sidebarLinkClass}
                >
                  <item.icon className="size-[17px] shrink-0 opacity-85" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}

      <div className="mt-auto border-t border-sls-cream/15 pt-3.5">
        <NavLink
          to="/change-password"
          onClick={onNavigate}
          className={sidebarLinkClass}
        >
          <span className="truncate">Change password</span>
        </NavLink>
      </div>
    </nav>
  );
}

function SidebarBrand() {
  return (
    <div className="flex items-center gap-3 px-2.5 pb-1.5 pt-1">
      <span className="grid size-9 shrink-0 place-items-center rounded-full border border-sls-cream/50 text-[10.5px] font-semibold tracking-[0.09em] text-sls-cream">
        SLS
      </span>
      <span className="leading-tight">
        <span className="block text-[15px] font-semibold tracking-[0.01em] text-sls-cream">
          SLS Workspace
        </span>
        <span className="mt-0.5 block text-[9.5px] font-semibold uppercase tracking-[0.18em] text-sls-cream/45">
          Office Workspace
        </span>
      </span>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // Signed-out auth screens (login, forgot/reset, session-expired) fill the
  // viewport themselves — no app header, padding, or footer around them.
  if (!user && BARE_PATHS.has(pathname)) {
    return <>{children}</>;
  }

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate("/login");
  };

  if (!user) {
    return (
      <div className="flex min-h-dvh flex-col bg-background">
        <header className="flex h-14 items-center justify-between border-b border-border px-4">
          <Link to="/login" className="flex items-center gap-2 font-semibold">
            <span className="flex size-7 items-center justify-center rounded-full border border-sls-green/60 text-[10px] font-bold tracking-wide text-sls-green-deep">
              SLS
            </span>
            <span>Office Workspace</span>
          </Link>
          <Link to="/login" className="text-sm text-muted-foreground hover:text-foreground">
            Sign in
          </Link>
        </header>
        <main className="min-w-0 flex-1 p-4 sm:p-6">{children}</main>
      </div>
    );
  }

  return (
    <div className="grid min-h-dvh bg-background md:grid-cols-[262px_minmax(0,1fr)]">
      {/* Sidebar — full height on the left, like the design files. */}
      <aside className="sls-sidebar-surface no-scrollbar sticky top-0 hidden h-dvh flex-col overflow-y-auto px-3.5 pb-4 pt-5 text-sls-cream md:flex">
        <SidebarBrand />
        <div className="mt-5 flex flex-1 flex-col">
          <SidebarContent />
        </div>
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="sls-sidebar-surface no-scrollbar absolute bottom-0 left-0 top-0 flex w-[262px] flex-col overflow-y-auto px-3.5 pb-4 pt-5 shadow-lg">
            <div className="flex items-start justify-between">
              <SidebarBrand />
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileOpen(false)}
                className="grid size-9 shrink-0 place-items-center rounded-[9px] text-sls-cream/80 hover:bg-white/[0.06]"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="mt-5 flex flex-1 flex-col">
              <SidebarContent onNavigate={() => setMobileOpen(false)} />
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main column: top bar inside it (not full width), then content. */}
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3.5 border-b border-border bg-background/85 px-4 py-[11px] backdrop-blur-[10px] sm:px-6 lg:px-9">
          <Button
            variant="ghost"
            size="icon"
            className="size-9 rounded-[9px] md:hidden"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            onClick={() => setMobileOpen((v) => !v)}
          >
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </Button>

          <Link
            to="/"
            className="flex items-center gap-2 font-semibold md:hidden"
          >
            <span className="flex size-7 items-center justify-center rounded-full border border-sls-green/60 text-[10px] font-bold tracking-wide text-sls-green-deep">
              SLS
            </span>
          </Link>

          <TopbarBreadcrumb />

          <div className="ml-auto flex min-w-0 items-center gap-2">
            {/* Notifications — Module 1.6 will wire this up; placeholder only for now. */}
            <button
              type="button"
              aria-label="Notifications"
              title="Notifications — coming soon"
              className="grid size-9 shrink-0 place-items-center rounded-full border border-border bg-card text-secondary-foreground transition-colors hover:border-[#C9C3B2] hover:text-foreground"
            >
              <Bell className="size-[18px]" />
            </button>
            <ProfileMenu onSignOut={handleLogout} />
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-9 lg:py-8">
          <div className="mx-auto w-full max-w-[1220px]">
            {children}
            <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
              <span>Times shown in IST ({APP_TIMEZONE}).</span>
              <span>© {new Date().getFullYear()} SLS</span>
            </footer>
          </div>
        </main>
      </div>
    </div>
  );
}