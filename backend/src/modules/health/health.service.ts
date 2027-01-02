import { isDatabaseReachable } from "../../lib/db.js";
import { jobsStatus, type JobsStatus } from "../../lib/jobs.js";

export interface HealthResult {
  status: "ok" | "degraded";
  service: string;
  database: "ok" | "unreachable";
  /** Background queue: starting, running, switched off by JOBS_ENABLED=false, or failed to start. */
  jobs: JobsStatus;
  time: string;
  uptimeSeconds: number;
}

export async function checkHealth(): Promise<HealthResult> {
  const dbOk = await isDatabaseReachable();

  return {
    status: dbOk ? "ok" : "degraded",
    service: "sls-backend",
    database: dbOk ? "ok" : "unreachable",
    jobs: jobsStatus(),
    time: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
  };
}
