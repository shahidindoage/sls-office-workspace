import { isDatabaseReachable } from "../../lib/db.js";

export interface HealthResult {
  status: "ok" | "degraded";
  service: string;
  database: "ok" | "unreachable";
  time: string;
  uptimeSeconds: number;
}

export async function checkHealth(): Promise<HealthResult> {
  const dbOk = await isDatabaseReachable();

  return {
    status: dbOk ? "ok" : "degraded",
    service: "sls-backend",
    database: dbOk ? "ok" : "unreachable",
    time: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
  };
}
