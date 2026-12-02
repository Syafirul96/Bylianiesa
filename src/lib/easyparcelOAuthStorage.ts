import { acquireShortLock, releaseShortLock } from "@/lib/catalogCache";
import type { EasyParcelApiResult } from "@/lib/easyparcel";
import {
  decryptEasyParcelToken,
  EASYPARCEL_ACCESS_TOKEN_REFRESH_BUFFER_MS,
  encryptEasyParcelToken,
  getEasyParcelOAuthConfig,
  openApiGetAccountInfo,
  refreshEasyParcelAccessToken,
  validateEasyParcelTokenEncryptionConfig,
  type EasyParcelOAuthEnvironment,
  type EasyParcelOAuthTokenResponse,
} from "@/lib/easyparcelOpenApi";
import {
  ensureNeonSchema,
  getNeonConnectionString,
  parseNeonTimestamp,
} from "@/lib/neonDb";

export interface EasyParcelOAuthStoredRecord {
  environment: EasyParcelOAuthEnvironment;
  clientId: string;
  redirectUri: string;
  accessTokenEncrypted: string;
  refreshTokenEncrypted: string;
  tokenType: string;
  accessTokenExpiresAt: string | null;
  refreshTokenExpiresAt: string | null;
  accountName: string;
  accountType: string;
  connectedBy: string;
  connectedAt: string | null;
  lastRefreshedAt: string | null;
  lastError: string;
  updatedAt: string | null;
}

/**
 * Public-to-Admin metadata summary. NEVER includes tokens or client_secret.
 */
export interface EasyParcelOAuthConnectionSummary {
  oauthConfigured: boolean;
  connected: boolean;
  environment: EasyParcelOAuthEnvironment;
  apiVersion: string;
  apiBaseUrl: string;
  redirectUri: string;
  accountName: string;
  accountType: string;
  connectedBy: string;
  connectedAt: string | null;
  accessTokenExpiresAt: string | null;
  refreshTokenExpiresAt: string | null;
  lastRefreshedAt: string | null;
  lastError: string;
}

function hydrateOAuthRow(row: Record<string, unknown>): EasyParcelOAuthStoredRecord {
  return {
    environment: row.environment === "live" ? "live" : "sandbox",
    clientId: String(row.client_id || ""),
    redirectUri: String(row.redirect_uri || ""),
    accessTokenEncrypted: String(row.access_token_encrypted || ""),
    refreshTokenEncrypted: String(row.refresh_token_encrypted || ""),
    tokenType: String(row.token_type || "Bearer"),
    accessTokenExpiresAt: parseNeonTimestamp(row.access_token_expires_at),
    refreshTokenExpiresAt: parseNeonTimestamp(row.refresh_token_expires_at),
    accountName: String(row.account_name || ""),
    accountType: String(row.account_type || ""),
    connectedBy: String(row.connected_by || ""),
    connectedAt: parseNeonTimestamp(row.connected_at),
    lastRefreshedAt: parseNeonTimestamp(row.last_refreshed_at),
    lastError: String(row.last_error || ""),
    updatedAt: parseNeonTimestamp(row.updated_at),
  };
}

export async function getStoredEasyParcelOAuthRecord(): Promise<EasyParcelOAuthStoredRecord | null> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return null;
  try {
    const sql = await ensureNeonSchema(neonUrl);
    const rows = (await sql`
      SELECT * FROM easyparcel_oauth_tokens WHERE config_key = 'default' LIMIT 1
    `) as Record<string, unknown>[];
    if (rows.length === 0) return null;
    const rec = hydrateOAuthRow(rows[0]);
    if (!rec.accessTokenEncrypted && !rec.refreshTokenEncrypted) {
      return null;
    }
    return rec;
  } catch {
    return null;
  }
}

