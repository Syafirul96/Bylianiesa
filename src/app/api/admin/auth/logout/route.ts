import { cookies } from "next/headers";
import {
  ADMIN_SESSION_COOKIE,
  isHttpsRequest,
  noStoreJson,
  revokeAdminSessionToken,
  verifySameOrigin,
} from "@/lib/adminAuth";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ error: "Request origin is not allowed." }, 403);
  }

  const cookieStore = await cookies();
  const rawToken = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  await revokeAdminSessionToken(rawToken);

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
