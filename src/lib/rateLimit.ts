import { getUpstashCredentials, runUpstashPipeline } from "./upstashClient.ts";

/**
 * Distributed rate limiter backed by Upstash Redis REST API (via circuit-breaker
 * protected shared client) with bounded in-memory fallback when Upstash is
 * not configured or temporarily unavailable.
 */

interface MemoryBucket {
  count: number;
  resetAt: number;
}

const memoryBuckets = new Map<string, MemoryBucket>();
const MAX_MEMORY_KEYS = 2_000;
const KV_TIMEOUT_MS = 2_500;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
  backend: "upstash" | "memory";
}

function checkMemoryRateLimit(
  bucketKey: string,
  limit: number,
  windowSec: number
): RateLimitResult {
  const now = Date.now();
  const windowMs = windowSec * 1000;
  const existing = memoryBuckets.get(bucketKey);

  if (!existing || existing.resetAt <= now) {
    if (memoryBuckets.size >= MAX_MEMORY_KEYS && !memoryBuckets.has(bucketKey)) {
      const oldest = memoryBuckets.keys().next().value;
      if (oldest) memoryBuckets.delete(oldest);
    }
    memoryBuckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      retryAfterSec: 0,
      backend: "memory",
    };
  }

  existing.count += 1;
  if (existing.count > limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      backend: "memory",
    };
  }

  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.count),
    retryAfterSec: 0,
    backend: "memory",
  };
}

export async function consumeRateLimit(options: {
  namespace: string;
  key: string;
  limit: number;
  windowSec: number;
}): Promise<RateLimitResult> {
  const safeNs = options.namespace.replace(/[^a-zA-Z0-9:_-]/g, "").slice(0, 40);
  const safeKey = options.key.replace(/[^a-zA-Z0-9:._-]/g, "").slice(0, 80) || "anon";
  const redisKey = `bylianiesa:rl:${safeNs}:${safeKey}`;

  const creds = getUpstashCredentials();
  if (creds) {
    const pipeline = await runUpstashPipeline(
      [
        ["INCR", redisKey],
        ["PTTL", redisKey],
      ],
      { creds, timeoutMs: KV_TIMEOUT_MS }
    );

    if (pipeline.ok && pipeline.results.length >= 2 && !pipeline.results[0]?.error) {
      const count = Number(pipeline.results[0]?.result ?? 0);
      let pttl = Number(pipeline.results[1]?.result ?? -1);

      if (count === 1 || pttl < 0) {
        await runUpstashPipeline(
          [["EXPIRE", redisKey, String(options.windowSec)]],
          { creds, timeoutMs: KV_TIMEOUT_MS }
        );
        pttl = options.windowSec * 1000;
      }

      if (count > options.limit) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSec: Math.max(1, Math.ceil(pttl / 1000)),
          backend: "upstash",
        };
      }

      return {
        allowed: true,
        remaining: Math.max(0, options.limit - count),
        retryAfterSec: 0,
        backend: "upstash",
      };
    }
  }

  return checkMemoryRateLimit(redisKey, options.limit, options.windowSec);
}

/**
 * Distributed admin login lockout using Upstash Redis when configured,
 * falling back cleanly to the existing in-memory lockout map.
 */
export async function checkDistributedLoginLockout(
  key: string,
  fallbackCheck: (k: string) => { allowed: boolean; retryAfterSec: number }
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const creds = getUpstashCredentials();
  if (!creds) {
    return fallbackCheck(key);
  }
  const safeKey = key.replace(/[^a-zA-Z0-9:._-]/g, "").slice(0, 64) || "local";
  const lockKey = `bylianiesa:auth:lock:${safeKey}`;
  const res = await runUpstashPipeline([["PTTL", lockKey]], {
    creds,
    timeoutMs: KV_TIMEOUT_MS,
  });
  if (!res.ok || res.results[0]?.error) {
    return fallbackCheck(key);
  }
  const pttl = Number(res.results[0]?.result ?? -2);
  if (pttl > 0) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil(pttl / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export async function recordDistributedLoginFailure(
  key: string,
  fallbackRecord: (k: string) => void
): Promise<void> {
  fallbackRecord(key);
  const creds = getUpstashCredentials();
  if (!creds) return;
  const safeKey = key.replace(/[^a-zA-Z0-9:._-]/g, "").slice(0, 64) || "local";
  const failKey = `bylianiesa:auth:fail:${safeKey}`;
  const lockKey = `bylianiesa:auth:lock:${safeKey}`;
  const windowSec = 15 * 60;

  const res = await runUpstashPipeline(
    [
      ["INCR", failKey],
      ["EXPIRE", failKey, String(windowSec)],
    ],
    { creds, timeoutMs: KV_TIMEOUT_MS }
  );
  const count = Number(res.ok ? res.results[0]?.result ?? 0 : 0);
  if (count >= 8) {
    await runUpstashPipeline([["SET", lockKey, "1", "EX", String(windowSec)]], {
      creds,
      timeoutMs: KV_TIMEOUT_MS,
    });
  }
}

export async function clearDistributedLoginFailures(
  key: string,
  fallbackClear: (k: string) => void
): Promise<void> {
  fallbackClear(key);
  const creds = getUpstashCredentials();
  if (!creds) return;
  const safeKey = key.replace(/[^a-zA-Z0-9:._-]/g, "").slice(0, 64) || "local";
  await runUpstashPipeline(
    [
      ["DEL", `bylianiesa:auth:fail:${safeKey}`],
      ["DEL", `bylianiesa:auth:lock:${safeKey}`],
    ],
    { creds, timeoutMs: KV_TIMEOUT_MS }
  );
}

export async function revokeDistributedJti(
  jti: string,
  ttlSec: number
): Promise<void> {
  const safeJti = jti.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
  if (!safeJti || ttlSec <= 0) return;
  const creds = getUpstashCredentials();
  if (!creds) return;
  await runUpstashPipeline(
    [["SET", `bylianiesa:revoked_jti:${safeJti}`, "1", "EX", String(Math.ceil(ttlSec))]],
    { creds, timeoutMs: KV_TIMEOUT_MS }
  );
}

export async function isDistributedJtiRevoked(jti: string): Promise<boolean> {
  const safeJti = jti.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
  if (!safeJti) return true;
  const creds = getUpstashCredentials();
  if (!creds) return false;
  const res = await runUpstashPipeline(
    [["EXISTS", `bylianiesa:revoked_jti:${safeJti}`]],
    { creds, timeoutMs: KV_TIMEOUT_MS }
  );
  if (!res.ok || res.results[0]?.error) return false;
  return Number(res.results[0]?.result ?? 0) > 0;
}

export function resetMemoryRateLimitsForTest(): void {
  memoryBuckets.clear();
}
