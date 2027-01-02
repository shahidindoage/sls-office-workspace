import cors from "cors";
import express, { type Express, type Request, type Response } from "express";
import { pinoHttp } from "pino-http";
import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { errorHandler } from "./middleware/error.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { usersRouter } from "./modules/users/users.routes.js";
import { staffRouter } from "./modules/staff/staff.routes.js";
import { teamsRouter } from "./modules/teams/teams.routes.js";
import { servicesRouter } from "./modules/services/services.routes.js";
import { holidaysRouter } from "./modules/holidays/holidays.routes.js";
import { settingsRouter } from "./modules/settings/settings.routes.js";
import { clientsRouter } from "./modules/clients/clients.routes.js";
import { filesRouter } from "./modules/files/files.routes.js";
import { notificationsRouter } from "./modules/notifications/notifications.routes.js";
import { tasksRouter } from "./modules/tasks/tasks.routes.js";
import { recurringRouter } from "./modules/recurring/recurring.routes.js";
import { myDayRouter } from "./modules/myday/myday.routes.js";
import { auditRouter } from "./modules/audit/audit.routes.js";
import { remindersRouter } from "./modules/reminders/reminders.routes.js";

export const API_BASE = "/api/v1";

export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");

   // Keep-alive for cron-job.org: no login, no database, not logged
  app.get("/ping", (_req: Request, res: Response) => {
    res.status(200).type("text/plain").send("ok");
  });

  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url === `${API_BASE}/health` },
    }),
  );

  app.use(
    cors({
      origin: env.WEB_ORIGIN,
      credentials: true,
    }),
  );

  app.use(express.json({ limit: "1mb" }));

  app.use(API_BASE, healthRouter);
  app.use(API_BASE, authRouter);
  app.use(API_BASE, usersRouter);
  app.use(API_BASE, staffRouter);
  app.use(API_BASE, teamsRouter);
  app.use(API_BASE, servicesRouter);
  app.use(API_BASE, holidaysRouter);
  app.use(API_BASE, settingsRouter);
  app.use(API_BASE, clientsRouter);
  app.use(API_BASE, filesRouter);
  app.use(API_BASE, notificationsRouter);
  app.use(API_BASE, tasksRouter);
  app.use(API_BASE, recurringRouter);
  app.use(API_BASE, myDayRouter);
  app.use(API_BASE, auditRouter);
  app.use(API_BASE, remindersRouter);

  // 404 for unknown API routes
  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found" } });
  });

  app.use(errorHandler);

  return app;
}
