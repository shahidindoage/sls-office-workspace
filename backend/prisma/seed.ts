import "dotenv/config";
import argon2 from "argon2";
import { env } from "../src/config/env.js";
import { prisma } from "../src/lib/db.js";

const defaultSettings: Record<string, unknown> = {
  "office.working_hours": { start: "09:30", end: "18:30", timezone: env.APP_TIMEZONE },
  "reminders.thresholds": { dueSoonDays: 2, overdueEscalateDays: 3 },
  "office.announcement": { text: "", from: null, to: null },
};

const DEV_PASSWORD = "Password@123";

type SeedUser = {
  loginId: string;
  email: string;
  role: "PARTNER" | "MANAGER_TL" | "TEAM_MEMBER" | "HR_ADMIN" | "CLIENT" | "CLIENT_REP";
  userType: "STAFF" | "CLIENT";
};

const seedUsers: SeedUser[] = [
  { loginId: "partner", email: "partner@sls.local", role: "PARTNER", userType: "STAFF" },
  { loginId: "manager", email: "manager@sls.local", role: "MANAGER_TL", userType: "STAFF" },
  { loginId: "member", email: "member@sls.local", role: "TEAM_MEMBER", userType: "STAFF" },
  { loginId: "hradmin", email: "hradmin@sls.local", role: "HR_ADMIN", userType: "STAFF" },
  { loginId: "client1", email: "client1@example.com", role: "CLIENT", userType: "CLIENT" },
  { loginId: "clientrep1", email: "clientrep1@example.com", role: "CLIENT_REP", userType: "CLIENT" },
];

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

  for (const user of seedUsers) {
    await prisma.user.upsert({
      where: { loginId: user.loginId },
      create: {
        loginId: user.loginId,
        email: user.email,
        role: user.role,
        userType: user.userType,
        passwordHash,
        isActive: true,
        mustChangePassword: false,
      },
      update: {
        email: user.email,
        role: user.role,
        userType: user.userType,
        isActive: true,
        // Keep existing password/mustChangePassword on re-seed so local changes are not wiped.
      },
    });
  }

  console.log("");
  console.log("Seeded users (dev password for all: " + DEV_PASSWORD + "):");
  for (const user of seedUsers) {
    console.log(`  - ${user.loginId.padEnd(12)} role=${user.role.padEnd(12)} type=${user.userType}`);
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
