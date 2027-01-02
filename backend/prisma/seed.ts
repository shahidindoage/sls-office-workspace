import "dotenv/config";
import argon2 from "argon2";
import { env } from "../src/config/env.js";
import { prisma } from "../src/lib/db.js";
import { formatNumber, nextNumber, nextFormattedNumber } from "../src/lib/counters.js";
import { dateKey, istDateKey, parseDateKey } from "../src/lib/time.js";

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

// Module 1.7 — starter checklists (version 1). `true` = the checkpoint ends in a filing, so evidence is expected.
const seedChecklists: { serviceCode: string; checkpoints: [title: string, needsEvidence: boolean][] }[] = [
  { serviceCode: "GST", checkpoints: [["GSTR-1 preparation", false], ["GSTR-2B reconciliation", false], ["GSTR-3B payment and filing", true], ["Filing acknowledgement", true]] },
  { serviceCode: "TDS", checkpoints: [["TDS / TCS computation", false], ["Challan payment", true], ["Quarterly return (24Q / 26Q)", true]] },
  { serviceCode: "ROC", checkpoints: [["Form applicability check", false], ["Preparation of forms", false], ["Director review and signing", false], ["Filing on MCA", true]] },
  { serviceCode: "ACCOUNTS", checkpoints: [["Bank reconciliation", false], ["Cash verification", false], ["Debtors and creditors", false], ["Accruals and provisions", false], ["Books closed", false]] },
  { serviceCode: "BS_PL", checkpoints: [["Schedules prepared", false], ["Balance Sheet and P&L drafted", false], ["Partner review", false]] },
  { serviceCode: "CASH_FLOW", checkpoints: [["Cash flow statement prepared", false], ["Review", false]] },
  { serviceCode: "ITR", checkpoints: [["Tax computation", false], ["Return prepared", false], ["Return filed", true]] },
  { serviceCode: "IT_AUDIT", checkpoints: [["Audit programme", false], ["Form 3CA / 3CB and 3CD", false], ["Report signing (DSC)", false], ["Report uploaded with the return", true]] },
  { serviceCode: "STAT_AUDIT", checkpoints: [["Audit planning", false], ["Fieldwork and working papers", false], ["Financial statements and report", false], ["Report signed", true]] },
  { serviceCode: "PAYROLL", checkpoints: [["Payroll run", false], ["Salary disbursement", false], ["PF, ESI and TDS payments", true], ["Registers updated", false]] },
];

/** One active version 1 checklist per service, only for services that have no checklist yet. */
async function seedTemplates(): Promise<number> {
  let created = 0;
  for (const template of seedChecklists) {
    const existing = await prisma.serviceTemplate.findFirst({ where: { serviceCode: template.serviceCode }, select: { id: true } });
    if (existing) continue;
    const name = seedServices.find((service) => service.code === template.serviceCode)?.name ?? template.serviceCode;
    await prisma.serviceTemplate.create({
      data: {
        serviceCode: template.serviceCode,
        version: 1,
        name: `${name} checklist`,
        checkpoints: {
          create: template.checkpoints.map(([title, needsEvidence], index) => ({ seq: index + 1, title, needsEvidence })),
        },
      },
    });
    created += 1;
  }
  return created;
}

// --- Module 1.3: sample clients ---------------------------------------------------------
// PANs, GSTINs, TANs and CINs below are synthetic but in valid format, so the validators can be tried on them.

type EntityType = "COMPANY" | "LLP" | "PARTNERSHIP" | "PROPRIETOR";

interface SeedClient {
  legalName: string;
  tradeName?: string;
  entityType: EntityType;
  /** Builds the synthetic PAN, GSTIN, TAN and CIN. */
  n: number;
  gstState: string;
  state: string;
  city: string;
  /** Login ids of the assigned TL and default TM (the partner is always `partner`). */
  tl: string;
  tm: string;
  services: string[];
  startPeriod: string;
  contacts: { name: string; designation: string; main?: boolean }[];
  people: { name: string; role: "DIRECTOR" | "PARTNER" | "SHAREHOLDER"; pct?: number }[];
  status?: "ARCHIVED";
}

