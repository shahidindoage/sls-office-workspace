import "dotenv/config";
import argon2 from "argon2";
import { env } from "../src/config/env.js";
import { prisma } from "../src/lib/db.js";
import { parseDateKey } from "../src/lib/time.js";

const defaultSettings: Record<string, unknown> = {
  "office.working_hours": { start: "09:30", end: "18:30", timezone: env.APP_TIMEZONE },
  "reminders.thresholds": { dueSoonDays: 2, overdueEscalateDays: 3 },
  "office.announcement": { text: "", from: null, to: null },
};

const DEV_PASSWORD = "Password@123";

// --- Module 1.2: teams, staff, services -------------------------------------------------

type StaffRole = "PARTNER" | "MANAGER_TL" | "TEAM_MEMBER" | "HR_ADMIN";

const seedTeams = [
  { name: "GST & Compliance", tl: "manager" },
  { name: "Accounts & Audit", tl: "manager2" },
];

interface SeedStaff {
  loginId: string;
  fullName: string;
  role: StaffRole;
  employeeCode: string;
  /** Team name from `seedTeams`. */
  team?: string;
  /** Login id of the reporting TL. Team leads are listed before their members. */
  tl?: string;
  skills?: string[];
  joinedOn: string;
  /** Only set for staff who have left. */
  status?: "INACTIVE";
}

// 1 partner, 2 team leads, 6 team members and 1 HR. member6 has left the firm.
const seedStaff: SeedStaff[] = [
  {
    loginId: "partner",
    fullName: "Rakesh Shah",
    role: "PARTNER",
    employeeCode: "SLS-001",
    skills: ["Statutory Audit", "Income Tax Audit"],
    joinedOn: "2015-04-01",
  },
  {
    loginId: "manager",
    fullName: "Meera Iyer",
    role: "MANAGER_TL",
    employeeCode: "SLS-002",
    team: "GST & Compliance",
    skills: ["GST", "TDS"],
    joinedOn: "2018-06-11",
  },
  {
    loginId: "manager2",
    fullName: "Rahul Verma",
    role: "MANAGER_TL",
    employeeCode: "SLS-003",
    team: "Accounts & Audit",
    skills: ["Accounts", "Statutory Audit"],
    joinedOn: "2019-02-04",
  },
  {
    loginId: "hradmin",
    fullName: "Priya Nair",
    role: "HR_ADMIN",
    employeeCode: "SLS-004",
    joinedOn: "2020-01-06",
  },
  {
    loginId: "member",
    fullName: "Arjun Mehta",
    role: "TEAM_MEMBER",
    employeeCode: "SLS-005",
    team: "GST & Compliance",
    tl: "manager",
    skills: ["GST", "TDS"],
    joinedOn: "2023-07-03",
  },
  {
    loginId: "member2",
    fullName: "Sneha Kulkarni",
    role: "TEAM_MEMBER",
    employeeCode: "SLS-006",
    team: "GST & Compliance",
    tl: "manager",
    skills: ["GST"],
    joinedOn: "2024-01-08",
  },
  {
    loginId: "member3",
    fullName: "Vikram Rao",
    role: "TEAM_MEMBER",
    employeeCode: "SLS-007",
    team: "GST & Compliance",
    tl: "manager",
    skills: ["TDS", "ROC"],
    joinedOn: "2024-03-11",
  },
  {
    loginId: "member4",
    fullName: "Divya Menon",
    role: "TEAM_MEMBER",
    employeeCode: "SLS-008",
    team: "Accounts & Audit",
    tl: "manager2",
    skills: ["Accounts", "Payroll"],
    joinedOn: "2022-08-01",
  },
  {
    loginId: "member5",
    fullName: "Karan Singh",
    role: "TEAM_MEMBER",
    employeeCode: "SLS-009",
    team: "Accounts & Audit",
    tl: "manager2",
    skills: ["Accounts", "Income Tax Returns"],
    joinedOn: "2023-11-06",
  },
  {
    loginId: "member6",
    fullName: "Anita Joshi",
    role: "TEAM_MEMBER",
    employeeCode: "SLS-010",
    team: "Accounts & Audit",
    tl: "manager2",
    skills: ["Income Tax Returns"],
    joinedOn: "2021-05-10",
    status: "INACTIVE",
  },
];

