import {
  ADMIN_SESSION_COOKIE,
  isHttpsRequest,
  noStoreJson,
  verifySameOrigin,
} from "@/lib/adminAuth";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ error: "Request origin is not allowed." }, 403);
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
