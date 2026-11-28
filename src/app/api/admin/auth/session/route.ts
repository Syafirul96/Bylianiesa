import { getAdminSession, noStoreJson } from "@/lib/adminAuth";

export async function GET() {
  const session = await getAdminSession();
  return noStoreJson(session, 200);
}
