import {
  ensureNeonSchema,
  getNeonConnectionString,
  parseNeonTimestamp,
} from "./neonDb.ts";

export type EmailEventType =
  | "order_confirmation"
  | "payment_success"
  | "payment_failed"
  | "shipping_tracking"
  | "password_reset"
  | "account_security"
  | "admin_new_order"
  | "admin_payment_paid"
  | "admin_low_stock";

export type EmailRecipientRole = "customer" | "admin";

export type EmailDeliveryStatus =
  | "pending"
  | "sent"
  | "skipped_unconfigured"
  | "failed";

export interface EmailDeliveryRecord {
  id: number;
  idempotencyKey: string;
  eventType: EmailEventType;
  recipientRole: EmailRecipientRole;
  recipientMasked: string;
  referenceId: string | null;
  status: EmailDeliveryStatus;
  providerMessageId: string | null;
  attempts: number;
  errorSummary: string;
  lastAttemptAt: string | null;
  sentAt: string | null;
  createdAt: string;
}

export interface EmailDeliveryStore {
  claimSlot(params: {
    idempotencyKey: string;
    eventType: EmailEventType;
    recipientRole: EmailRecipientRole;
    recipientMasked: string;
    referenceId?: string | null;
  }): Promise<{ claimed: boolean; reason?: "already_sent" | "in_flight" }>;
  recordOutcome(params: {
    idempotencyKey: string;
    status: EmailDeliveryStatus;
    providerMessageId?: string | null;
    attempts: number;
    errorSummary?: string;
  }): Promise<void>;
}

export interface ResendServerConfig {
  configured: boolean;
  apiKey: string;
  fromEmail: string;
  fromConfigured: boolean;
  customDomainConfigured: boolean;
  sandboxMode: boolean;
  sandboxOwnerEmail: string | null;
  adminRecipients: string[];
}

export interface SendTransactionalEmailInput {
  idempotencyKey: string;
  eventType: EmailEventType;
  recipientRole: EmailRecipientRole;
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  referenceId?: string | null;
}

