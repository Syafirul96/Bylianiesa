import { getAdminSession, noStoreJson } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getAdminSession();
  return noStoreJson(
    {
      authenticated: session.authenticated,
      username: session.username,
      role: session.role,
      configured: session.configured,
    },
    200
  );
}
