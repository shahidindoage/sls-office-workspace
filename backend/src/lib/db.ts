import { PrismaPg } from "@prisma/adapter-pg";
import { env } from "../config/env.js";
import { logger } from "./logger.js";
import { PrismaClient } from "../generated/prisma/client.js";

// App queries use the pooled Neon connection string (DATABASE_URL).
// Migrations and the Prisma CLI use DIRECT_URL via prisma.config.ts.
const adapter = new PrismaPg({
  connectionString: env.DATABASE_URL,
  connectionTimeoutMillis: 10_000,
});

// Neon is remote: a typical write transaction takes 3–4 s from a laptop, so Prisma's 5 s
// default interactive-transaction timeout turned slow-but-healthy requests into 500s.
export const prisma = new PrismaClient({ adapter, transactionOptions: { maxWait: 10_000, timeout: 30_000 } });

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Neon's free tier pauses when idle; the first query can take a second or two.
 * Retry the initial connection a few times before giving up.
 */
export async function connectWithRetry(attempts = 5, delayMs = 1500): Promise<void> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return;
    } catch (error) {
      lastError = error;
      logger.warn({ attempt, attempts }, "Database connection failed, retrying");
      if (attempt < attempts) await sleep(delayMs * attempt);
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Database connection failed");
}

export class DatabaseUnavailableError extends Error {
  readonly code = "DB_UNAVAILABLE";

  constructor(cause?: unknown) {
    super("Database is not reachable");
    this.name = "DatabaseUnavailableError";
    this.cause = cause;
  }
}

export async function isDatabaseReachable(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch (error) {
    logger.error({ err: error }, "Health check: database not reachable");
    return false;
  }
}
