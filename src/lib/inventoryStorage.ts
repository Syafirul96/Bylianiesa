import { invalidateCatalogCache } from "@/lib/catalogCache";
import {
  ensureNeonSchema,
  getNeonConnectionString,
  parseNeonTimestamp,
} from "@/lib/neonDb";

export type InventoryMovementReason =
  | "order_paid"
  | "admin_adjustment"
  | "restock"
  | "damage"
  | "return_restock"
  | "catalog_sync";

export interface InventoryMovementRecord {
  id: number;
  productId: string;
  variantId: string | null;
  sku: string;
  delta: number;
  previousStock: number;
  newStock: number;
  reason: InventoryMovementReason;
  note: string;
  referenceId: string | null;
  actor: string;
  createdAt: string;
}

const VALID_REASONS = new Set<InventoryMovementReason>([
  "admin_adjustment",
  "restock",
  "damage",
  "return_restock",
]);

export async function listInventoryMovements(
  limit = 80
): Promise<InventoryMovementRecord[]> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return [];
  const sql = await ensureNeonSchema(neonUrl);
  const safeLimit = Math.max(1, Math.min(200, limit));
  const rows = (await sql`
    SELECT * FROM inventory_movements
    ORDER BY created_at DESC, id DESC
    LIMIT ${safeLimit}
  `) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: Number(r.id),
    productId: String(r.product_id),
    variantId: typeof r.variant_id === "string" ? r.variant_id : null,
    sku: String(r.sku),
    delta: Number(r.delta) || 0,
    previousStock: Number(r.previous_stock) || 0,
    newStock: Number(r.new_stock) || 0,
    reason: String(r.reason) as InventoryMovementReason,
    note: String(r.note || ""),
    referenceId: typeof r.reference_id === "string" ? r.reference_id : null,
    actor: String(r.actor || "admin"),
    createdAt: parseNeonTimestamp(r.created_at) ?? new Date().toISOString(),
  }));
}

/**
 * Atomically adjusts stock for a product or variant inside a Neon database transaction
 * with an advisory lock and writes an immutable inventory_movements audit row.
 */
export async function adjustInventoryStockTransactional(input: {
  productId: string;
  variantId?: string | null;
  newStock: number;
  reason: InventoryMovementReason;
  note?: string;
  actor: string;
}): Promise<
  | {
      ok: true;
      previousStock: number;
      newStock: number;
      delta: number;
      sku: string;
    }
  | { ok: false; error: string; status: number }
> {
  if (!VALID_REASONS.has(input.reason)) {
    return { ok: false, error: "Invalid stock adjustment reason.", status: 400 };
  }
  if (
    !Number.isInteger(input.newStock) ||
    input.newStock < 0 ||
    input.newStock > 1_000_000
  ) {
    return {
      ok: false,
      error: "Stock quantity must be an integer between 0 and 1,000,000.",
      status: 400,
    };
  }

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return { ok: false, error: "Database unavailable.", status: 503 };
  }

  const sql = await ensureNeonSchema(neonUrl);
  const cleanNote = (input.note || "").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 240);

  if (input.variantId) {
    const [, prevRows] = (await sql.transaction((txn) => [
      txn`SELECT pg_advisory_xact_lock(72819408)`,
      txn`
        WITH prev AS (
          SELECT variant_id, sku, stock_quantity
          FROM product_variants
          WHERE variant_id = ${input.variantId} AND product_id = ${input.productId}
          FOR UPDATE
        ),
        upd AS (
          UPDATE product_variants pv
          SET stock_quantity = ${input.newStock}, updated_at = NOW()
          FROM prev
          WHERE pv.variant_id = prev.variant_id AND pv.product_id = ${input.productId}
          RETURNING prev.sku, prev.stock_quantity AS previous_stock
        ),
        ins AS (
          INSERT INTO inventory_movements (
            product_id, variant_id, sku, delta, previous_stock, new_stock,
            reason, note, actor
          )
          SELECT
            ${input.productId}, ${input.variantId}, upd.sku,
            (${input.newStock} - upd.previous_stock), upd.previous_stock, ${input.newStock},
            ${input.reason}, ${cleanNote}, ${input.actor}
          FROM upd
        )
        SELECT sku, previous_stock FROM upd
      `,
    ])) as [unknown, Array<{ sku?: string; previous_stock?: number }>];

    if (!prevRows || prevRows.length === 0) {
      return { ok: false, error: "Variant not found.", status: 404 };
    }
    const previousStock = Number(prevRows[0].previous_stock) || 0;
    const sku = String(prevRows[0].sku || input.variantId);
    const delta = input.newStock - previousStock;

    await invalidateCatalogCache();
    return { ok: true, previousStock, newStock: input.newStock, delta, sku };
  }

  const [, prevRows] = (await sql.transaction((txn) => [
    txn`SELECT pg_advisory_xact_lock(72819408)`,
    txn`
      WITH prev AS (
        SELECT id, sku, stock_quantity
        FROM products
        WHERE id = ${input.productId}
        FOR UPDATE
      ),
      upd AS (
        UPDATE products p
        SET stock_quantity = ${input.newStock}, updated_at = NOW()
        FROM prev
        WHERE p.id = prev.id
        RETURNING prev.sku, prev.stock_quantity AS previous_stock
      ),
      ins AS (
        INSERT INTO inventory_movements (
          product_id, variant_id, sku, delta, previous_stock, new_stock,
          reason, note, actor
        )
        SELECT
          ${input.productId}, NULL, upd.sku,
          (${input.newStock} - upd.previous_stock), upd.previous_stock, ${input.newStock},
          ${input.reason}, ${cleanNote}, ${input.actor}
        FROM upd
      )
      SELECT sku, previous_stock FROM upd
    `,
  ])) as [unknown, Array<{ sku?: string; previous_stock?: number }>];

  if (!prevRows || prevRows.length === 0) {
    return { ok: false, error: "Product not found.", status: 404 };
  }
  const previousStock = Number(prevRows[0].previous_stock) || 0;
  const sku = String(prevRows[0].sku || input.productId);
  const delta = input.newStock - previousStock;

  await invalidateCatalogCache();
  return { ok: true, previousStock, newStock: input.newStock, delta, sku };
}
