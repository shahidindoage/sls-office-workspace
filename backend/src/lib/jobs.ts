import { PgBoss } from "pg-boss";
import { env, jobsEnabled } from "../config/env.js";
import { logger } from "./logger.js";

/** Queue names. Later modules (DSC expiry, Jarvis) add their own here. */
export const QUEUE_TASK_SCAN = "tasks.scan";
export const QUEUE_EMAIL = "notifications.email";
export const QUEUE_REMINDERS = "reminders.fire";

export type JobsStatus = "starting" | "running" | "disabled" | "error";

export interface JobHandlers {
  /** Due-soon / overdue scan over open tasks (Module 1.6). */
  taskScan: () => Promise<unknown>;
  /** Sends notification emails. An empty list means every delivery still pending. */
  email: (deliveryIds: string[]) => Promise<unknown>;
  /** Notifies reminders whose time has come (Module 2.1). Runs every minute. */
  reminders: () => Promise<unknown>;
}

// pg-boss lives in its own `pgboss` schema (installed by start()) and always uses the direct
// Neon connection: its statements and LISTEN/NOTIFY do not work through the pooler.
let boss: PgBoss | null = null;
let status: JobsStatus = jobsEnabled ? "starting" : "disabled";

export function jobsStatus(): JobsStatus {
  return status;
}

/** Starts the queue, its workers and the repeating schedules. Never throws: the API keeps serving without jobs. */
export async function startJobs(handlers: JobHandlers): Promise<void> {
  if (!jobsEnabled) {
    status = "disabled";
    logger.info("Background jobs disabled (JOBS_ENABLED=false)");
    return;
  }

  try {
    const instance = new PgBoss({
      connectionString: env.DIRECT_URL,
      max: 2,
      application_name: "sls-backend-jobs",
    });
    instance.on("error", (error) => logger.error({ err: error }, "pg-boss error"));
    await instance.start();

    await instance.createQueue(QUEUE_TASK_SCAN);
    await instance.createQueue(QUEUE_REMINDERS);
    await instance.createQueue(QUEUE_EMAIL, { retryLimit: 2, retryDelay: 60, retryBackoff: true });

    const polling = { pollingIntervalSeconds: env.JOBS_POLL_SECONDS };
    await instance.work(QUEUE_TASK_SCAN, polling, async () => {
      await handlers.taskScan();
    });
    await instance.work(QUEUE_REMINDERS, { pollingIntervalSeconds: 5 }, async () => {
      await handlers.reminders();
    });
    await instance.work(QUEUE_EMAIL, { ...polling, batchSize: 20 }, async (jobs) => {
      // A job without ids is the sweep: everything still pending, which includes any specific ids in the batch.
      const ids = jobs.flatMap((job) => deliveryIdsOf(job.data));
      const sweep = jobs.some((job) => deliveryIdsOf(job.data).length === 0);
      await handlers.email(sweep ? [] : ids);
    });

    // Storing the same schedule again on every boot changes nothing (pg-boss docs).
    await instance.schedule(QUEUE_TASK_SCAN, `*/${env.JOBS_SCAN_MINUTES} * * * *`, {}, { tz: env.APP_TIMEZONE });
    await instance.schedule(QUEUE_EMAIL, "*/10 * * * *", {}, { tz: env.APP_TIMEZONE });
    await instance.schedule(QUEUE_REMINDERS, "* * * * *", {}, { tz: env.APP_TIMEZONE });

    boss = instance;
    status = "running";
    logger.info({ pollSeconds: env.JOBS_POLL_SECONDS, scanMinutes: env.JOBS_SCAN_MINUTES }, "Background jobs started");
  } catch (error) {
    status = "error";
    logger.error({ err: error }, "Background jobs could not start; the API keeps serving");
  }
}

export async function stopJobs(): Promise<void> {
  const instance = boss;
  boss = null;
  if (!instance) return;
  try {
    await instance.stop({ graceful: true, timeout: 10_000 });
  } catch (error) {
    logger.warn({ err: error }, "pg-boss stop failed");
  }
  status = "disabled";
}

/** Queue an email job after the business transaction has committed. A lost job is picked up by the sweep. */
export async function enqueueEmails(deliveryIds: string[]): Promise<void> {
  if (!boss || deliveryIds.length === 0) return;
  try {
    await boss.send(QUEUE_EMAIL, { deliveryIds }, { startAfter: 5, retryLimit: 2, retryDelay: 60, retryBackoff: true });
  } catch (error) {
    logger.warn({ err: error, count: deliveryIds.length }, "Could not queue email delivery; the sweep will pick it up");
  }
}

function deliveryIdsOf(data: unknown): string[] {
  const value = (data as { deliveryIds?: unknown } | null)?.deliveryIds;
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
}
