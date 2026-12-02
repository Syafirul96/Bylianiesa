import {
  noStoreJson,
  readJsonBodyWithLimit,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import {
  saveAdminCustomerNote,
  updateAdminCustomerStatus,
  type CustomerAccountStatus,
} from "@/lib/customerStorage";
import { listAdminCustomers, recordAdminActivity } from "@/lib/orderStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

function maskPhone(phone: string): string {
  const clean = phone.trim();
  if (clean.length <= 4) return clean;
  return `${"*".repeat(Math.max(2, clean.length - 4))}${clean.slice(-4)}`;
}

export async function GET(req: Request) {
  const auth = await requireAdminApiAuth("customers:read");
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const query = (url.searchParams.get("q") || "").trim();
  const customers = await listAdminCustomers(query);

  // Restrict full raw phone exposure to super_admin and operations roles
  const canViewFullPii = auth.role === "super_admin" || auth.role === "operations";
  const scoped = canViewFullPii
    ? customers
    : customers.map((c) => ({ ...c, customerPhone: maskPhone(c.customerPhone) }));

  return noStoreJson(
    { ok: true, count: scoped.length, customers: scoped, canEditNotes: canViewFullPii },
    200
  );
}

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }

  const auth = await requireAdminApiAuth("customers:write");
  if (!auth.ok) return auth.response;

  const rate = await consumeRateLimit({
    namespace: "admin_customers_write",
    key: auth.username,
    limit: 40,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many customer updates. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const bodyRes = await readJsonBodyWithLimit(req, 16_384);
  if (!bodyRes.ok) return bodyRes.response;
  const rec = bodyRes.data;
  const customerEmail =
    typeof rec.customerEmail === "string" ? rec.customerEmail : "";

  if (typeof rec.status === "string" && rec.status.trim()) {
    const statusVal = rec.status.trim().toLowerCase() as CustomerAccountStatus;
    const statusRes = await updateAdminCustomerStatus({
      customerEmail,
      status: statusVal,
    });
    if (!statusRes.ok) {
      return noStoreJson({ ok: false, error: statusRes.error }, statusRes.status);
    }
    await recordAdminActivity({
      actor: auth.username,
      action: "customer.status_updated",
      targetType: "customer",
      targetId: customerEmail.trim().toLowerCase(),
      details: { status: statusVal },
    }).catch(() => {});
  }

  if (typeof rec.note === "string") {
    const res = await saveAdminCustomerNote({
      customerEmail,
      note: rec.note,
      actor: auth.username,
    });
    if (!res.ok) {
      return noStoreJson({ ok: false, error: res.error }, res.status);
    }

    await recordAdminActivity({
      actor: auth.username,
      action: "customer.note_updated",
      targetType: "customer",
      targetId: customerEmail.trim().toLowerCase(),
    }).catch(() => {});
  }

  return noStoreJson({ ok: true }, 200);
}
