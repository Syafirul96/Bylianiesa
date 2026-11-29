import {
  noStoreJson,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import {
  deleteDiscountCode,
  listDiscountCodes,
  upsertDiscountCode,
} from "@/lib/couponStorage";
import { recordAdminActivity } from "@/lib/orderStorage";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApiAuth("promotions:write");
  if (!auth.ok) return auth.response;

  const coupons = await listDiscountCodes();
  return noStoreJson({ ok: true, count: coupons.length, coupons }, 200);
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }

  const auth = await requireAdminApiAuth("promotions:write");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return noStoreJson({ ok: false, error: "Invalid JSON payload." }, 400);
  }

  const saved = await upsertDiscountCode(body);
  if (!saved.ok) {
    return noStoreJson({ ok: false, error: saved.error }, saved.status);
  }

  await recordAdminActivity({
    actor: auth.username,
    action: "coupon.saved",
    targetType: "discount_code",
    targetId: saved.coupon.code,
    details: {
      discountType: saved.coupon.discountType,
      discountValue: saved.coupon.discountValue,
      active: saved.coupon.active,
    },
  });

  return noStoreJson({ ok: true, coupon: saved.coupon }, 200);
}

export async function DELETE(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }

  const auth = await requireAdminApiAuth("promotions:write");
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const code = (url.searchParams.get("code") || "").trim();
  if (!code) {
    return noStoreJson({ ok: false, error: "code query parameter is required." }, 400);
  }

  const res = await deleteDiscountCode(code);
  if (!res.ok) {
    return noStoreJson({ ok: false, error: res.error }, res.status);
  }

  await recordAdminActivity({
    actor: auth.username,
    action: "coupon.deleted",
    targetType: "discount_code",
    targetId: code.toUpperCase(),
  });

  return noStoreJson({ ok: true }, 200);
}