const contact = (name: string, designation: string, main = true) => ({ name, designation, main });
const person = (name: string, role: "DIRECTOR" | "PARTNER" | "SHAREHOLDER", pct?: number) => ({ name, role, pct });

const sampleClients: SeedClient[] = [
  {
    legalName: "Sunrise Textiles Private Limited", tradeName: "Sunrise Textiles", entityType: "COMPANY",
    n: 1, gstState: "27", state: "Maharashtra", city: "Mumbai", tl: "manager", tm: "member",
    services: ["GST", "TDS", "ACCOUNTS", "STAT_AUDIT"], startPeriod: "2026-04",
    contacts: [contact("Anil Deshmukh", "Chief Financial Officer"), contact("Kavita Rao", "Accounts Manager", false)],
    people: [person("Rohan Deshmukh", "DIRECTOR", 60), person("Sunita Deshmukh", "DIRECTOR", 40)],
  },
  {
    legalName: "GreenLeaf Organic Foods LLP", tradeName: "GreenLeaf", entityType: "LLP",
    n: 2, gstState: "29", state: "Karnataka", city: "Bengaluru", tl: "manager2", tm: "member4",
    services: ["ACCOUNTS", "PAYROLL", "STAT_AUDIT", "BS_PL"], startPeriod: "FY2026-27",
    contacts: [contact("Naveen Hegde", "Managing Partner")],
    people: [person("Naveen Hegde", "PARTNER", 50), person("Lakshmi Hegde", "PARTNER", 50)],
  },
  {
    legalName: "Mehta Brothers Trading", entityType: "PARTNERSHIP",
    n: 3, gstState: "24", state: "Gujarat", city: "Ahmedabad", tl: "manager", tm: "member2",
    services: ["GST", "TDS", "ITR"], startPeriod: "2026-04",
    contacts: [contact("Haresh Mehta", "Partner"), contact("Jignesh Mehta", "Partner", false)],
    people: [person("Haresh Mehta", "PARTNER", 50), person("Jignesh Mehta", "PARTNER", 50)],
  },
  {
    legalName: "BlueWave Technologies Private Limited", entityType: "COMPANY",
    n: 4, gstState: "27", state: "Maharashtra", city: "Pune", tl: "manager2", tm: "member5",
    services: ["ACCOUNTS", "ROC", "IT_AUDIT", "PAYROLL"], startPeriod: "FY2026-27",
    contacts: [contact("Farah Khan", "Finance Head")],
    people: [person("Aditya Kulkarni", "DIRECTOR", 55), person("Farah Khan", "DIRECTOR", 20), person("Neha Kulkarni", "SHAREHOLDER", 25)],
  },
  {
    legalName: "Shree Ganesh Sweets", tradeName: "Shree Ganesh Sweets", entityType: "PROPRIETOR",
    n: 5, gstState: "07", state: "Delhi", city: "New Delhi", tl: "manager", tm: "member3",
    services: ["GST", "ACCOUNTS", "ITR"], startPeriod: "2026-04",
    contacts: [contact("Ganesh Sharma", "Proprietor")],
    people: [person("Ganesh Sharma", "SHAREHOLDER", 100)],
  },
  {
    legalName: "Riverstone Infra Private Limited", entityType: "COMPANY",
    n: 6, gstState: "36", state: "Telangana", city: "Hyderabad", tl: "manager2", tm: "member4",
    services: ["STAT_AUDIT", "BS_PL", "CASH_FLOW", "ROC"], startPeriod: "FY2026-27",
    contacts: [contact("Prasad Reddy", "Director (Finance)")],
    people: [person("Prasad Reddy", "DIRECTOR", 70), person("Anitha Reddy", "DIRECTOR", 30)],
  },
  {
    legalName: "Ananya Fashion Studio", tradeName: "Ananya Fashion", entityType: "PROPRIETOR",
    n: 7, gstState: "33", state: "Tamil Nadu", city: "Chennai", tl: "manager", tm: "member2",
    services: ["GST", "ITR"], startPeriod: "2026-04",
    contacts: [contact("Ananya Iyer", "Proprietor")],
    people: [person("Ananya Iyer", "SHAREHOLDER", 100)],
  },
  {
    legalName: "VitalCare Hospitals Private Limited", entityType: "COMPANY",
    n: 8, gstState: "29", state: "Karnataka", city: "Mysuru", tl: "manager2", tm: "member5",
    services: ["PAYROLL", "TDS", "STAT_AUDIT", "ACCOUNTS"], startPeriod: "FY2026-27",
    contacts: [contact("Dr. Sanjay Pai", "Managing Director"), contact("Rekha S.", "HR Manager", false)],
    people: [person("Dr. Sanjay Pai", "DIRECTOR", 65), person("Vasanth Pai", "DIRECTOR", 35)],
  },
  {
    legalName: "Nimbus Learning Solutions Private Limited", entityType: "COMPANY",
    n: 9, gstState: "27", state: "Maharashtra", city: "Navi Mumbai", tl: "manager", tm: "member",
    services: ["ROC", "GST", "TDS"], startPeriod: "2026-04",
    contacts: [contact("Siddharth Joshi", "CEO")],
    people: [person("Siddharth Joshi", "DIRECTOR", 80), person("Meera Joshi", "SHAREHOLDER", 20)],
  },
  {
    legalName: "Hari Om Logistics", entityType: "PARTNERSHIP",
    n: 10, gstState: "24", state: "Gujarat", city: "Surat", tl: "manager2", tm: "member4",
    services: ["ACCOUNTS", "IT_AUDIT"], startPeriod: "FY2026-27",
    contacts: [contact("Bharat Patel", "Partner")],
    people: [person("Bharat Patel", "PARTNER", 60), person("Mukesh Patel", "PARTNER", 40)],
  },
  {
    legalName: "Silverline Jewellers LLP", tradeName: "Silverline", entityType: "LLP",
    n: 11, gstState: "07", state: "Delhi", city: "New Delhi", tl: "manager", tm: "member3",
    services: ["GST", "ITR", "BS_PL"], startPeriod: "2026-04",
    contacts: [contact("Rajesh Agarwal", "Designated Partner")],
    people: [person("Rajesh Agarwal", "PARTNER", 75), person("Pooja Agarwal", "PARTNER", 25)],
  },
  {
    // A client that has left: archived and kept for history.
    legalName: "Coastal Marine Industries Private Limited", entityType: "COMPANY",
    n: 12, gstState: "33", state: "Tamil Nadu", city: "Chennai", tl: "manager2", tm: "member5",
    services: ["STAT_AUDIT", "ROC"], startPeriod: "FY2024-25",
    contacts: [contact("Vijay Kumar", "Director")],
    people: [person("Vijay Kumar", "DIRECTOR", 100)],
    status: "ARCHIVED",
  },
];

