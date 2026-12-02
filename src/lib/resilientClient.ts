export type CircuitState = "closed" | "open" | "half_open";

export type ServiceName = "upstash" | "bayarcash" | "easyparcel" | "resend" | "neon";

export interface CircuitBreakerSnapshot {
  service: ServiceName;
  state: CircuitState;
  consecutiveFailures: number;
  failureThreshold: number;
  cooldownMs: number;
  openedAt: string | null;
  retryAfterMs: number;
  lastError: string | null;
  lastFailureAt: string | null;
  lastSuccessAt: string | null;
}

interface CircuitConfig {
  failureThreshold: number;
  cooldownMs: number;
}

const DEFAULT_CONFIGS: Record<ServiceName, CircuitConfig> = {
  upstash: { failureThreshold: 3, cooldownMs: 15_000 },
  bayarcash: { failureThreshold: 4, cooldownMs: 20_000 },
  easyparcel: { failureThreshold: 4, cooldownMs: 20_000 },
  resend: { failureThreshold: 4, cooldownMs: 30_000 },
  neon: { failureThreshold: 4, cooldownMs: 10_000 },
};

export class ServiceCircuitBreaker {
  private readonly service: ServiceName;
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;
  private state: CircuitState = "closed";
  private consecutiveFailures = 0;
  private openedAtMs: number | null = null;
  private lastError: string | null = null;
  private lastFailureAt: string | null = null;
  private lastSuccessAt: string | null = null;

  constructor(service: ServiceName, config?: Partial<CircuitConfig>) {
    const base = DEFAULT_CONFIGS[service];
    this.service = service;
    this.failureThreshold = Math.max(1, config?.failureThreshold ?? base.failureThreshold);
    this.cooldownMs = Math.max(1_000, config?.cooldownMs ?? base.cooldownMs);
  }

  canRequest(nowMs = Date.now()): boolean {
    if (this.state === "closed") return true;
    if (this.state === "open") {
      if (this.openedAtMs !== null && nowMs - this.openedAtMs >= this.cooldownMs) {
        this.state = "half_open";
        return true;
      }
      return false;
    }
    return true;
  }

  recordSuccess(nowMs = Date.now()): void {
    this.state = "closed";
    this.consecutiveFailures = 0;
    this.openedAtMs = null;
    this.lastError = null;
    this.lastSuccessAt = new Date(nowMs).toISOString();
  }

  recordFailure(error: unknown, nowMs = Date.now()): void {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === "string"
          ? error
          : "Upstream request failed";
    this.consecutiveFailures += 1;
    this.lastError = message.slice(0, 220);
    this.lastFailureAt = new Date(nowMs).toISOString();
    if (this.state === "half_open" || this.consecutiveFailures >= this.failureThreshold) {
      this.state = "open";
      this.openedAtMs = nowMs;
    }
  }

  reset(): void {
    this.state = "closed";
    this.consecutiveFailures = 0;
    this.openedAtMs = null;
    this.lastError = null;
  }

  snapshot(nowMs = Date.now()): CircuitBreakerSnapshot {
    let effectiveState: CircuitState = this.state;
    let retryAfterMs = 0;
    if (this.state === "open" && this.openedAtMs !== null) {
      const elapsed = nowMs - this.openedAtMs;
      if (elapsed >= this.cooldownMs) {
        effectiveState = "half_open";
      } else {
        retryAfterMs = Math.max(0, this.cooldownMs - elapsed);
      }
    }
    return {
      service: this.service,
      state: effectiveState,
      consecutiveFailures: this.consecutiveFailures,
      failureThreshold: this.failureThreshold,
      cooldownMs: this.cooldownMs,
      openedAt: this.openedAtMs !== null ? new Date(this.openedAtMs).toISOString() : null,
      retryAfterMs,
      lastError: this.lastError,
      lastFailureAt: this.lastFailureAt,
      lastSuccessAt: this.lastSuccessAt,
    };
  }
}

const breakers = new Map<ServiceName, ServiceCircuitBreaker>();

export function getServiceBreaker(service: ServiceName): ServiceCircuitBreaker {
  let breaker = breakers.get(service);
  if (!breaker) {
    breaker = new ServiceCircuitBreaker(service);
    breakers.set(service, breaker);
  }
  return breaker;
}

export function getCircuitBreakerSnapshot(service: ServiceName): CircuitBreakerSnapshot {
  return getServiceBreaker(service).snapshot();
}

export function resetAllCircuitBreakers(): void {
  for (const breaker of breakers.values()) {
    breaker.reset();
  }
}

export function computeBackoffDelayMs(
  attempt: number,
  baseDelayMs = 200,
  maxDelayMs = 2_500,
  randomFn: () => number = Math.random
): number {
  const safeAttempt = Math.max(1, attempt);
  const exponential = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, safeAttempt - 1));
  const jitter = Math.floor(randomFn() * Math.max(25, Math.floor(exponential * 0.4)));
  return Math.min(maxDelayMs, exponential + jitter);
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  fetchFn: typeof fetch = fetch
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(250, timeoutMs));
  try {
    return await fetchFn(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export interface RetryOptions<T> {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  shouldRetryResult?: (result: T, attempt: number) => boolean;
  shouldRetryError?: (err: unknown, attempt: number) => boolean;
  sleepFn?: (ms: number) => Promise<void>;
  randomFn?: () => number;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function retryWithBackoff<T>(
  operation: (attempt: number) => Promise<T>,
  options: RetryOptions<T> = {}
): Promise<T> {
  const maxAttempts = Math.max(1, Math.min(5, options.maxAttempts ?? 3));
  const baseDelayMs = options.baseDelayMs ?? 180;
  const maxDelayMs = options.maxDelayMs ?? 2_000;
  const sleep = options.sleepFn ?? defaultSleep;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const result = await operation(attempt);
      if (
        attempt < maxAttempts &&
        options.shouldRetryResult &&
        options.shouldRetryResult(result, attempt)
      ) {
        await sleep(computeBackoffDelayMs(attempt, baseDelayMs, maxDelayMs, options.randomFn));
        continue;
      }
      return result;
    } catch (err) {
      lastError = err;
      const canRetry =
        attempt < maxAttempts &&
        (options.shouldRetryError ? options.shouldRetryError(err, attempt) : true);
      if (!canRetry) {
        throw err;
      }
      await sleep(computeBackoffDelayMs(attempt, baseDelayMs, maxDelayMs, options.randomFn));
    }
  }
  throw lastError;
}

export function isTransientHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || (status >= 500 && status <= 599);
}
