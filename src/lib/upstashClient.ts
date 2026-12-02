import {
  fetchWithTimeout,
  getCircuitBreakerSnapshot,
  getServiceBreaker,
  type CircuitBreakerSnapshot,
} from "./resilientClient.ts";

export interface UpstashCredentials {
  url: string;
  token: string;
  urlSource: string;
  tokenSource: string;
}

const DEFAULT_UPSTASH_TIMEOUT_MS = 2_500;

export function cleanEnvValue(raw: string | undefined, expectedName?: string): string {
  if (!raw) return "";
  let val = raw.trim();
  if (expectedName) {
    const prefix = `${expectedName}=`;
    if (val.startsWith(prefix)) {
      val = val.slice(prefix.length).trim();
    }
  }
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  return val.replace(/[\r\n]+/g, "").trim();
}

export function cleanUpstashToken(raw: string | undefined, expectedName?: string): string {
  return cleanEnvValue(raw, expectedName)
    .replace(/^Bearer\s+/i, "")
    .replace(/\s+/g, "");
}

export function isValidUpstashUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      (parsed.protocol === "https:" ||
        (parsed.protocol === "http:" &&
          (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost"))) &&
      Boolean(parsed.hostname) &&
      parsed.hostname !== "-"
    );
  } catch {
    return false;
  }
}

