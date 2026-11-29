import { noStoreJson, requireAdminApiAuth } from "@/lib/adminAuth";
import { listPaymentTransactionsForAdmin } from "@/lib/orderStorage";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAdminApiAuth("transactions:read");
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const status = (url.searchParams.get("status") || "all").trim();
  const query = (url.searchParams.get("q") || "").trim();

  const transactions = await listPaymentTransactionsForAdmin({
    status,
    query,
    limit: 150,
  });

  return noStoreJson(
    { ok: true, count: transactions.length, transactions },
    200
  );
}
