import {
  ADMIN_SESSION_COOKIE,
  SESSION_COOKIE_MAX_AGE,
  checkLoginRateLimit,
  clearLoginFailures,
  createSessionToken,
  getClientRateKey,
  isAdminConfigured,
  isHttpsRequest,
  noStoreJson,
  recordLoginFailure,
  verifySameOrigin,
} from "@/lib/adminAuth";
import { authenticateAdminAccount } from "@/lib/adminUsersStorage";
import { recordAdminActivity } from "@/lib/orderStorage";
import {
  checkDistributedLoginLockout,
  clearDistributedLoginFailures,
  recordDistributedLoginFailure,
} from "@/lib/rateLimit";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ error: "Request origin is not allowed." }, 403);
  }

  if (!isAdminConfigured()) {
    return noStoreJson(
      {
        error:
          "Admin authentication is not configured. Set ADMIN_PASSWORD and ADMIN_SESSION_SECRET in environment variables.",
      },
      503
    );
  }

  const rateKey = getClientRateKey(req);
  const rate = await checkDistributedLoginLockout(rateKey, checkLoginRateLimit);
  if (!rate.allowed) {
    return noStoreJson(
      {
        error: `Too many failed sign-in attempts. Try again in ${Math.ceil(rate.retryAfterSec / 60)} minutes.`,
      },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return noStoreJson({ error: "Invalid JSON request format." }, 400);
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return noStoreJson({ error: "Invalid request payload." }, 400);
  }

  const username =
    typeof (body as Record<string, unknown>).username === "string"
      ? ((body as Record<string, unknown>).username as string)
      : "";
  const password =
    typeof (body as Record<string, unknown>).password === "string"
      ? ((body as Record<string, unknown>).password as string)
      : "";

  if (!username.trim() || !password) {
    return noStoreJson(
      { error: "Enter both admin username and password." },
      400
    );
  }

  const authenticated = await authenticateAdminAccount(username, password);
  if (!authenticated.ok) {
    await recordDistributedLoginFailure(rateKey, recordLoginFailure);
    return noStoreJson(
      { error: "Incorrect admin username or password." },
      401
    );
  }

  await clearDistributedLoginFailures(rateKey, clearLoginFailures);
  const token = createSessionToken(authenticated.username, authenticated.role);
  await recordAdminActivity({
    actor: authenticated.username,
    action: "admin.login",
    targetType: "session",
    details: { role: authenticated.role },
  });

  const response = noStoreJson(
    { ok: true, username: authenticated.username, role: authenticated.role },
    200
  );
  response.cookies.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: SESSION_COOKIE_MAX_AGE,
  });
  return response;
}
