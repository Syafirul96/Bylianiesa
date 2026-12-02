import { getClientRateKey, noStoreJson, requireAdminApiAuth } from "@/lib/adminAuth";
import { listEasyParcelShipmentsForAdmin } from "@/lib/easyparcelStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAdminApiAuth("shipping:write");
  if (!auth.ok) return auth.response;

  const rate = await consumeRateLimit({
    namespace: "admin_easyparcel_shipments",
    key: `${auth.username}:${getClientRateKey(req)}`,
    limit: 60,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many shipment list requests. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const url = new URL(req.url);
  const status = (url.searchParams.get("status") || "all").trim();
  const query = (url.searchParams.get("q") || "").trim();

  const allItems = await listEasyParcelShipmentsForAdmin({ limit: 150 });
  const counts = {
    total: allItems.length,
    pending: 0,
    booked: 0,
    inTransit: 0,
    delivered: 0,
    failed: 0,
    cancelled: 0,
  };

  for (const item of allItems) {
    const st = item.shipment?.shipmentStatus ?? "pending";
    if (st === "pending" || st === "submitted" || st === "booking_in_progress") {
      counts.pending += 1;
    } else if (st === "booked") {
      counts.booked += 1;
    } else if (st === "collected" || st === "in_transit") {
      counts.inTransit += 1;
    } else if (st === "delivered") {
      counts.delivered += 1;
    } else if (st === "failed") {
      counts.failed += 1;
    } else if (st === "cancelled" || st === "returned") {
      counts.cancelled += 1;
    }
  }

  const filtered =
    status === "all" && !query
      ? allItems
      : await listEasyParcelShipmentsForAdmin({ status, query, limit: 150 });

  return noStoreJson(
    {
      ok: true,
      counts,
      items: filtered,
    },
    200
  );
}
