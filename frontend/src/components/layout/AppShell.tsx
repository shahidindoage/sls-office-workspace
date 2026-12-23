import { Menu, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, NavLink } from "react-router";
import { Button } from "@/components/ui/button";
import { navForRole } from "./nav";
import { cn } from "@/lib/utils";
import { ROLE_LABELS, useAuth, type Role } from "@/lib/auth";
import { APP_TIMEZONE } from "@/lib/date";

const ROLE_OPTIONS = Object.keys(ROLE_LABELS) as Role[];

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { previewRole } = useAuth();
  const sections = navForRole(previewRole);

  if (!previewRole) {
    return (
      <p className="px-3 py-2 text-sm text-muted-foreground">
        Sign in to see your work. In the meantime, pick a role preview in the top bar to see the menu.
      </p>
    );
  }

  return (
    <nav className="flex flex-col gap-4">
      {sections.map((section) => (
        <div key={section.title}>
          <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {section.title}
          </p>
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === "/"}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground",
                      isActive && "bg-accent text-accent-foreground",
                    )
                  }
                >
                  <item.icon className="size-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { previewRole, setPreviewRole } = useAuth();

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-card px-3 sm:px-4">
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          onClick={() => setMobileOpen((v) => !v)}
        >
          {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </Button>
        <Link to="/" className="flex items-center gap-2 font-semibold">
          <span className="flex size-7 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">
            SLS
          </span>
          <span className="hidden sm:inline">Office Workspace</span>
        </Link>

        <div className="ml-auto flex items-center gap-2">
          <label htmlFor="role-preview" className="hidden text-xs text-muted-foreground sm:block">
            Preview menu as
          </label>
          <select
            id="role-preview"
            value={previewRole ?? ""}
            onChange={(e) => setPreviewRole((e.target.value || null) as Role | null)}
            className="h-8 rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="">No role</option>
            {ROLE_OPTIONS.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
        </div>
      </header>

      <div className="flex flex-1">
        <aside className="hidden w-60 shrink-0 border-r bg-card p-3 md:block">
          <SidebarContent />
        </aside>

        {mobileOpen ? (
          <div className="fixed inset-0 z-20 md:hidden" role="dialog" aria-modal="true">
            <div
              className="absolute inset-0 bg-black/40"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <aside className="absolute left-0 top-14 bottom-0 w-64 overflow-y-auto border-r bg-card p-3 shadow-lg">
              <SidebarContent onNavigate={() => setMobileOpen(false)} />
            </aside>
          </div>
        ) : null}

        <main className="min-w-0 flex-1 p-4 sm:p-6">
          {children}
          <footer className="mt-8 border-t pt-4 text-xs text-muted-foreground">
            Times shown in IST ({APP_TIMEZONE}).
          </footer>
        </main>
      </div>
    </div>
  );
}
