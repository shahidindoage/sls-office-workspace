import { LogOut, Menu, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { navForRole } from "./nav";
import { cn } from "@/lib/utils";
import { ROLE_LABELS, useAuth } from "@/lib/auth";
import { APP_TIMEZONE } from "@/lib/date";

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  const sections = navForRole(user?.role ?? null);

  if (!user) {
    return (
      <p className="px-3 py-2 text-sm text-muted-foreground">
        Sign in to see your work.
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

      <div className="border-t pt-3">
        <NavLink
          to="/change-password"
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground",
              isActive && "bg-accent text-accent-foreground",
            )
          }
        >
          <span className="truncate">Change password</span>
        </NavLink>
      </div>
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate("/login");
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-card px-3 sm:px-4">
        {user ? (
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            onClick={() => setMobileOpen((v) => !v)}
          >
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </Button>
        ) : null}

        <Link to={user ? "/" : "/login"} className="flex items-center gap-2 font-semibold">
          <span className="flex size-7 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">
            SLS
          </span>
          <span className="hidden sm:inline">Office Workspace</span>
        </Link>

        <div className="ml-auto flex items-center gap-3">
          {user ? (
            <>
              <div className="hidden text-right sm:block">
                <p className="text-sm font-medium leading-tight">{user.loginId}</p>
                <p className="text-xs text-muted-foreground">{ROLE_LABELS[user.role]}</p>
              </div>
              <Link
                to="/change-password"
                className="hidden text-sm text-muted-foreground hover:text-foreground sm:inline"
              >
                Change password
              </Link>
              <Button variant="outline" size="sm" onClick={handleLogout}>
                <LogOut className="size-4" />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            </>
          ) : (
            <Link to="/login" className="text-sm font-medium text-primary hover:underline">
              Sign in
            </Link>
          )}
        </div>
      </header>

      <div className="flex flex-1">
        {user ? (
          <aside className="hidden w-60 shrink-0 border-r bg-card p-3 md:block">
            <SidebarContent />
          </aside>
        ) : null}

        {user && mobileOpen ? (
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