const syntheticPan = (n: number) => `ZZZCP${String(n).padStart(4, "0")}K`;
const syntheticGstin = (state: string, n: number) => `${state}${syntheticPan(n)}1ZA`;
const syntheticTan = (n: number) => `ZZZZ${String(10000 + n)}A`;
const syntheticCin = (n: number) => `U${String(10000 + n)}MH2012PTC${String(900000 + n)}`;
const syntheticLlpin = (n: number) => String(1000200 + n);

const emailFor = (client: SeedClient, name: string) => {
  const who = name.toLowerCase().replace(/[^a-z ]/g, "").trim().split(/\s+/).join(".");
  return `${who}@${client.legalName.toLowerCase().split(" ")[0]}.example.com`;
};

async function seedClients(staffIdByLogin: Map<string, string>): Promise<number> {
  const year = Number(istDateKey().slice(0, 4));
  let created = 0;

  for (const client of sampleClients) {
    // A client that already exists is left alone, so your edits and archives survive a re-seed.
    const existing = await prisma.client.findFirst({ where: { legalName: client.legalName }, select: { id: true } });
    if (existing) continue;

    await prisma.$transaction(async (tx) => {
      // The client code comes from the counters table, exactly as it does in the app.
      const number = await nextNumber(tx, "CLT", year);
      await tx.client.create({
        data: {
          clientCode: formatNumber("CLT", year, number),
          legalName: client.legalName,
          tradeName: client.tradeName ?? null,
          entityType: client.entityType,
          pan: syntheticPan(client.n),
          tan: syntheticTan(client.n),
          cinLlpin:
            client.entityType === "COMPANY"
              ? syntheticCin(client.n)
              : client.entityType === "LLP"
                ? syntheticLlpin(client.n)
                : null,
          status: client.status ?? "ACTIVE",
          archivedAt: client.status === "ARCHIVED" ? new Date() : null,
          partnerStaffId: staffIdByLogin.get("partner") ?? null,
          tlStaffId: staffIdByLogin.get(client.tl) ?? null,
          defaultTmStaffId: staffIdByLogin.get(client.tm) ?? null,
          addressLine1: `${client.n * 7}, ${client.city} Main Road`,
          city: client.city,
          state: client.state,
          pincode: String(400000 + client.n),
          startPeriod: client.startPeriod,
          registrations: {
            create: [
              { type: "GST", number: syntheticGstin(client.gstState, client.n), state: client.state },
              { type: "TAN", number: syntheticTan(client.n) },
            ],
          },
          contacts: {
            create: client.contacts.map((item) => ({
              name: item.name,
              designation: item.designation,
              email: emailFor(client, item.name),
              phone: `+91 98${String(10000000 + client.n * 137)}`,
              isMain: item.main ?? false,
            })),
          },
          people: {
            create: client.people.map((item) => ({
              name: item.name,
              role: item.role,
              shareholdingPct: item.pct ?? null,
              panDin: item.role === "DIRECTOR" ? `00${String(100000 + client.n * 10)}` : null,
            })),
          },
          services: {
            create: client.services.map((code) => ({ serviceCode: code, startPeriod: client.startPeriod })),
          },
        },
      });
    });
    created++;
  }
  return created;
}

