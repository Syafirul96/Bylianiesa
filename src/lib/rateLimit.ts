/**
 * Distributed rate limiter backed by Upstash Redis REST API with graceful
 * in-memory fallback when Upstash is not configured or temporarily unavailable.
 */

interface MemoryBucket {
  count: number;
  resetAt: number;
}

const memoryBuckets = new Map<string, MemoryBucket>();
const MAX_MEMORY_KEYS = 2000;
const KV_TIMEOUT_MS = 3000;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
  backend: "upstash" | "memory";
}

function cleanEnvValue(raw: string | undefined, keyName: string): string {
  let value = (raw || "").trim();
  if (!value) return "";
  const keyPrefixRe = new RegExp(`^${keyName}\\s*=\\s*`, "i");
  if (keyPrefixRe.test(value)) {
    value = value.replace(keyPrefixRe, "").trim();
  }
  return value
    .replace(/^["']+|["']+$/g, "")
    .replace(/[\r\n]+/g, "")
    .trim();
}

function resolveUpstashCredentials(): { url: string; token: string } | null {
  const candidates = [
    {
      url: cleanEnvValue(process.env.UPSTASH_REDIS_REST_URL, "UPSTASH_REDIS_REST_URL").replace(
        /\/+$/,
        ""
      ),
      token: cleanEnvValue(
        process.env.UPSTASH_REDIS_REST_TOKEN,
        "UPSTASH_REDIS_REST_TOKEN"
      )
        .replace(/^Bearer\s+/i, "")
        .replace(/\s+/g, ""),
    },
    {
      url: cleanEnvValue(
        process.env.BYLIANIESA_KV_REST_API_URL,
        "BYLIANIESA_KV_REST_API_URL"
      ).replace(/\/+$/, ""),
      token: cleanEnvValue(
        process.env.BYLIANIESA_KV_REST_API_TOKEN,
        "BYLIANIESA_KV_REST_API_TOKEN"
      )
        .replace(/^Bearer\s+/i, "")
        .replace(/\s+/g, ""),
    },
    {
      url: cleanEnvValue(process.env.KV_REST_API_URL, "KV_REST_API_URL").replace(
        /\/+$/,
        ""
      ),
      token: cleanEnvValue(process.env.KV_REST_API_TOKEN, "KV_REST_API_TOKEN")
        .replace(/^Bearer\s+/i, "")
        .replace(/\s+/g, ""),
    },
  ];

  for (const item of candidates) {
    if (!item.url || !item.token) continue;
    try {
      const parsed = new URL(item.url);
      if (
        parsed.protocol === "https:" ||
        (parsed.protocol === "http:" &&
          (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost"))
      ) {
        return item;
      }
    } catch {
      continue;
    }
  }
  return null;
}

async function runUpstashPipeline(
  creds: { url: string; token: string },
  commands: string[][]
): Promise<Array<{ result?: unknown; error?: string }> | null> {
  try {
    const response = await fetch(`${creds.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${creds.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
      cache: "no-store",
      signal: AbortSignal.timeout(KV_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as unknown;
    return Array.isArray(data)
      ? (data as Array<{ result?: unknown; error?: string }>)
      : null;
  } catch {
    return null;
  }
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

  const creds = resolveUpstashCredentials();
  if (creds) {
    const pipeline = await runUpstashPipeline(creds, [
      ["INCR", redisKey],
      ["PTTL", redisKey],
    ]);

    if (pipeline && pipeline.length >= 2 && !pipeline[0]?.error) {
      const count = Number(pipeline[0]?.result ?? 0);
      let pttl = Number(pipeline[1]?.result ?? -1);

      if (count === 1 || pttl < 0) {
        await runUpstashPipeline(creds, [
          ["EXPIRE", redisKey, String(options.windowSec)],
        ]);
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
  const creds = resolveUpstashCredentials();
  if (!creds) {
    return fallbackCheck(key);
  }
  const safeKey = key.replace(/[^a-zA-Z0-9:._-]/g, "").slice(0, 64) || "local";
  const lockKey = `bylianiesa:auth:lock:${safeKey}`;
  const res = await runUpstashPipeline(creds, [["PTTL", lockKey]]);
  if (!res || res[0]?.error) {
    return fallbackCheck(key);
  }
  const pttl = Number(res[0]?.result ?? -2);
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
  const creds = resolveUpstashCredentials();
  if (!creds) return;
  const safeKey = key.replace(/[^a-zA-Z0-9:._-]/g, "").slice(0, 64) || "local";
  const failKey = `bylianiesa:auth:fail:${safeKey}`;
  const lockKey = `bylianiesa:auth:lock:${safeKey}`;
  const windowSec = 15 * 60;

  const res = await runUpstashPipeline(creds, [
    ["INCR", failKey],
    ["EXPIRE", failKey, String(windowSec)],
  ]);
  const count = Number(res?.[0]?.result ?? 0);
  if (count >= 8) {
    await runUpstashPipeline(creds, [
      ["SET", lockKey, "1", "EX", String(windowSec)],
    ]);
  }
}

export async function clearDistributedLoginFailures(
  key: string,
  fallbackClear: (k: string) => void
): Promise<void> {
  fallbackClear(key);
  const creds = resolveUpstashCredentials();
  if (!creds) return;
  const safeKey = key.replace(/[^a-zA-Z0-9:._-]/g, "").slice(0, 64) || "local";
  await runUpstashPipeline(creds, [
    ["DEL", `bylianiesa:auth:fail:${safeKey}`],
    ["DEL", `bylianiesa:auth:lock:${safeKey}`],
  ]);
}

export async function revokeDistributedJti(
  jti: string,
  ttlSec: number
): Promise<void> {
  const safeJti = jti.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
  if (!safeJti || ttlSec <= 0) return;
  const creds = resolveUpstashCredentials();
  if (!creds) return;
  await runUpstashPipeline(creds, [
    ["SET", `bylianiesa:revoked_jti:${safeJti}`, "1", "EX", String(Math.ceil(ttlSec))],
  ]);
}

export async function isDistributedJtiRevoked(jti: string): Promise<boolean> {
  const safeJti = jti.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
  if (!safeJti) return true;
  const creds = resolveUpstashCredentials();
  if (!creds) return false;
  const res = await runUpstashPipeline(creds, [
    ["EXISTS", `bylianiesa:revoked_jti:${safeJti}`],
  ]);
  if (!res || res[0]?.error) return false;
  return Number(res[0]?.result ?? 0) > 0;
}

export function resetMemoryRateLimitsForTest(): void {
  memoryBuckets.clear();
}