export function getUpstashHost(rawUrl: string): string | undefined {
  try {
    return new URL(rawUrl).hostname || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Reports legacy Vercel KV variable names currently present in the runtime environment.
 * Returns variable names only (never values) to diagnose historical 401/403 KV mismatches.
 */
export function detectLegacyKvEnvVariables(): string[] {
  const legacyKeys = [
    "KV_REST_API_URL",
    "KV_REST_API_TOKEN",
    "KV_REST_API_READ_ONLY_TOKEN",
    "KV_URL",
    "BYLIANIESA_KV_REST_API_URL",
    "BYLIANIESA_KV_REST_API_TOKEN",
  ];
  return legacyKeys.filter((key) => Boolean((process.env[key] || "").trim()));
}

export function getUpstashCredentials(): UpstashCredentials | null {
  const pairs: Array<[string, string]> = [
    ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
    ["BYLIANIESA_KV_REST_API_URL", "BYLIANIESA_KV_REST_API_TOKEN"],
    ["KV_REST_API_URL", "KV_REST_API_TOKEN"],
  ];

  for (const [urlKey, tokenKey] of pairs) {
    const url = cleanEnvValue(process.env[urlKey], urlKey).replace(/\/+$/, "");
    const token = cleanUpstashToken(process.env[tokenKey], tokenKey);
    if (url && token && isValidUpstashUrl(url)) {
      return { url, token, urlSource: urlKey, tokenSource: tokenKey };
    }
  }

  return null;
}

export function getUpstashConfigDiagnostics(): {
  configured: boolean;
  urlPresent: boolean;
  tokenPresent: boolean;
  urlValid: boolean;
  host?: string;
  urlSource?: string;
  tokenSource?: string;
  legacyEnvNames: string[];
  circuit: CircuitBreakerSnapshot;
} {
  const urlKeys = [
    "UPSTASH_REDIS_REST_URL",
    "BYLIANIESA_KV_REST_API_URL",
    "KV_REST_API_URL",
  ];
  const tokenKeys = [
    "UPSTASH_REDIS_REST_TOKEN",
    "BYLIANIESA_KV_REST_API_TOKEN",
    "KV_REST_API_TOKEN",
  ];

  let foundUrl = "";
  let urlSource: string | undefined;
  for (const key of urlKeys) {
    const cleaned = cleanEnvValue(process.env[key], key).replace(/\/+$/, "");
    if (cleaned) {
      foundUrl = cleaned;
      urlSource = key;
      break;
    }
  }

  let foundToken = "";
  let tokenSource: string | undefined;
  for (const key of tokenKeys) {
    const cleaned = cleanUpstashToken(process.env[key], key);
    if (cleaned) {
      foundToken = cleaned;
      tokenSource = key;
      break;
    }
  }

  const urlValid = foundUrl ? isValidUpstashUrl(foundUrl) : false;
  return {
    configured: Boolean(foundUrl && foundToken && urlValid),
    urlPresent: Boolean(foundUrl),
    tokenPresent: Boolean(foundToken),
    urlValid,
    host: urlValid ? getUpstashHost(foundUrl) : undefined,
    urlSource,
    tokenSource,
    legacyEnvNames: detectLegacyKvEnvVariables(),
    circuit: getCircuitBreakerSnapshot("upstash"),
  };
}

export async function runUpstashCommand<T = unknown>(
  args: Array<string | number>,
  options?: {
    timeoutMs?: number;
    creds?: UpstashCredentials | null;
    bypassCircuit?: boolean;
    fetchFn?: typeof fetch;
  }
): Promise<
  | { ok: true; result: T }
  | {
      ok: false;
      error: string;
      circuitOpen?: boolean;
      httpStatus?: number;
      authError?: boolean;
    }
> {
  const creds = options?.creds !== undefined ? options.creds : getUpstashCredentials();
  if (!creds) {
    return { ok: false, error: "Upstash Redis is not configured." };
  }

  const breaker = getServiceBreaker("upstash");
  if (!options?.bypassCircuit && !breaker.canRequest()) {
    return {
      ok: false,
      error: "Upstash circuit breaker is open; bypassing cache safely.",
      circuitOpen: true,
    };
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_UPSTASH_TIMEOUT_MS;
  try {
    const res = await fetchWithTimeout(
      creds.url,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(args),
        cache: "no-store",
      },
      timeoutMs,
      options?.fetchFn
    );

    const payload = (await res.json().catch(() => null)) as {
      result?: T;
      error?: string;
    } | null;

    if (!res.ok || payload?.error) {
      const authError = res.status === 401 || res.status === 403;
      const errMsg = authError
        ? `Upstash authentication rejected (HTTP ${res.status}) using ${creds.urlSource}. Check token validity or remove stale KV variables.`
        : payload?.error || `Upstash HTTP ${res.status}`;
      breaker.recordFailure(errMsg);
      return {
        ok: false,
        error: errMsg,
        httpStatus: res.status,
        ...(authError ? { authError: true } : {}),
      };
    }

    breaker.recordSuccess();
    return { ok: true, result: payload?.result as T };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === "AbortError"
        ? `Upstash request timed out after ${timeoutMs}ms`
        : err instanceof Error
          ? err.message
          : "Upstash connection failed";
    breaker.recordFailure(msg);
    return { ok: false, error: msg };
  }
}

export async function runUpstashPipeline(
  commands: Array<Array<string | number>>,
  options?: {
    timeoutMs?: number;
    creds?: UpstashCredentials | null;
    bypassCircuit?: boolean;
    fetchFn?: typeof fetch;
  }
): Promise<
  | { ok: true; results: Array<{ result?: unknown; error?: string }> }
  | {
      ok: false;
      error: string;
      circuitOpen?: boolean;
      httpStatus?: number;
      authError?: boolean;
    }
> {
  const creds = options?.creds !== undefined ? options.creds : getUpstashCredentials();
  if (!creds) {
    return { ok: false, error: "Upstash Redis is not configured." };
  }

  const breaker = getServiceBreaker("upstash");
  if (!options?.bypassCircuit && !breaker.canRequest()) {
    return {
      ok: false,
      error: "Upstash circuit breaker is open; bypassing cache safely.",
      circuitOpen: true,
    };
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_UPSTASH_TIMEOUT_MS;
  try {
    const res = await fetchWithTimeout(
      `${creds.url}/pipeline`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(commands),
        cache: "no-store",
      },
      timeoutMs,
      options?.fetchFn
    );

    const payload = (await res.json().catch(() => null)) as
      | Array<{ result?: unknown; error?: string }>
      | { error?: string }
      | null;

    if (!res.ok || !Array.isArray(payload)) {
      const authError = res.status === 401 || res.status === 403;
      const errMsg = authError
        ? `Upstash pipeline authentication rejected (HTTP ${res.status}) using ${creds.urlSource}.`
        : !Array.isArray(payload) && payload?.error
          ? payload.error
          : `Upstash pipeline HTTP ${res.status}`;
      breaker.recordFailure(errMsg);
      return {
        ok: false,
        error: errMsg,
        httpStatus: res.status,
        ...(authError ? { authError: true } : {}),
      };
    }

    const firstCmdError = payload.find((item) => item?.error)?.error;
    if (firstCmdError) {
      breaker.recordFailure(firstCmdError);
      return { ok: false, error: firstCmdError };
    }

    breaker.recordSuccess();
    return { ok: true, results: payload };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === "AbortError"
        ? `Upstash pipeline timed out after ${timeoutMs}ms`
        : err instanceof Error
          ? err.message
          : "Upstash pipeline connection failed";
    breaker.recordFailure(msg);
    return { ok: false, error: msg };
  }
}

export async function pingUpstash(
  timeoutMs = 2_500,
  options?: { fetchFn?: typeof fetch }
): Promise<{
  configured: boolean;
  connected: boolean;
  latencyMs?: number;
  host?: string;
  urlSource?: string;
  legacyEnvNames: string[];
  httpStatus?: number;
  authError?: boolean;
  error?: string;
  circuit: CircuitBreakerSnapshot;
}> {
  const diag = getUpstashConfigDiagnostics();
  if (!diag.configured) {
    const missingError =
      diag.urlPresent && !diag.urlValid
        ? "Upstash REST URL is malformed (must be a valid HTTPS URL)."
        : diag.urlPresent && !diag.tokenPresent
          ? "Upstash REST token is missing."
          : !diag.urlPresent && diag.tokenPresent
            ? "Upstash REST URL is missing."
            : undefined;
    return {
      configured: false,
      connected: false,
      host: diag.host,
      urlSource: diag.urlSource,
      legacyEnvNames: diag.legacyEnvNames,
      error: missingError,
      circuit: diag.circuit,
    };
  }

  const startedAt = Date.now();
  const res = await runUpstashCommand<string>(["PING"], {
    timeoutMs,
    bypassCircuit: true,
    fetchFn: options?.fetchFn,
  });
  const latencyMs = Date.now() - startedAt;

  if (!res.ok) {
    return {
      configured: true,
      connected: false,
      latencyMs,
      host: diag.host,
      urlSource: diag.urlSource,
      legacyEnvNames: diag.legacyEnvNames,
      httpStatus: res.httpStatus,
      authError: res.authError,
      error: res.error,
      circuit: getCircuitBreakerSnapshot("upstash"),
    };
  }

  return {
    configured: true,
    connected: String(res.result || "").toUpperCase() === "PONG",
    latencyMs,
    host: diag.host,
    urlSource: diag.urlSource,
    legacyEnvNames: diag.legacyEnvNames,
    circuit: getCircuitBreakerSnapshot("upstash"),
  };
}

export async function deleteUpstashKey(key: string): Promise<boolean> {
  const res = await runUpstashCommand<number>(["DEL", key], { timeoutMs: 2_500 });
  return res.ok;
}
