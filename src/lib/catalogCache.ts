import { getUpstashCredentials, runUpstashCommand } from "./upstashClient.ts";

const CACHE_TIMEOUT_MS = 2_500;
const CATALOG_VERSION_KEY = "bylianiesa:catalog:cache:ver";

async function runRedisCommand(command: string[]): Promise<unknown> {
  const checked = await runUpstashCommand<unknown>(command, {
    timeoutMs: CACHE_TIMEOUT_MS,
  });
  return checked.ok ? checked.result ?? null : null;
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
    await runRedisCommand([
      "SET",
      key,
      serialized,
      "EX",
      String(Math.max(10, ttlSeconds)),
    ]);
  } catch {
    // Ignore cache write errors; Neon PostgreSQL remains authoritative.
  }
}

/**
 * Acquires a short-lived distributed lock via Upstash Redis SET NX EX.
 * Returns true if acquired (or if Redis is unconfigured / unreachable, letting PostgreSQL UNIQUE index enforce idempotency).
 */
export async function acquireShortLock(
  key: string,
  ttlSeconds: number
): Promise<boolean> {
  if (!getUpstashCredentials()) return true;
  const checked = await runUpstashCommand<string | null>(
    [
      "SET",
      key,
      "1",
      "NX",
      "EX",
      String(Math.max(5, Math.min(120, ttlSeconds))),
    ],
    { timeoutMs: CACHE_TIMEOUT_MS }
  );
  if (!checked.ok) return true;
  return checked.result === "OK";
}

export async function releaseShortLock(key: string): Promise<void> {
  await runRedisCommand(["DEL", key]);
}