export async function saveEasyParcelOAuthTokens(params: {
  environment: EasyParcelOAuthEnvironment;
  redirectUri: string;
  tokenResponse: EasyParcelOAuthTokenResponse;
  actor: string;
  accountName?: string;
  accountType?: string;
  isRefresh?: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return {
      ok: false,
      error: "Neon PostgreSQL is required to persist encrypted EasyParcel OAuth tokens.",
    };
  }

  const encryptionCheck = validateEasyParcelTokenEncryptionConfig();
  if (!encryptionCheck.ok) {
    return {
      ok: false,
      error: encryptionCheck.error,
    };
  }

  const nowIso = new Date().toISOString();

  try {
    const accessEnc = encryptEasyParcelToken(params.tokenResponse.accessToken);
    const refreshEnc = params.tokenResponse.refreshToken
      ? encryptEasyParcelToken(params.tokenResponse.refreshToken)
      : "";
    const sql = await ensureNeonSchema(neonUrl);
    if (params.isRefresh) {
      await sql`
        UPDATE easyparcel_oauth_tokens
        SET
          access_token_encrypted = ${accessEnc},
          refresh_token_encrypted = CASE
            WHEN ${refreshEnc} <> '' THEN ${refreshEnc}
            ELSE refresh_token_encrypted
          END,
          token_type = ${params.tokenResponse.tokenType},
          access_token_expires_at = ${params.tokenResponse.expiresAt}::timestamptz,
          refresh_token_expires_at = COALESCE(
            ${params.tokenResponse.refreshTokenExpiresAt}::timestamptz,
            refresh_token_expires_at
          ),
          last_refreshed_at = ${nowIso}::timestamptz,
          last_error = '',
          updated_at = ${nowIso}::timestamptz
        WHERE config_key = 'default'
      `;
    } else {
      let accountName = params.accountName ?? "";
      let accountType = params.accountType ?? "";
      if (!accountName) {
        const config = getEasyParcelOAuthConfig();
        const info = await openApiGetAccountInfo(params.tokenResponse.accessToken, {
          apiBaseUrl: config.apiBaseUrl,
        });
        if (info.ok) {
          accountName = info.data.accountName;
          accountType = info.data.accountType;
        }
      }

      await sql`
        INSERT INTO easyparcel_oauth_tokens (
          config_key, environment, client_id, redirect_uri,
          access_token_encrypted, refresh_token_encrypted, token_type,
          access_token_expires_at, refresh_token_expires_at,
          account_name, account_type, connected_by, connected_at,
          last_refreshed_at, last_error, updated_at
        ) VALUES (
          'default', ${params.environment}, ${params.tokenResponse.clientId}, ${params.redirectUri},
          ${accessEnc}, ${refreshEnc}, ${params.tokenResponse.tokenType},
          ${params.tokenResponse.expiresAt}::timestamptz,
          ${params.tokenResponse.refreshTokenExpiresAt}::timestamptz,
          ${accountName}, ${accountType}, ${params.actor}, ${nowIso}::timestamptz,
          ${nowIso}::timestamptz, '', ${nowIso}::timestamptz
        )
        ON CONFLICT (config_key) DO UPDATE SET
          environment = EXCLUDED.environment,
          client_id = EXCLUDED.client_id,
          redirect_uri = EXCLUDED.redirect_uri,
          access_token_encrypted = EXCLUDED.access_token_encrypted,
          refresh_token_encrypted = EXCLUDED.refresh_token_encrypted,
          token_type = EXCLUDED.token_type,
          access_token_expires_at = EXCLUDED.access_token_expires_at,
          refresh_token_expires_at = EXCLUDED.refresh_token_expires_at,
          account_name = EXCLUDED.account_name,
          account_type = EXCLUDED.account_type,
          connected_by = EXCLUDED.connected_by,
          connected_at = EXCLUDED.connected_at,
          last_refreshed_at = EXCLUDED.last_refreshed_at,
          last_error = '',
          updated_at = EXCLUDED.updated_at
      `;
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to save OAuth tokens.",
    };
  }
}

async function recordOAuthError(message: string): Promise<void> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return;
  try {
    const sql = await ensureNeonSchema(neonUrl);
    await sql`
      UPDATE easyparcel_oauth_tokens
      SET last_error = ${message.slice(0, 300)}, updated_at = NOW()
      WHERE config_key = 'default'
    `;
  } catch {
    // Non-fatal diagnostic write
  }
}

export async function disconnectEasyParcelOAuth(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return { ok: false, error: "Neon PostgreSQL is unavailable." };
  }
  try {
    const sql = await ensureNeonSchema(neonUrl);
    await sql`DELETE FROM easyparcel_oauth_tokens WHERE config_key = 'default'`;
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to disconnect EasyParcel OAuth.",
    };
  }
}

