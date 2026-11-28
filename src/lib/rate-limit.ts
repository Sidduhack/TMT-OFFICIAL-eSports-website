import { one } from "./db";

export type RateLimitResult = { allowed: boolean; remaining: number; retryAfterSeconds: number };

/**
 * Fixed-window rate limiter backed by D1 (works across worker isolates).
 * Used to slow down credential stuffing and upload spam.
 */
export async function rateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - windowSeconds;

  const row = await one<{ attempts: number; window_start: number }>(
    `INSERT INTO rate_limits (key, attempts, window_start)
     VALUES (?, 1, ?)
     ON CONFLICT(key) DO UPDATE SET
       attempts = CASE WHEN rate_limits.window_start < ? THEN 1 ELSE rate_limits.attempts + 1 END,
       window_start = CASE WHEN rate_limits.window_start < ? THEN ? ELSE rate_limits.window_start END
     RETURNING attempts, window_start`,
    key,
    now,
    windowStart,
    windowStart,
    now
  );

  const attempts = row?.attempts ?? 1;
  const started = row?.window_start ?? now;
  return {
    allowed: attempts <= limit,
    remaining: Math.max(0, limit - attempts),
    retryAfterSeconds: Math.max(1, started + windowSeconds - now),
  };
}

export async function clearRateLimit(key: string): Promise<void> {
  const { execute } = await import("./db");
  await execute("DELETE FROM rate_limits WHERE key = ?", key);
}
