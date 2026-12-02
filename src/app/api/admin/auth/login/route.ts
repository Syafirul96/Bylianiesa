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
  readJsonBodyWithLimit,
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
          "Admin authentication is not configured. Set ADMIN_PASSWORD_HASH (or ADMIN_PASSWORD) and a >= 32-character ADMIN_SESSION_SECRET in environment variables.",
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

  const bodyRes = await readJsonBodyWithLimit(req, 8_192);
  if (!bodyRes.ok) return bodyRes.response;
  const body = bodyRes.data;

  const username =
    typeof body.username === "string" ? body.username : "";
  const password =
    typeof body.password === "string" ? body.password : "";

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
  const token = createSessionToken(
    authenticated.username,
    authenticated.role,
    authenticated.source,
    authenticated.tokenVersion
  );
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
