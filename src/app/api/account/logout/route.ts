import { cookies } from "next/headers";
import { isHttpsRequest, noStoreJson, verifySameOrigin } from "@/lib/adminAuth";
import {
  CUSTOMER_SESSION_COOKIE,
  revokeCustomerSession,
} from "@/lib/customerAuth";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }

  const cookieStore = await cookies();
  const raw = cookieStore.get(CUSTOMER_SESSION_COOKIE)?.value;
  await revokeCustomerSession(raw);

  const response = noStoreJson({ ok: true }, 200);
  response.cookies.set(CUSTOMER_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: 0,
  });
  return response;
}
