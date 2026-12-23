import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { defineConfig } from "prisma/config";

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(here, ".env"), quiet: true });

export default defineConfig({
  schema: path.join(here, "prisma", "schema.prisma"),
  migrations: {
    path: path.join(here, "prisma", "migrations"),
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Prisma CLI (migrate, studio, reset) always uses the direct Neon connection.
    // The app itself connects with DATABASE_URL (pooled) via the pg driver adapter.
    url: process.env.DIRECT_URL ?? "",
  },
});
