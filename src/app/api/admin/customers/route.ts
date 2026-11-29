import {
  noStoreJson,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import { saveAdminCustomerNote } from "@/lib/customerStorage";
import { listAdminCustomers, recordAdminActivity } from "@/lib/orderStorage";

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
  const customerEmail =
    typeof rec.customerEmail === "string" ? rec.customerEmail : "";
  const note = typeof rec.note === "string" ? rec.note : "";

  const res = await saveAdminCustomerNote({
    customerEmail,
    note,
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
  });

  return noStoreJson({ ok: true }, 200);
}