export interface SendTransactionalEmailResult {
  ok: boolean;
  status: EmailDeliveryStatus;
  deduplicated?: boolean;
  skipped?: boolean;
  providerMessageId?: string | null;
  attempts: number;
  error?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DEFAULT_RESEND_FROM = "Bylianiesa <onboarding@resend.dev>";
const RESEND_ENDPOINT = "https://api.resend.com/emails";
const REQUEST_TIMEOUT_MS = 8000;
const MAX_ATTEMPTS = 3;

function cleanEnvSecret(raw: string | undefined): string {
  return (raw || "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .replace(/[\r\n]+/g, "");
}

function extractEmailFromHeader(raw: string): string {
  const angleMatch = raw.match(/^[^<>]{1,80}<([^<>]+)>$/);
  return (angleMatch ? angleMatch[1] : raw).trim().toLowerCase();
}

function isValidFromHeader(raw: string): boolean {
  if (!raw) return false;
  return EMAIL_RE.test(extractEmailFromHeader(raw));
}

function isCustomDomainAddress(raw: string): boolean {
  const email = extractEmailFromHeader(raw);
  if (!EMAIL_RE.test(email)) return false;
  return !email.endsWith("@resend.dev");
}

export function maskEmailAddress(rawEmail: string): string {
  const clean = (rawEmail || "").trim().toLowerCase();
  const at = clean.indexOf("@");
  if (at <= 0) return "***";
  const local = clean.slice(0, at);
  const domain = clean.slice(at + 1);
  if (!domain) return "***";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

export function maskRecipientList(recipients: string[]): string {
  return recipients.map(maskEmailAddress).slice(0, 3).join(", ") || "***";
}

export function sanitizeEmailError(err: unknown): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === "string"
        ? err
        : "Email delivery error";
  return raw
    .replace(/re_[A-Za-z0-9_-]{8,}/g, "re_[redacted]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
    .replace(/https?:\/\/[^\s]*resetToken=[^\s&"']+/gi, "[redacted-url]")
    .replace(/[\r\n]+/g, " ")
    .trim()
    .slice(0, 200);
}

export function getResendServerConfig(): ResendServerConfig {
  const apiKey = cleanEnvSecret(process.env.RESEND_API_KEY);
  const rawFrom = cleanEnvSecret(process.env.RESEND_FROM_EMAIL);
  const fromConfigured = isValidFromHeader(rawFrom);
  const customDomainConfigured = fromConfigured && isCustomDomainAddress(rawFrom);
  const fromEmail = fromConfigured ? rawFrom : DEFAULT_RESEND_FROM;

  const rawAdmin = cleanEnvSecret(process.env.ADMIN_NOTIFICATION_EMAIL);
  const adminRecipients = Array.from(
    new Set(
      rawAdmin
        .split(",")
        .map((item) => item.trim().toLowerCase())
        .filter((item) => EMAIL_RE.test(item))
    )
  ).slice(0, 5);

  const rawSandboxOwner = cleanEnvSecret(process.env.RESEND_SANDBOX_OWNER_EMAIL).toLowerCase();
  const sandboxOwnerEmail = EMAIL_RE.test(rawSandboxOwner)
    ? rawSandboxOwner
    : adminRecipients[0] ?? null;

  const configured = Boolean(apiKey);
  return {
    configured,
    apiKey,
    fromEmail,
    fromConfigured,
    customDomainConfigured,
    sandboxMode: configured && !customDomainConfigured,
    sandboxOwnerEmail,
    adminRecipients,
  };
}

export function isResendConfigured(): boolean {
  return getResendServerConfig().configured;
}

/**
 * Returns true ONLY when Resend is configured with a verified non-resend.dev custom domain.
 * Prevents onboarding@resend.dev from ever being used for general customer emails.
 */
export function isCustomerEmailDeliveryReady(): boolean {
  const cfg = getResendServerConfig();
  return cfg.configured && cfg.customDomainConfigured;
}

/**
 * Lightweight, read-only Resend API key & domain verification probe.
 * Uses GET /domains (never sends an email or mutates state).
 */
export async function probeResendHealth(
  timeoutMs = 3_500,
  options?: { fetchFn?: typeof fetch }
): Promise<{
  configured: boolean;
  connected: boolean;
  authError?: boolean;
  httpStatus?: number;
  latencyMs?: number;
  verifiedDomainCount: number;
  sandboxMode: boolean;
  customDomainConfigured: boolean;
  adminRecipientCount: number;
  error?: string;
}> {
  const cfg = getResendServerConfig();
  if (!cfg.configured) {
    return {
      configured: false,
      connected: false,
      verifiedDomainCount: 0,
      sandboxMode: false,
      customDomainConfigured: false,
      adminRecipientCount: cfg.adminRecipients.length,
    };
  }

  const fetchImpl = options?.fetchFn ?? fetch;
  const startedAt = Date.now();
  try {
    const res = await fetchImpl("https://api.resend.com/domains", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const latencyMs = Date.now() - startedAt;

    if (!res.ok) {
      // Restricted sending-only Resend keys return 401/403 on GET /domains while still being valid for POST /emails
      const bodyText = await res.text().catch(() => "");
      const isRestrictedKey =
        res.status === 401 && /restricted to only send emails/i.test(bodyText);
      if (isRestrictedKey) {
        return {
          configured: true,
          connected: true,
          httpStatus: res.status,
          latencyMs,
          verifiedDomainCount: cfg.customDomainConfigured ? 1 : 0,
          sandboxMode: cfg.sandboxMode,
          customDomainConfigured: cfg.customDomainConfigured,
          adminRecipientCount: cfg.adminRecipients.length,
        };
      }
      const authError = res.status === 401 || res.status === 403;
      return {
        configured: true,
        connected: false,
        authError,
        httpStatus: res.status,
        latencyMs,
        verifiedDomainCount: 0,
        sandboxMode: cfg.sandboxMode,
        customDomainConfigured: cfg.customDomainConfigured,
        adminRecipientCount: cfg.adminRecipients.length,
        error: sanitizeEmailError(`Resend HTTP ${res.status}: ${bodyText}`),
      };
    }

    const json = (await res.json().catch(() => ({}))) as {
      data?: Array<{ status?: string }>;
    };
    const domains = Array.isArray(json.data) ? json.data : [];
    const verifiedDomainCount = domains.filter(
      (d) => String(d?.status || "").toLowerCase() === "verified"
    ).length;

    return {
      configured: true,
      connected: true,
      httpStatus: res.status,
      latencyMs,
      verifiedDomainCount,
      sandboxMode: cfg.sandboxMode,
      customDomainConfigured: cfg.customDomainConfigured,
      adminRecipientCount: cfg.adminRecipients.length,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      latencyMs: Date.now() - startedAt,
      verifiedDomainCount: 0,
      sandboxMode: cfg.sandboxMode,
      customDomainConfigured: cfg.customDomainConfigured,
      adminRecipientCount: cfg.adminRecipients.length,
      error: sanitizeEmailError(err),
    };
  }
}

function createNeonDeliveryStore(): EmailDeliveryStore | null {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return null;

  return {
    async claimSlot(params) {
      const sql = await ensureNeonSchema(neonUrl);
      const inserted = (await sql`
        INSERT INTO email_deliveries (
          idempotency_key, event_type, recipient_role, recipient_masked,
          reference_id, status, attempts, last_attempt_at, created_at
        ) VALUES (
          ${params.idempotencyKey}, ${params.eventType}, ${params.recipientRole},
          ${params.recipientMasked}, ${params.referenceId ?? null},
          'pending', 0, NOW(), NOW()
        )
        ON CONFLICT (idempotency_key) DO NOTHING
        RETURNING id
      `) as Array<{ id?: number }>;

      if (inserted.length > 0) {
        return { claimed: true };
      }

      const existing = (await sql`
        SELECT status, last_attempt_at
        FROM email_deliveries
        WHERE idempotency_key = ${params.idempotencyKey}
        LIMIT 1
      `) as Array<{ status?: string; last_attempt_at?: unknown }>;

      if (existing.length === 0) {
        return { claimed: false, reason: "in_flight" };
      }

      const row = existing[0];
      if (row.status === "sent") {
        return { claimed: false, reason: "already_sent" };
      }

      if (row.status === "pending") {
        const lastIso = parseNeonTimestamp(row.last_attempt_at);
        const lastMs = lastIso ? Date.parse(lastIso) : 0;
        if (lastMs > 0 && Date.now() - lastMs < 60_000) {
          return { claimed: false, reason: "in_flight" };
        }
      }

      // Allow safe retry when previous attempt failed, was skipped_unconfigured, or stalled
      const reclaimed = (await sql`
        UPDATE email_deliveries
        SET status = 'pending',
            recipient_masked = ${params.recipientMasked},
            last_attempt_at = NOW()
        WHERE idempotency_key = ${params.idempotencyKey}
          AND status <> 'sent'
        RETURNING id
      `) as Array<{ id?: number }>;

      return reclaimed.length > 0
        ? { claimed: true }
        : { claimed: false, reason: "already_sent" };
    },

    async recordOutcome(params) {
      const sql = await ensureNeonSchema(neonUrl);
      await sql`
        UPDATE email_deliveries
        SET status = ${params.status},
            provider_message_id = ${params.providerMessageId ?? null},
            attempts = GREATEST(attempts, ${params.attempts}),
            error_summary = ${(params.errorSummary || "").slice(0, 200)},
            last_attempt_at = NOW(),
            sent_at = CASE WHEN ${params.status} = 'sent' THEN NOW() ELSE sent_at END
        WHERE idempotency_key = ${params.idempotencyKey}
      `;
    },
  };
}

function isRetriableHttpStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

export async function sendTransactionalEmail(
  input: SendTransactionalEmailInput,
  deps?: {
    fetchFn?: typeof fetch;
    store?: EmailDeliveryStore | null;
    retryDelaysMs?: number[];
  }
): Promise<SendTransactionalEmailResult> {
  const recipients = (Array.isArray(input.to) ? input.to : [input.to])
    .map((e) => e.trim().toLowerCase())
    .filter((e) => EMAIL_RE.test(e));

  if (recipients.length === 0) {
    return {
      ok: false,
      status: "failed",
      attempts: 0,
      error: "No valid recipient email address.",
    };
  }

  const recipientMasked = maskRecipientList(recipients);
  const store = deps?.store !== undefined ? deps.store : createNeonDeliveryStore();
  const config = getResendServerConfig();
  const safeKey = input.idempotencyKey.trim().slice(0, 160);

  if (store) {
    try {
      const claim = await store.claimSlot({
        idempotencyKey: safeKey,
        eventType: input.eventType,
        recipientRole: input.recipientRole,
        recipientMasked,
        referenceId: input.referenceId ?? null,
      });
      if (!claim.claimed) {
        return {
          ok: true,
          status: claim.reason === "already_sent" ? "sent" : "pending",
          deduplicated: true,
          attempts: 0,
        };
      }
    } catch (err) {
      console.error(
        `[email] Idempotency store check failed (${input.eventType}):`,
        sanitizeEmailError(err)
      );
    }
  }

  if (!config.configured) {
    if (store) {
      await store
        .recordOutcome({
          idempotencyKey: safeKey,
          status: "skipped_unconfigured",
          attempts: 0,
          errorSummary: "RESEND_API_KEY not configured",
        })
        .catch(() => {});
    }
    return {
      ok: false,
      skipped: true,
      status: "skipped_unconfigured",
      attempts: 0,
    };
  }

  // Never send general customer emails via onboarding@resend.dev sandbox sender.
  if (config.sandboxMode) {
    const allowedSandboxSet = new Set<string>(
      [config.sandboxOwnerEmail, ...config.adminRecipients].filter(
        (x): x is string => Boolean(x)
      )
    );
    const allRecipientsAllowedInSandbox =
      allowedSandboxSet.size > 0 &&
      recipients.every((r) => allowedSandboxSet.has(r));

    if (!allRecipientsAllowedInSandbox) {
      if (store) {
        await store
          .recordOutcome({
            idempotencyKey: safeKey,
            status: "skipped_unconfigured",
            attempts: 0,
            errorSummary: "Sandbox mode: custom domain required for customer emails",
          })
          .catch(() => {});
      }
      return {
        ok: false,
        skipped: true,
        status: "skipped_unconfigured",
        attempts: 0,
      };
    }
  }

  const fetchImpl = deps?.fetchFn ?? fetch;
  const retryDelays = deps?.retryDelaysMs ?? [250, 650];
  let lastError = "Email delivery failed.";
  let attempts = 0;

  for (let i = 0; i < MAX_ATTEMPTS; i += 1) {
    attempts = i + 1;
    try {
      const res = await fetchImpl(RESEND_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": safeKey,
        },
        body: JSON.stringify({
          from: config.fromEmail,
          to: recipients,
          subject: input.subject.slice(0, 200),
          html: input.html,
          text: input.text,
          tags: [{ name: "event", value: input.eventType }],
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as { id?: string };
        const providerMessageId = typeof data.id === "string" ? data.id : null;
        if (store) {
          await store
            .recordOutcome({
              idempotencyKey: safeKey,
              status: "sent",
              providerMessageId,
              attempts,
              errorSummary: "",
            })
            .catch(() => {});
        }
        console.info(
          `[email] sent event=${input.eventType} to=${recipientMasked} ref=${input.referenceId || "-"} attempts=${attempts}`
        );
        return {
          ok: true,
          status: "sent",
          providerMessageId,
          attempts,
        };
      }

      const bodyText = await res.text().catch(() => "");
      lastError = sanitizeEmailError(`Resend HTTP ${res.status}: ${bodyText}`);

      if (!isRetriableHttpStatus(res.status)) {
        break;
      }
    } catch (err) {
      lastError = sanitizeEmailError(err);
    }

    if (i < MAX_ATTEMPTS - 1) {
      const delayMs = retryDelays[i] ?? 500;
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  if (store) {
    await store
      .recordOutcome({
        idempotencyKey: safeKey,
        status: "failed",
        attempts,
        errorSummary: lastError,
      })
      .catch(() => {});
  }
  console.error(
    `[email] failed event=${input.eventType} to=${recipientMasked} ref=${input.referenceId || "-"} attempts=${attempts} reason=${lastError}`
  );
  return {
    ok: false,
    status: "failed",
    attempts,
    error: lastError,
  };
}

export async function getEmailHealthDiagnostics(limit = 15): Promise<{
  configured: boolean;
  customerDeliveryReady: boolean;
  sandboxMode: boolean;
  fromConfigured: boolean;
  customDomainConfigured: boolean;
  fromSender: string;
  adminNotificationConfigured: boolean;
  adminRecipientCount: number;
  stats: { sent: number; failed: number; skipped: number };
  recentDeliveries: EmailDeliveryRecord[];
}> {
  const config = getResendServerConfig();
  const base = {
    configured: config.configured,
    customerDeliveryReady: config.configured && config.customDomainConfigured,
    sandboxMode: config.sandboxMode,
    fromConfigured: config.fromConfigured,
    customDomainConfigured: config.customDomainConfigured,
    fromSender: config.customDomainConfigured
      ? config.fromEmail
      : config.configured
        ? "Sandbox mode (owner-only; verify custom domain for customers)"
        : "Not configured (set RESEND_API_KEY)",
    adminNotificationConfigured: config.adminRecipients.length > 0,
    adminRecipientCount: config.adminRecipients.length,
    stats: { sent: 0, failed: 0, skipped: 0 },
    recentDeliveries: [] as EmailDeliveryRecord[],
  };

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return base;

  try {
    const sql = await ensureNeonSchema(neonUrl);
    const safeLimit = Math.max(1, Math.min(50, limit));
    const [statRows, recentRows] = await Promise.all([
      sql`
        SELECT status, COUNT(*)::int AS cnt
        FROM email_deliveries
        WHERE created_at >= NOW() - interval '30 days'
        GROUP BY status
      ` as Promise<Array<{ status?: string; cnt?: number }>>,
      sql`
        SELECT id, idempotency_key, event_type, recipient_role, recipient_masked,
               reference_id, status, provider_message_id, attempts, error_summary,
               last_attempt_at, sent_at, created_at
        FROM email_deliveries
        ORDER BY created_at DESC, id DESC
        LIMIT ${safeLimit}
      ` as Promise<Record<string, unknown>[]>,
    ]);

    for (const s of statRows) {
      const cnt = Number(s.cnt) || 0;
      if (s.status === "sent") base.stats.sent = cnt;
      else if (s.status === "failed") base.stats.failed = cnt;
      else if (s.status === "skipped_unconfigured") base.stats.skipped = cnt;
    }

    base.recentDeliveries = recentRows.map((r) => ({
      id: Number(r.id),
      idempotencyKey: String(r.idempotency_key),
      eventType: String(r.event_type) as EmailEventType,
      recipientRole: String(r.recipient_role) as EmailRecipientRole,
      recipientMasked: String(r.recipient_masked || "***"),
      referenceId: typeof r.reference_id === "string" ? r.reference_id : null,
      status: String(r.status) as EmailDeliveryStatus,
      providerMessageId:
        typeof r.provider_message_id === "string" ? r.provider_message_id : null,
      attempts: Number(r.attempts) || 0,
      errorSummary: String(r.error_summary || ""),
      lastAttemptAt: parseNeonTimestamp(r.last_attempt_at),
      sentAt: parseNeonTimestamp(r.sent_at),
      createdAt: parseNeonTimestamp(r.created_at) ?? new Date().toISOString(),
    }));
  } catch {
    // Non-fatal diagnostics fallback
  }

  return base;
}