// --- Client logins (Module 1.1) — clients have no staff record --------------------------

const seedClientUsers = [
  { loginId: "client1", email: "client1@example.com", role: "CLIENT" },
  { loginId: "clientrep1", email: "clientrep1@example.com", role: "CLIENT_REP" },
] as const;


async function seedTasks(staffIdByLogin: Map<string, string>): Promise<number> {
  const existingCount = await prisma.task.count();
  if (existingCount > 0) return 0;

  const clientRows = await prisma.client.findMany({
    where: { status: "ACTIVE" },
    orderBy: { clientCode: "asc" },
    take: 6,
    select: { id: true, legalName: true },
  });
  const assignments = [
    { title: "Prepare GST reconciliation", stage: "IN_PROGRESS" as const, assignee: "member", reviewer: "manager", client: clientRows[0]?.id, priority: "HIGH" as const },
    { title: "Collect bank statements", stage: "WAITING_FOR_CLIENT" as const, assignee: "member4", reviewer: "manager2", client: clientRows[1]?.id, priority: "MEDIUM" as const },
    { title: "Review statutory audit working papers", stage: "IN_REVIEW" as const, assignee: "member2", reviewer: "manager", client: clientRows[2]?.id, priority: "URGENT" as const },
    { title: "Internal office process follow-up", stage: "TODO" as const, assignee: "member5", reviewer: "manager2", client: undefined, priority: "LOW" as const },
  ];
  let created = 0;
  for (const item of assignments) {
    const assigneeId = staffIdByLogin.get(item.assignee);
    const reviewerId = staffIdByLogin.get(item.reviewer);
    if (!assigneeId || !reviewerId) continue;
    const taskNo = await nextFormattedNumber(prisma, "TSK", new Date().getFullYear());
    const row = await prisma.task.create({
      data: {
        taskNo,
        title: item.title,
        clientId: item.client,
        createdBy: staffIdByLogin.get("partner") ? (await prisma.staff.findUniqueOrThrow({ where: { id: staffIdByLogin.get("partner") }, select: { userId: true } })).userId! : assigneeId,
        assigneeId,
        reviewerId,
        priority: item.priority,
        source: "INTERNAL",
        stage: item.stage,
        targetDate: parseDateKey(istDateKey(new Date(Date.now() + 7 * 86400000))),
      },
    });
    await prisma.taskStageHistory.create({ data: { taskId: row.id, fromStage: null, toStage: "TODO", byUserId: row.createdBy } });
    if (item.stage !== "TODO") {
      await prisma.taskStageHistory.create({ data: { taskId: row.id, fromStage: "TODO", toStage: item.stage, byUserId: row.createdBy, reason: "Seeded sample workflow stage" } });
    }
    created++;
  }
  return created;
}

