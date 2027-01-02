import { ArrowRight, Building, CalendarCheck, CalendarDays, IdCard, Network } from "lucide-react";
import { Link } from "react-router";
import { useClientStats } from "@/modules/clients/api";
import { useStaffStats } from "@/modules/staff/api";
import { useTeams } from "@/modules/teams/api";
import { useServices } from "@/modules/services/api";
import type { LucideIcon } from "lucide-react";


function StatCard({
  icon: Icon,
  value,
  label,
  note,
}: {
  icon: LucideIcon;
  value: string | number;
  label: string;
  note: string;
}) {
  return (
    <div className="rounded-[14px] border border-black/10 bg-card px-[18px] pb-[15px] pt-4">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {label}
        </span>
        <Icon className="size-[18px] text-muted-foreground" aria-hidden="true" />
      </div>
      <div className="mt-[10px] text-[30px] font-semibold leading-[1.1]">{value}</div>
      <div className="mt-[3px] text-[12.5px] text-muted-foreground">{note}</div>
    </div>
  );
}

const QUICK_LINKS: { to: string; label: string; description: string; icon: LucideIcon }[] = [
  {
    to: "/my-day",
    label: "My Day",
    description: "Your week, timer and what needs attention",
    icon: CalendarDays,
  },
  {
    to: "/clients",
    label: "Clients",
    description: "Client records, contacts and registrations",
    icon: Building,
  },
  {
    to: "/staff",
    label: "Staff",
    description: "People directory and roles",
    icon: IdCard,
  },
  {
    to: "/teams",
    label: "Teams",
    description: "Team groups and team leads",
    icon: Network,
  },
  {
    to: "/services",
    label: "Services",
    description: "Service catalogue and frequencies",
    icon: CalendarCheck,
  },
];

export function HomePage() {
  const clientsStats = useClientStats();
  const staffStats = useStaffStats();
  const teamsQuery = useTeams();
  const servicesQuery = useServices();

  const clients = clientsStats.data ?? null;
  const staff = staffStats.data ?? null;
  const teams = teamsQuery.isSuccess ? (teamsQuery.data?.data ?? []) : null;
  const services = servicesQuery.isSuccess ? (servicesQuery.data?.data ?? []) : null;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <span aria-hidden="true" className="mb-3.5 block h-[3px] w-[42px] bg-sls-lime" />
        <h1 className="text-[31px] font-semibold leading-tight tracking-[-0.012em]">Overview</h1>
        <p className="mt-[7px] text-[14.5px] text-muted-foreground">
          Here's your firm's overview at a glance - clients, staff, teams and services.
        </p>
      </div>

      {/* Main stats — live counts from the real endpoints. */}
      <section aria-label="Overview">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            icon={Building}
            value={clients ? clients.total : "—"}
            label="Total clients"
            note={clients ? `${clients.active} active` : "—"}
          />
          <StatCard
            icon={IdCard}
            value={staff ? staff.total : "—"}
            label="Total staff"
            note={staff ? `${staff.active} active` : "—"}
          />
          <StatCard
            icon={Network}
            value={teams ? teams.length : "—"}
            label="Teams"
            note={teams ? "named groups in your firm" : "—"}
          />
          <StatCard
            icon={CalendarCheck}
            value={services ? services.length : "—"}
            label="Services"
            note={services ? "in the catalogue" : "—"}
          />
        </div>
      </section>

      {/* Quick links to the main modules. */}
      <section aria-label="Quick links">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Quick links
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          {QUICK_LINKS.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className="group rounded-[14px] border border-black/10 bg-card px-[18px] py-4 transition-colors hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime"
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2.5 text-[14.5px] font-semibold">
                  <link.icon className="size-[18px] text-muted-foreground" aria-hidden="true" />
                  {link.label}
                </span>
                <ArrowRight
                  className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-black"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
                {link.description}
              </p>
            </Link>
          ))}
        </div>
      </section>

    </div>
  );
}