export async function getEasyParcelOAuthConnectionSummary(
  fallbackOrigin?: string
): Promise<EasyParcelOAuthConnectionSummary> {
  const config = getEasyParcelOAuthConfig(fallbackOrigin);
  const stored = await getStoredEasyParcelOAuthRecord();
  const hasToken = Boolean(
    stored &&
      (stored.accessTokenEncrypted || stored.refreshTokenEncrypted) &&
      (!stored.clientId || stored.clientId === config.clientId)
  );

  return {
    oauthConfigured: config.configured,
    connected: Boolean(config.configured && hasToken),
    environment: stored?.environment ?? "sandbox",
    apiVersion: config.apiVersion,
    apiBaseUrl: config.apiBaseUrl,
    redirectUri: stored?.redirectUri || config.redirectUri,
    accountName: stored?.accountName ?? "",
    accountType: stored?.accountType ?? "",
    connectedBy: stored?.connectedBy ?? "",
    connectedAt: stored?.connectedAt ?? null,
    accessTokenExpiresAt: stored?.accessTokenExpiresAt ?? null,
    refreshTokenExpiresAt: stored?.refreshTokenExpiresAt ?? null,
    lastRefreshedAt: stored?.lastRefreshedAt ?? null,
    lastError: stored?.lastError ?? "",
  };
}

/**
 * Returns a valid decrypted EasyParcel Open API OAuth 2.0 Bearer access token,
 * automatically refreshing via refresh_token when expired or nearing expiry.
 */
export async function getValidEasyParcelOAuthAccessToken(params?: {
  forceRefresh?: boolean;
  fallbackOrigin?: string;
}): Promise<
  | {
      ok: true;
      accessToken: string;
      environment: EasyParcelOAuthEnvironment;
      apiBaseUrl: string;
    }
  | { ok: false; code: string; status: number; error: string; retryable: boolean }
