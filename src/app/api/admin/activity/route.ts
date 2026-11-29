import { noStoreJson, requireAdminApiAuth } from "@/lib/adminAuth";
import { listAdminActivityLogs } from "@/lib/orderStorage";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApiAuth("system:read");
  if (!auth.ok) return auth.response;

  const logs = await listAdminActivityLogs(80);
  return noStoreJson({ ok: true, count: logs.length, logs }, 200);
}
