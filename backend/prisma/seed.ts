import "dotenv/config";
import { env } from "../src/config/env.js";
import { prisma } from "../src/lib/db.js";

const defaultSettings: Record<string, unknown> = {
  "office.working_hours": { start: "09:30", end: "18:30", timezone: env.APP_TIMEZONE },
  "reminders.thresholds": { dueSoonDays: 2, overdueEscalateDays: 3 },
  "office.announcement": { text: "", from: null, to: null },
};

async function main(): Promise<void> {
  for (const [key, value] of Object.entries(defaultSettings)) {
    await prisma.appSetting.upsert({
      where: { key },
      create: { key, value: value as object },
      update: {},
    });
  }
  console.log(`Seed complete: ${Object.keys(defaultSettings).length} app_settings rows.`);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
