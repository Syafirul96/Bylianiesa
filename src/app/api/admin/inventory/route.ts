import { revalidatePath } from "next/cache";
import {
  noStoreJson,
  readJsonBodyWithLimit,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import {
  adjustInventoryStockTransactional,
  listInventoryMovements,
  type InventoryMovementReason,
} from "@/lib/inventoryStorage";
import { recordAdminActivity } from "@/lib/orderStorage";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApiAuth("inventory:write");
  if (!auth.ok) return auth.response;

  const movements = await listInventoryMovements(100);
  return noStoreJson({ ok: true, count: movements.length, movements }, 200);
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }

  const auth = await requireAdminApiAuth("inventory:write");
  if (!auth.ok) return auth.response;

  const bodyRes = await readJsonBodyWithLimit(req, 16_384);
  if (!bodyRes.ok) return bodyRes.response;
  const rec = bodyRes.data;
  const productId = typeof rec.productId === "string" ? rec.productId.trim() : "";
  const variantId =
    typeof rec.variantId === "string" && rec.variantId.trim()
      ? rec.variantId.trim()
      : null;
  const newStock = Number(rec.newStock);
  const reason =
    typeof rec.reason === "string"
      ? (rec.reason.trim() as InventoryMovementReason)
      : "admin_adjustment";
  const note = typeof rec.note === "string" ? rec.note : "";

  if (!productId) {
    return noStoreJson({ ok: false, error: "productId is required." }, 400);
  }

  const result = await adjustInventoryStockTransactional({
    productId,
    variantId,
    newStock,
    reason,
    note,
    actor: auth.username,
  });

  if (!result.ok) {
    return noStoreJson({ ok: false, error: result.error }, result.status);
  }

  try {
    revalidatePath("/", "layout");
    revalidatePath("/products");
  } catch {
    // Non-fatal
  }

  await recordAdminActivity({
    actor: auth.username,
    action: "inventory.adjusted",
    targetType: variantId ? "product_variant" : "product",
    targetId: variantId || productId,
    details: {
      sku: result.sku,
      previousStock: result.previousStock,
      newStock: result.newStock,
      delta: result.delta,
      reason,
    },
  });

  return noStoreJson({ ok: true, adjustment: result }, 200);
}
