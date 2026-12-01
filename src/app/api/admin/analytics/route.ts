import { noStoreJson, requireAdminApiAuth, roleHasPermission } from "@/lib/adminAuth";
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
  const canViewFullPii = roleHasPermission(auth.role, "orders:write");
  const safeAnalytics = canViewFullPii
    ? analytics
    : {
        ...analytics,
        recentOrders: analytics.recentOrders.map((order) => ({
          ...order,
          customerPhone:
            order.customerPhone.length > 4
              ? `${"*".repeat(Math.max(0, order.customerPhone.length - 4))}${order.customerPhone.slice(-4)}`
              : "****",
          shippingAddressLine1: "[Restricted]",
          shippingAddressLine2: "",
        })),
      };
  return noStoreJson({ ok: true, analytics: safeAnalytics }, 200);
}
