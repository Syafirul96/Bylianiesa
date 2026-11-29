import {
  noStoreJson,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import {
  listOrdersForAdmin,
  recordAdminActivity,
  updateOrderFulfillmentStatus,
  type OrderLifecycleStatus,
} from "@/lib/orderStorage";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  const orders = await listOrdersForAdmin(100);
  // Strip private customer polling access tokens before returning to admin UI
  const safeOrders = orders.map(({ accessToken: _token, ...rest }) => {
    void _token;
    return rest;
  });

  return noStoreJson({ ok: true, count: safeOrders.length, orders: safeOrders }, 200);
}

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }

  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return noStoreJson({ ok: false, error: "Invalid JSON payload." }, 400);
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return noStoreJson({ ok: false, error: "Invalid request payload." }, 400);
  }

  const rec = body as Record<string, unknown>;
  const orderNumber =
    typeof rec.orderNumber === "string" ? rec.orderNumber.trim().toUpperCase() : "";
  const status = typeof rec.status === "string" ? (rec.status.trim() as OrderLifecycleStatus) : ("" as OrderLifecycleStatus);

  if (!orderNumber || !status) {
    return noStoreJson(
      { ok: false, error: "orderNumber and status are required." },
      400
    );
  }

  const updated = await updateOrderFulfillmentStatus(orderNumber, status);
  if (!updated.ok) {
    return noStoreJson({ ok: false, error: updated.error }, updated.status);
  }

  const { accessToken: _token, ...safeOrder } = updated.order;
  void _token;
  await recordAdminActivity({
    actor: auth.username,
    action: "order.status_updated",
    targetType: "order",
    targetId: orderNumber,
    details: { status },
  });
  return noStoreJson({ ok: true, order: safeOrder }, 200);
}
