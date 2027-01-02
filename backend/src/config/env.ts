import "dotenv/config";
import pino from "pino";
import { z } from "zod";

const booleanString = z
  .enum(["true", "false"])
  .transform((v) => v === "true");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  WEB_ORIGIN: z.url().default("http://localhost:5173"),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required (pooled Neon connection string)"),
  DIRECT_URL: z.string().min(1, "DIRECT_URL is required (direct Neon connection string)"),

  SESSION_SECRET: z.string().min(16, "SESSION_SECRET must be at least 16 characters"),
  SESSION_COOKIE_NAME: z.string().min(1).default("sls_session"),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(7),
  SESSION_IDLE_HOURS: z.coerce.number().int().positive().default(12),
  LOGIN_MAX_FAILURES: z.coerce.number().int().positive().default(5),
  LOGIN_LOCK_MINUTES: z.coerce.number().int().positive().default(15),
  APP_TIMEZONE: z.string().default("Asia/Kolkata"),
  ALLOW_DB_RESET: booleanString.default(false),

  STORAGE_DRIVER: z.enum(["local", "r2"]).default("local"),
  STORAGE_LOCAL_DIR: z.string().default("./storage"),
  MAX_UPLOAD_MB: z.coerce.number().int().positive().default(25),

  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().optional(),

  // --- Background jobs (Module 1.6, pg-boss) ---
  // Unset: on outside production, off in production. A running queue keeps Neon awake.
  JOBS_ENABLED: booleanString.optional(),
  JOBS_POLL_SECONDS: z.coerce.number().int().min(2).max(300).default(30),
  JOBS_SCAN_MINUTES: z.coerce.number().int().min(1).max(59).default(5),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    // Use the logger directly: the logger itself reads env.
    pino({ level: "error" }).fatal(`Invalid environment configuration:\n${issues}`);
    process.exit(1);
  }

  return result.data;
}

export const env: Env = loadEnv();

export const isProduction = env.NODE_ENV === "production";
export const isDevelopment = env.NODE_ENV === "development";

export const jobsEnabled = env.JOBS_ENABLED ?? env.NODE_ENV !== "production";
