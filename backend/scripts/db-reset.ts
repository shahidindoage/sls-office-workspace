import "dotenv/config";
import { spawnSync } from "node:child_process";

function refuse(reason: string): never {
  console.error(`db:reset refused: ${reason}`);
  console.error("Nothing was changed. Set ALLOW_DB_RESET=true (local dev branch only) to allow it.");
  process.exit(1);
}

const allow = process.env.ALLOW_DB_RESET;
const nodeEnv = process.env.NODE_ENV ?? "development";
const directUrl = process.env.DIRECT_URL ?? "";
const databaseUrl = process.env.DATABASE_URL ?? "";

if (allow !== "true") {
  refuse('ALLOW_DB_RESET is not "true".');
}
if (nodeEnv === "production") {
  refuse("NODE_ENV is production.");
}
if (!directUrl || !databaseUrl) {
  refuse("DIRECT_URL and DATABASE_URL must be set in backend/.env.");
}
if (directUrl === databaseUrl || !directUrl.includes("-pooler")) {
  // Migrations must go through the direct host, not the pooler.
  console.error("Note: DOUBLE-CHECK that DIRECT_URL is the direct Neon URL and belongs to the dev branch.");
}

function run(command: string, args: string[]): void {
  console.log(`> ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: process.env,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

run("npx", ["prisma", "migrate", "reset", "--force", "--skip-seed"]);
run("npx", ["tsx", "prisma/seed.ts"]);

console.log("Database reset, migrated and seeded.");
