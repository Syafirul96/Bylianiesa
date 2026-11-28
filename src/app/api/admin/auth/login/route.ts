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
  verifyAdminCredentials,
  verifySameOrigin,
} from "@/lib/adminAuth";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ error: "Asal permintaan tidak dibenarkan." }, 403);
  }

  if (!isAdminConfigured()) {
    return noStoreJson(
      {
        error:
          "Pelayan admin belum dikonfigurasikan. Tetapkan ADMIN_PASSWORD dan ADMIN_SESSION_SECRET dalam pemboleh ubah persekitaran.",
      },
      503
    );
  }

  const rateKey = getClientRateKey(req);
  const rate = checkLoginRateLimit(rateKey);
  if (!rate.allowed) {
    return noStoreJson(
      {
        error: `Terlalu banyak percubaan log masuk gagal. Sila cuba lagi dalam ${Math.ceil(rate.retryAfterSec / 60)} minit.`,
      },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return noStoreJson({ error: "Format permintaan JSON tidak sah." }, 400);
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return noStoreJson({ error: "Format permintaan tidak sah." }, 400);
  }

  const username =
    typeof (body as Record<string, unknown>).username === "string"
      ? (body as Record<string, unknown>).username as string
      : "";
  const password =
    typeof (body as Record<string, unknown>).password === "string"
      ? (body as Record<string, unknown>).password as string
      : "";

  if (!username.trim() || !password) {
    return noStoreJson(
      { error: "Sila masukkan nama pengguna dan kata laluan admin." },
      400
    );
  }

  if (!verifyAdminCredentials(username, password)) {
    recordLoginFailure(rateKey);
    return noStoreJson(
      { error: "Nama pengguna atau kata laluan admin tidak tepat." },
      401
    );
  }

  clearLoginFailures(rateKey);
  const cleanUser = username.trim();
  const token = createSessionToken(cleanUser);
  const response = noStoreJson({ ok: true, username: cleanUser }, 200);
  response.cookies.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: SESSION_COOKIE_MAX_AGE,
  });
  return response;
}
