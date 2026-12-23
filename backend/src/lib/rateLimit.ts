import type { NextFunction, Request, RequestHandler, Response } from "express";

/**
 * Tiny fixed-window, per-key rate limiter (single-process app).
 * Protects auth endpoints from credential stuffing / spam. Per-account lockout
 * (in the database) is the primary defence; this is the cheap IP-level backstop.
 * State is in-memory only — a restart resets counters, which is acceptable here.
 */
interface RateLimitOptions {
  windowMs: number;
  max: number;
  /** Defaults to the client IP. Override to key by e.g. IP + loginId. */
  key?: (req: Request) => string;
}

const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit({ windowMs, max, key }: RateLimitOptions): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const id = key ? key(req) : (req.ip ?? "unknown");
    const now = Date.now();
    const bucket = buckets.get(id);

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(id, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    bucket.count += 1;
    if (bucket.count > max) {
      res.setHeader("Retry-After", String(Math.ceil((bucket.resetAt - now) / 1000)));
      res.status(429).json({
        error: { code: "RATE_LIMITED", message: "Too many attempts. Please try again later." },
      });
      return;
    }

    next();
  };
}

/** Test/maintenance helper: drop all counters. Not used by routes. */
export function resetRateLimits(): void {
  buckets.clear();
}
