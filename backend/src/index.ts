import { env } from "./config/env.js";
import { connectWithRetry, prisma } from "./lib/db.js";
import { logger } from "./lib/logger.js";
import { createApp } from "./server.js";

async function main(): Promise<void> {
  await connectWithRetry();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`Backend listening on http://localhost:${env.PORT}${"/api/v1"}`);
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutting down");
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
    // Force exit if connections hang
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch(async (error) => {
  logger.fatal({ err: error }, "Failed to start backend");
  await prisma.$disconnect().catch(() => undefined);
  process.exit(1);
});
