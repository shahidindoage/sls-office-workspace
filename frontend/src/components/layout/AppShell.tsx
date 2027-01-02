import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, LogOut, ShieldCheck, Menu, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { NotificationBell } from "@/modules/notifications/components/NotificationBell";
import { NAV_SECTIONS, navForRole } from "./nav";
import { cn } from "@/lib/utils";
import { ROLE_LABELS, useAuth } from "@/lib/auth";
import { LoadingState } from "@/components/LoadingState";
import { APP_TIMEZONE } from "@/lib/date";

/**
 * Public auth pages render full-bleed, without the app header/footer/padding.
 * The login page is a split hero design that must span the whole viewport
 * edge to edge (see design/login.html) — inside the shell it looked boxed in.
 * Change-password is NOT bare: it is used while signed in.
 */
const LOGO_URL = "https://slsco.in/Image/web-logo.png";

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
  // Change password and notifications are not sidebar pages — give them their own breadcrumb.
  if (!label && pathname === "/change-password") {
    label = "Change Password";
    sectionTitle = "Account";
  }
  if (!label && pathname === "/notifications") {
    label = "Notifications";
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
      <span className="mx-[7px] text-sls-lime">/</span>
      <Link to={pathname} className="font-semibold text-foreground transition-colors hover:text-black hover:underline">{label}</Link>
    </span>
  );
}

const sidebarLinkCollapsedClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "relative flex items-center justify-center rounded-[9px] px-0 py-2 text-sls-cream/75 transition-colors hover:bg-white/[0.06] hover:text-sls-cream",
    isActive &&
      "bg-white/10 text-sls-cream before:absolute before:left-0 before:top-2 before:bottom-2 before:w-[3px] before:rounded-r-[3px] before:bg-sls-lime",
  );

const sidebarLinkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "relative flex items-center gap-3 rounded-[9px] px-3 py-2 text-[13.5px] font-medium text-sls-cream/75 transition-colors hover:bg-white/[0.06] hover:text-sls-cream",
    isActive &&
      "bg-white/10 font-semibold text-sls-cream before:absolute before:left-0 before:top-2 before:bottom-2 before:w-[3px] before:rounded-r-[3px] before:bg-sls-lime",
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
        className="group flex h-10 items-center gap-0 rounded-full border border-border bg-card py-1 pl-1 pr-2.5 shadow-none transition-all duration-300 hover:gap-2.5 hover:border-sls-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime"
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
            <ShieldCheck className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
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

