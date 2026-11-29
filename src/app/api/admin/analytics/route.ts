import { noStoreJson, requireAdminApiAuth } from "@/lib/adminAuth";
import { getAdminAnalyticsOverview } from "@/lib/orderStorage";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAdminApiAuth("analytics:read");
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const range = (url.searchParams.get("range") || "30d").trim();
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");

  const analytics = await getAdminAnalyticsOverview({ range, from, to });
  return noStoreJson({ ok: true, analytics }, 200);
}