const seedServices = [
  { code: "GST", name: "GST", frequency: "MONTHLY" },
  { code: "TDS", name: "TDS / TCS", frequency: "QUARTERLY" },
  { code: "ROC", name: "ROC Filings", frequency: "YEARLY" },
  { code: "ACCOUNTS", name: "Accounts", frequency: "MONTHLY" },
  { code: "BS_PL", name: "Balance Sheet & P&L", frequency: "YEARLY" },
  { code: "CASH_FLOW", name: "Cash Flow Statement", frequency: "YEARLY" },
  { code: "ITR", name: "Income Tax Returns", frequency: "YEARLY" },
  { code: "IT_AUDIT", name: "Income Tax Audit", frequency: "YEARLY" },
  { code: "STAT_AUDIT", name: "Statutory Audit", frequency: "YEARLY" },
  { code: "PAYROLL", name: "Payroll", frequency: "MONTHLY" },
] as const;

// --- Client logins (Module 1.1) — clients have no staff record --------------------------

const seedClientUsers = [
  { loginId: "client1", email: "client1@example.com", role: "CLIENT" },
  { loginId: "clientrep1", email: "clientrep1@example.com", role: "CLIENT_REP" },
] as const;

async function main(): Promise<void> {
  for (const [key, value] of Object.entries(defaultSettings)) {
    await prisma.appSetting.upsert({
      where: { key },
      create: { key, value: value as object },
      update: {},
    });
  }
  console.log(`Seeded ${Object.keys(defaultSettings).length} app_settings rows.`);

  const passwordHash = await argon2.hash(DEV_PASSWORD);

  // Teams (re-seeding keeps the team and its TL as they are)
  const teamIdByName = new Map<string, string>();
  for (const team of seedTeams) {
    const existing = await prisma.team.findFirst({
      where: { name: team.name, deletedAt: null },
      select: { id: true },
    });
    const row =
      existing ??
      (await prisma.team.create({ data: { name: team.name }, select: { id: true } }));
    teamIdByName.set(team.name, row.id);
  }

  // Staff with a linked login each
  const staffIdByLogin = new Map<string, string>();
  for (const member of seedStaff) {
    const email = `${member.loginId}@sls.local`;

    const user = await prisma.user.upsert({
      where: { loginId: member.loginId },
      create: {
        loginId: member.loginId,
        email,
        role: member.role,
        userType: "STAFF",
        passwordHash,
        isActive: true,
        mustChangePassword: false,
      },
      // Keep the password and must-change flag. `isActive` follows the staff status below.
      update: { email, role: member.role, userType: "STAFF" },
      select: { id: true },
    });

    const staffFields = {
      employeeCode: member.employeeCode,
      fullName: member.fullName,
      email,
      role: member.role,
      teamId: member.team ? (teamIdByName.get(member.team) ?? null) : null,
      tlStaffId: member.tl ? (staffIdByLogin.get(member.tl) ?? null) : null,
      skills: member.skills ?? [],
      joinedOn: parseDateKey(member.joinedOn),
    };

    const staff = await prisma.staff.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...staffFields, status: member.status ?? "ACTIVE" },
      // Keep the status, so a deactivation you tested survives a re-seed.
      update: staffFields,
      select: { id: true, status: true },
    });
    staffIdByLogin.set(member.loginId, staff.id);

    // Keep the login in step with the staff record (same rule as the staff service).
    await prisma.user.update({
      where: { id: user.id },
      data: { isActive: staff.status === "ACTIVE" },
    });
  }

  // Team leads — only for a team that has no TL yet
  for (const team of seedTeams) {
    await prisma.team.updateMany({
      where: { id: teamIdByName.get(team.name) ?? "", tlStaffId: null },
      data: { tlStaffId: staffIdByLogin.get(team.tl) ?? null },
    });
  }

  // Service catalog
  for (const service of seedServices) {
    const existing = await prisma.service.findFirst({
      where: { code: service.code, deletedAt: null },
      select: { id: true },
    });
    if (existing) {
      await prisma.service.update({
        where: { id: existing.id },
        data: { name: service.name, frequency: service.frequency },
      });
    } else {
      await prisma.service.create({ data: { ...service } });
    }
  }

  // Client logins
  for (const user of seedClientUsers) {
    await prisma.user.upsert({
      where: { loginId: user.loginId },
      create: { ...user, userType: "CLIENT", passwordHash, isActive: true, mustChangePassword: false },
      update: { email: user.email, role: user.role, userType: "CLIENT", isActive: true },
    });
  }

  console.log("");
  console.log(`Seeded ${seedTeams.length} teams, ${seedStaff.length} staff, ${seedServices.length} services.`);
  console.log(`Dev password for all logins: ${DEV_PASSWORD}`);
  for (const member of seedStaff) {
    const team = member.team ? ` team=${member.team}` : "";
    const status = member.status ? ` [${member.status}]` : "";
    console.log(`  - ${member.loginId.padEnd(12)} ${member.role.padEnd(12)} ${member.fullName}${team}${status}`);
  }
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