> {
  const config = getEasyParcelOAuthConfig(params?.fallbackOrigin);
  if (!config.configured) {
    return {
      ok: false,
      code: "OAUTH_NOT_CONFIGURED",
      status: 503,
      error: "EASYPARCEL_CLIENT_ID and EASYPARCEL_CLIENT_SECRET are not configured.",
      retryable: false,
    };
  }

  const encryptionCheck = validateEasyParcelTokenEncryptionConfig();
  if (!encryptionCheck.ok) {
    return {
      ok: false,
      code: "OAUTH_ENCRYPTION_KEY_INVALID",
      status: 503,
      error: encryptionCheck.error,
      retryable: false,
    };
  }

  const stored = await getStoredEasyParcelOAuthRecord();
  if (!stored) {
    return {
      ok: false,
      code: "OAUTH_NOT_CONNECTED",
      status: 503,
      error: "EasyParcel account is not connected yet. Connect via Admin -> EasyParcel Shipping.",
      retryable: false,
    };
  }

  const accessToken = decryptEasyParcelToken(stored.accessTokenEncrypted);
  const expiresMs = stored.accessTokenExpiresAt
    ? Date.parse(stored.accessTokenExpiresAt)
    : 0;
  const needsRefresh =
    Boolean(params?.forceRefresh) ||
    !accessToken ||
    !expiresMs ||
    Date.now() + EASYPARCEL_ACCESS_TOKEN_REFRESH_BUFFER_MS >= expiresMs;

  if (!needsRefresh && accessToken) {
    return {
      ok: true,
      accessToken,
      environment: stored.environment,
      apiBaseUrl: config.apiBaseUrl,
    };
  }

  // Acquire short refresh lock to avoid concurrent refresh token races
  const lockKey = `bylianiesa:easyparcel:oauth:refresh:${stored.environment}`;
  const lockToken = await acquireShortLock(lockKey, 15);
  if (!lockToken) {
    // Another worker is actively refreshing; wait briefly and reuse its fresh token from Neon
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 350));
      const polled = await getStoredEasyParcelOAuthRecord();
      if (!polled) break;
      const polledAccess = decryptEasyParcelToken(polled.accessTokenEncrypted);
      const polledExpMs = polled.accessTokenExpiresAt
        ? Date.parse(polled.accessTokenExpiresAt)
        : 0;
      const refreshedByPeer =
        Boolean(polled.lastRefreshedAt) &&
        polled.lastRefreshedAt !== stored.lastRefreshedAt;
      if (
        polledAccess &&
        polledExpMs &&
        Date.now() + EASYPARCEL_ACCESS_TOKEN_REFRESH_BUFFER_MS < polledExpMs &&
        (!params?.forceRefresh || refreshedByPeer)
      ) {
        return {
          ok: true,
          accessToken: polledAccess,
          environment: polled.environment,
          apiBaseUrl: config.apiBaseUrl,
        };
      }
    }
    return {
      ok: false,
      code: "OAUTH_REFRESH_IN_PROGRESS",
      status: 503,
      error: "EasyParcel token refresh is currently in progress. Please retry in a moment.",
      retryable: true,
    };
  }
  try {
    // Re-read after lock in case another worker already refreshed
    const latest = (await getStoredEasyParcelOAuthRecord()) ?? stored;
    const latestAccess = decryptEasyParcelToken(latest.accessTokenEncrypted);
    const latestExpMs = latest.accessTokenExpiresAt
      ? Date.parse(latest.accessTokenExpiresAt)
      : 0;
    if (
      !params?.forceRefresh &&
      latestAccess &&
      latestExpMs &&
      Date.now() + EASYPARCEL_ACCESS_TOKEN_REFRESH_BUFFER_MS < latestExpMs
    ) {
      return {
        ok: true,
        accessToken: latestAccess,
        environment: latest.environment,
        apiBaseUrl: config.apiBaseUrl,
      };
    }

    const refreshToken = decryptEasyParcelToken(latest.refreshTokenEncrypted);
    if (!refreshToken) {
      const msg =
        "Stored EasyParcel refresh token is missing or unreadable. Reconnect EasyParcel in Admin.";
      await recordOAuthError(msg);
      return {
        ok: false,
        code: "OAUTH_REAUTH_REQUIRED",
        status: 401,
        error: msg,
        retryable: false,
      };
    }

    const refreshed = await refreshEasyParcelAccessToken({
      config,
      refreshToken,
      redirectUri: latest.redirectUri || config.redirectUri,
    });

    if (!refreshed.ok) {
      await recordOAuthError(refreshed.error);
      return {
        ok: false,
        code: refreshed.code,
        status: refreshed.status,
        error: refreshed.error,
        retryable: refreshed.retryable,
      };
    }

    const saved = await saveEasyParcelOAuthTokens({
      environment: latest.environment,
      redirectUri: latest.redirectUri || config.redirectUri,
      tokenResponse: refreshed.data,
      actor: "system-token-refresh",
      isRefresh: true,
    });
    if (!saved.ok) {
      return {
        ok: false,
        code: "OAUTH_SAVE_FAILED",
        status: 500,
        error: saved.error,
        retryable: true,
      };
    }

    return {
      ok: true,
      accessToken: refreshed.data.accessToken,
      environment: latest.environment,
      apiBaseUrl: config.apiBaseUrl,
    };
  } finally {
    if (lockToken) {
      await releaseShortLock(lockKey);
    }
  }
}

/**
 * Executes an EasyParcel Open API call with an active Bearer token,
 * automatically refreshing and retrying once if EasyParcel responds 401.
 */
export async function withEasyParcelOAuthToken<T>(
  runner: (ctx: {
    accessToken: string;
    environment: EasyParcelOAuthEnvironment;
    apiBaseUrl: string;
  }) => Promise<EasyParcelApiResult<T>>,
  fallbackOrigin?: string
): Promise<EasyParcelApiResult<T>> {
  const tokenRes = await getValidEasyParcelOAuthAccessToken({ fallbackOrigin });
  if (!tokenRes.ok) return tokenRes;

  const first = await runner(tokenRes);
  if (first.ok || first.status !== 401) {
    return first;
  }

  // Token may have been revoked/rotated remotely; attempt one forced refresh + retry
  const retryTokenRes = await getValidEasyParcelOAuthAccessToken({
    forceRefresh: true,
    fallbackOrigin,
  });
  if (!retryTokenRes.ok) return retryTokenRes;
  return runner(retryTokenRes);
}
