import pino from "pino";
import { env, isDevelopment } from "../config/env.js";

export const logger = pino({
  level: isDevelopment ? "debug" : "info",
  redact: {
    paths: [
      "req.headers.cookie",
      "req.headers.authorization",
      "password",
      "passwordHash",
      "token",
      "*.password",
      "*.passwordHash",
      "*.token",
    ],
    censor: "[redacted]",
  },
  base: { service: "sls-backend", env: env.NODE_ENV },
});
