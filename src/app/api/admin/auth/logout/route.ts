import { cookies } from "next/headers";
import {
  ADMIN_SESSION_COOKIE,
  isHttpsRequest,
  noStoreJson,
  revokeAdminSessionToken,
  verifySameOrigin,
  verifySessionToken,
} from "@/lib/adminAuth";
import { recordAdminActivity } from "@/lib/orderStorage";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ error: "Request origin is not allowed." }, 403);
  }

  const cookieStore = await cookies();
  const rawToken = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  const verified = verifySessionToken(rawToken);
  await revokeAdminSessionToken(rawToken);

  if (verified.valid) {
    await recordAdminActivity({
      actor: verified.username,
      action: "admin.logout",
      targetType: "session",
      details: { role: verified.role },
    }).catch(() => {});
  }

  const response = noStoreJson({ ok: true }, 200);
  response.cookies.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: 0,
  });
  return response;
}
