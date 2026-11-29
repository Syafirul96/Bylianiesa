import { noStoreJson, requireAdminApiAuth } from "@/lib/adminAuth";
import { listAdminCustomers } from "@/lib/orderStorage";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const query = (url.searchParams.get("q") || "").trim();
  const customers = await listAdminCustomers(query);

  return noStoreJson({ ok: true, count: customers.length, customers }, 200);
}