// --- Module 1.6: a few sample notifications, so the bell is not empty on a first sign-in --------

async function seedNotifications(userIdByLogin: Map<string, string>): Promise<number> {
  const taskSelect = { id: true, taskNo: true, title: true, targetDate: true } as const;
  const first = await prisma.task.findFirst({ where: { taskNo: { startsWith: "TSK-" } }, orderBy: { taskNo: "asc" }, select: taskSelect });
  if (!first) return 0;
  const second = await prisma.task.findFirst({ where: { taskNo: { startsWith: "TSK-" }, id: { not: first.id } }, orderBy: { taskNo: "asc" }, select: taskSelect });

  const label = (task: { taskNo: string; title: string }) => `${task.taskNo} ${task.title}`;
  const samples = [
    { key: "SEED:ASSIGNED", login: "member", type: "ASSIGNED" as const, task: first, title: `New task: ${label(first)}`, body: `${label(first)} has been assigned to you. (Sample notification.)` },
    {
      key: "SEED:DUE_SOON",
      login: "member",
      type: "DUE_SOON" as const,
      task: first,
      title: `Due soon: ${label(first)}`,
      body: first.targetDate ? `This task is due on ${dateKey(first.targetDate)}. (Sample notification.)` : "This task is due soon.",
    },
    ...(second
      ? [
          { key: "SEED:REVIEW", login: "manager", type: "REVIEW_REQUESTED" as const, task: second, title: `Review requested: ${label(second)}`, body: `${label(second)} is waiting for your review. (Sample notification.)` },
          { key: "SEED:APPROVAL", login: "partner", type: "APPROVAL_REQUESTED" as const, task: second, title: `Approval requested: ${label(second)}`, body: `${label(second)} needs Partner approval. (Sample notification.)` },
        ]
      : []),
  ];

  let created = 0;
  for (const sample of samples) {
    const userId = userIdByLogin.get(sample.login);
    if (!userId) continue;
    const exists = await prisma.notification.findUnique({ where: { dedupeKey: sample.key }, select: { id: true } });
    if (exists) continue;
    await prisma.notification.create({
      data: { userId, type: sample.type, title: sample.title, body: sample.body, linkUrl: `/tasks/${sample.task.id}`, entityType: "task", entityId: sample.task.id, dedupeKey: sample.key },
    });
    created++;
  }
  return created;
}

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
  const userIdByLogin = new Map<string, string>();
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
    userIdByLogin.set(member.loginId, user.id);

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

  // Sample clients (Module 1.3)
  const clientsCreated = await seedClients(staffIdByLogin);
  const tasksCreated = await seedTasks(staffIdByLogin);
  const notificationsCreated = await seedNotifications(userIdByLogin);
  const templatesCreated = await seedTemplates();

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
  console.log(tasksCreated > 0 ? `Seeded ${tasksCreated} sample tasks across workflow stages.` : "Tasks already present — left them as they are.");
  console.log(notificationsCreated > 0 ? `Seeded ${notificationsCreated} sample notifications.` : "Sample notifications already present.");
  console.log(templatesCreated > 0 ? `Seeded ${templatesCreated} recurring checklists.` : "Recurring checklists already present.");
  console.log(
    clientsCreated > 0
      ? `Seeded ${clientsCreated} sample clients (${sampleClients.length} in total are defined).`
      : "Sample clients already present — left as they are.",
  );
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