function SidebarContent({ onNavigate, collapsed = false }: { onNavigate?: () => void; collapsed?: boolean }) {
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
    <nav className={collapsed ? "flex flex-1 flex-col gap-4" : "flex flex-1 flex-col gap-5"}>
      {sections.map((section) => (
        <div key={section.title}>
          {!collapsed ? (
            <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-sls-cream/40">
              {section.title}
            </p>
          ) : null}
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === "/"}
                  onClick={onNavigate}
                  title={collapsed ? item.label : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  className={collapsed ? sidebarLinkCollapsedClass : sidebarLinkClass}
                >
                  <item.icon className="size-[17px] shrink-0 opacity-85" />
                  {!collapsed ? <span className="truncate">{item.label}</span> : null}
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
          title={collapsed ? "Change password" : undefined}
          aria-label={collapsed ? "Change password" : undefined}
          className={collapsed ? sidebarLinkCollapsedClass : sidebarLinkClass}
        >
          <ShieldCheck className="size-[17px] shrink-0 opacity-85" aria-hidden="true" />
          {!collapsed ? <span className="truncate">Change password</span> : null}
        </NavLink>
      </div>
    </nav>
  );
}

function SidebarBrand({ collapsed = false, onToggle }: { collapsed?: boolean; onToggle?: () => void }) {
  const [logoFailed, setLogoFailed] = useState(false);

  const toggleButton = onToggle ? (
    <button
      type="button"
      onClick={onToggle}
      aria-label={collapsed ? "Expand sidebar" : "Shrink sidebar"}
      aria-expanded={!collapsed}
      title={collapsed ? "Expand sidebar" : "Shrink sidebar"}
      className="grid size-8 shrink-0 place-items-center rounded-full border border-white/25 bg-white/[0.04] text-white/85 transition-colors hover:border-sls-lime hover:text-sls-lime"
    >
      {collapsed ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
    </button>
  ) : null;

  if (collapsed) {
    return (
      <div className="flex items-center justify-center px-1 pb-1.5 pt-1">
        <img
          src="/favicon.ico"
          alt="SLS and Co"
          className="size-9 shrink-0 rounded-[6px]"
        />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 px-2.5 pb-1.5 pt-1">
      {!logoFailed ? (
        <img
          src={LOGO_URL}
          alt="SLS and Co — Chartered Accountants"
          onError={() => setLogoFailed(true)}
          className="h-10 w-auto shrink-0"
        />
      ) : (
        <span className="text-[15px] font-bold uppercase tracking-[0.08em] text-white">
          SLS &amp; Co
        </span>
      )}
      <span className="ml-auto shrink-0">{toggleButton}</span>
    </div>
  );
}
export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { user, logout, isLoading } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();

  // While the session is being checked, show only the Lottie loader —
  // no header, sidebar or footer around it.
  if (isLoading) {
    return <LoadingState label="Checking your session…" fullScreen />;
  }

  // Signed-out auth screens (login, forgot/reset, session-expired) fill the
  // viewport themselves — no app header, padding, or footer around them.
  if (!user && BARE_PATHS.has(pathname)) {
    return <>{children}</>;
  }

  const handleLogout = async () => {
    await logout();
    // Drop cached lists (clients, tasks, notifications) so the next person who signs in
    // in this tab never sees the previous user's data while their own loads.
    queryClient.clear();
    setMobileOpen(false);
    navigate("/login");
  };

  if (!user) {
    return (
      <div className="flex min-h-dvh flex-col bg-background">
        <header className="flex h-14 items-center justify-between border-b border-border px-4">
          <Link to="/login" className="flex items-center gap-2 font-semibold">
            <span className="flex size-7 items-center justify-center rounded-full border border-black/40 text-[10px] font-bold tracking-wide text-black">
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
    <div className="min-h-dvh bg-background">
      {/* Sidebar — full height on the left, like the design files. */}
      <aside
        className={cn(
          "sls-sidebar-surface fixed inset-y-0 left-0 z-40 hidden flex-col text-sls-cream transition-[width] duration-200 md:flex",
          sidebarCollapsed ? "w-[76px] px-2" : "w-[262px] px-3.5",
        )}
      >
        <div className="no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto pb-4 pt-5">
          <SidebarBrand collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((v) => !v)} />
          <div className="mt-5 flex flex-1 flex-col">
            <SidebarContent collapsed={sidebarCollapsed} />
          </div>
        </div>
        {sidebarCollapsed ? (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            aria-label="Expand sidebar"
            aria-expanded={false}
            title="Expand sidebar"
            className="absolute right-0 top-1/2 -translate-y-1/2 z-10 grid size-8 translate-x-1/2 place-items-center rounded-full border border-white/25 bg-[#171717] text-white/85 shadow-md transition-colors hover:border-sls-lime hover:text-sls-lime"
          >
            <ChevronRight className="size-4" />
          </button>
        ) : null}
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
      <div className={cn("flex min-w-0 flex-col transition-[padding] duration-200", sidebarCollapsed ? "md:pl-[76px]" : "md:pl-[262px]")}>
        <header className="sticky top-0 z-30 flex items-center gap-3.5 border-b border-black/10 bg-white/85 px-4 py-[11px] backdrop-blur-[10px] sm:px-6 lg:px-9">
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
            aria-label="SLS & Co — home"
            className="flex shrink-0 items-center md:hidden"
          >
            <img src="/favicon.ico" alt="" className="size-8 w-auto shrink-0" />
          </Link>

          <TopbarBreadcrumb />

          <div className="ml-auto flex min-w-0 items-center gap-2">
            <NotificationBell />
            <ProfileMenu onSignOut={handleLogout} />
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-9 lg:py-8">
          <div className="mx-auto w-full max-w-[1220px]">
            {children}
            <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-4 text-xs text-muted-foreground">
              <span>Times shown in IST ({APP_TIMEZONE}).</span>
              <span>© {new Date().getFullYear()} SLS &amp; Co</span>
            </footer>
          </div>
        </main>
      </div>
    </div>
  );
}