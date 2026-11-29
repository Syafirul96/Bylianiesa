const CACHE_TIMEOUT_MS = 2500;
const CATALOG_VERSION_KEY = "bylianiesa:catalog:cache:ver";

function resolveUpstashCredentials(): { url: string; token: string } | null {
  const candidates = [
    {
      url: process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.UPSTASH_REDIS_REST_TOKEN,
    },
    {
      url: process.env.BYLIANIESA_KV_REST_API_URL,
      token: process.env.BYLIANIESA_KV_REST_API_TOKEN,
    },
    {
      url: process.env.KV_REST_API_URL,
      token: process.env.KV_REST_API_TOKEN,
    },
  ];
  for (const item of candidates) {
    const url = (item.url || "").trim().replace(/^["']+|["']+$/g, "").replace(/\/+$/, "");
    const token = (item.token || "")
      .trim()
      .replace(/^Bearer\s+/i, "")
      .replace(/^["']+|["']+$/g, "")
      .replace(/\s+/g, "");
    if (url && token) {
      return { url, token };
    }
  }
  return null;
}

async function runRedisCommand(command: string[]): Promise<unknown> {
  const creds = resolveUpstashCredentials();
  if (!creds) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CACHE_TIMEOUT_MS);
  try {
    const res = await fetch(creds.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${creds.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { result?: unknown };
    return body.result ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function getCatalogCacheVersion(): Promise<string> {
  const raw = await runRedisCommand(["GET", CATALOG_VERSION_KEY]);
  if (typeof raw === "string" || typeof raw === "number") {
    return String(raw);
  }
  return "1";
}

export async function invalidateCatalogCache(): Promise<void> {
  await runRedisCommand(["INCR", CATALOG_VERSION_KEY]);
}

export async function getCachedJson<T>(key: string): Promise<T | null> {
  const raw = await runRedisCommand(["GET", key]);
  if (typeof raw !== "string" || !raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function setCachedJson(
  key: string,
  value: unknown,
  ttlSeconds: number
): Promise<void> {
  try {
    const serialized = JSON.stringify(value);
    if (serialized.length > 200_000) return;
    await runRedisCommand(["SET", key, serialized, "EX", String(Math.max(10, ttlSeconds))]);
  } catch {
    // Ignore cache write errors; Neon PostgreSQL remains authoritative.
  }
}

/**
 * Acquires a short-lived distributed lock via Upstash Redis SET NX EX.
 * Returns true if acquired (or if Redis is not configured, letting PostgreSQL UNIQUE index enforce idempotency).
 */
export async function acquireShortLock(
  key: string,
  ttlSeconds: number
): Promise<boolean> {
  const creds = resolveUpstashCredentials();
  if (!creds) return true;
  const res = await runRedisCommand([
    "SET",
    key,
    "1",
    "NX",
    "EX",
    String(Math.max(5, Math.min(120, ttlSeconds))),
  ]);
  return res === "OK";
}

export async function releaseShortLock(key: string): Promise<void> {
  await runRedisCommand(["DEL", key]);
}
