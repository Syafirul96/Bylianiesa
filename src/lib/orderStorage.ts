import crypto from "node:crypto";
import {
  isBayarcashTransactionSuccessful,
  mapBayarcashStatusCode,
  type ApprovedBayarcashChannelId,
} from "@/lib/bayarcash";
import type { ValidatedCartLineItem } from "@/lib/cartEngine";
import { invalidateCatalogCache } from "@/lib/catalogCache";
import { ensureNeonSchema, getNeonConnectionString, parseNeonTimestamp } from "@/lib/neonDb";
import type { ShippingQuoteResult } from "@/lib/shippingEngine";

export type OrderLifecycleStatus =
  | "pending_payment"
  | "paid"
  | "failed"
  | "cancelled"
  | "processing"
  | "shipped"
  | "completed"
  | "refunded";

export type OrderPaymentStatus =
  | "unpaid"
  | "pending"
  | "paid"
  | "failed"
  | "cancelled"
  | "abandoned";

export interface OrderItemRecord {
  productId: string;
  slug: string;
  sku: string;
  variantId: string | null;
  variantNameMs: string | null;
  variantNameEn: string | null;
  nameMs: string;
  nameEn: string;
  unitPriceSen: number;
  quantity: number;
  lineTotalSen: number;
  customOptions: Record<string, string>;
}

export interface OrderRecord {
  orderNumber: string;
  accessToken: string;
  status: OrderLifecycleStatus;
  paymentStatus: OrderPaymentStatus;
  paymentProvider: string;
  paymentChannel: number | null;
  paymentIntentId: string | null;
  paymentTransactionId: string | null;
  paymentUrl: string | null;
  currency: string;
  subtotalSen: number;
  shippingSen: number;
  totalSen: number;
  shippingZoneId: string | null;
  shippingRateId: string | null;
  shippingMethodName: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddressLine1: string;
  shippingAddressLine2: string;
  shippingCity: string;
  shippingState: string;
  shippingPostcode: string;
  customerNotes: string;
  stockDeducted: boolean;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItemRecord[];
}

export interface CreateOrderCustomerInput {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddressLine1: string;
  shippingAddressLine2: string;
  shippingCity: string;
  shippingState: string;
  shippingPostcode: string;
  customerNotes: string;
  paymentChannel: ApprovedBayarcashChannelId;
}

export function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `BYL-${y}${m}${d}-${rand}`; // 19 chars (strictly <= 30 chars for Bayarcash)
}

function hydrateOrderRow(
  row: Record<string, unknown>,
  items: OrderItemRecord[]
): OrderRecord {
  return {
    orderNumber: String(row.order_number),
    accessToken: String(row.access_token || ""),
    status: row.status as OrderLifecycleStatus,
    paymentStatus: row.payment_status as OrderPaymentStatus,
    paymentProvider: String(row.payment_provider || "bayarcash"),
    paymentChannel:
      typeof row.payment_channel === "number" ? row.payment_channel : null,
    paymentIntentId:
      typeof row.payment_intent_id === "string" ? row.payment_intent_id : null,
    paymentTransactionId:
      typeof row.payment_transaction_id === "string"
        ? row.payment_transaction_id
        : null,
    paymentUrl: typeof row.payment_url === "string" ? row.payment_url : null,
    currency: String(row.currency || "MYR"),
    subtotalSen: Number(row.subtotal_sen) || 0,
    shippingSen: Number(row.shipping_sen) || 0,
    totalSen: Number(row.total_sen) || 0,
    shippingZoneId:
      typeof row.shipping_zone_id === "string" ? row.shipping_zone_id : null,
    shippingRateId:
      typeof row.shipping_rate_id === "string" ? row.shipping_rate_id : null,
    shippingMethodName: String(row.shipping_method_name || ""),
    customerName: String(row.customer_name || ""),
    customerEmail: String(row.customer_email || ""),
    customerPhone: String(row.customer_phone || ""),
    shippingAddressLine1: String(row.shipping_address_line1 || ""),
    shippingAddressLine2: String(row.shipping_address_line2 || ""),
    shippingCity: String(row.shipping_city || ""),
    shippingState: String(row.shipping_state || ""),
    shippingPostcode: String(row.shipping_postcode || ""),
    customerNotes: String(row.customer_notes || ""),
    stockDeducted: Boolean(row.stock_deducted),
    paidAt: parseNeonTimestamp(row.paid_at),
    createdAt: parseNeonTimestamp(row.created_at) ?? new Date().toISOString(),
    updatedAt: parseNeonTimestamp(row.updated_at) ?? new Date().toISOString(),
    items,
  };
}

function hydrateItemRow(row: Record<string, unknown>): OrderItemRecord {
  let customOptions: Record<string, string> = {};
  if (typeof row.custom_options === "string") {
    try {
      customOptions = JSON.parse(row.custom_options) as Record<string, string>;
    } catch {
      customOptions = {};
    }
  } else if (
    typeof row.custom_options === "object" &&
    row.custom_options !== null &&
    !Array.isArray(row.custom_options)
  ) {
    customOptions = row.custom_options as Record<string, string>;
  }

  return {
    productId: String(row.product_id),
    slug: String(row.slug),
    sku: String(row.sku),
    variantId: typeof row.variant_id === "string" ? row.variant_id : null,
    variantNameMs:
      typeof row.variant_name_ms === "string" ? row.variant_name_ms : null,
    variantNameEn:
      typeof row.variant_name_en === "string" ? row.variant_name_en : null,
    nameMs: String(row.name_ms),
    nameEn: String(row.name_en),
    unitPriceSen: Number(row.unit_price_sen) || 0,
    quantity: Number(row.quantity) || 1,
    lineTotalSen: Number(row.line_total_sen) || 0,
    customOptions,
  };
}

export async function createPendingOrder(params: {
  items: ValidatedCartLineItem[];
  subtotalSen: number;
  shippingQuote: ShippingQuoteResult;
  customer: CreateOrderCustomerInput;
}): Promise<
  | { ok: true; order: OrderRecord }
  | { ok: false; error: string; status: number }
> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return {
      ok: false,
      error: "Database is not configured for online checkout.",
      status: 503,
    };
  }

  const orderNumber = generateOrderNumber();
  const accessToken = crypto.randomBytes(20).toString("hex");
  const shippingSen = params.shippingQuote.shippingSen;
  const totalSen = params.subtotalSen + shippingSen;
  const nowIso = new Date().toISOString();
  const shippingMethodName = `${params.shippingQuote.zoneNameEn} (${params.shippingQuote.rateNameEn})`;

  const sql = await ensureNeonSchema(neonUrl);

  await sql.transaction((txn) => {
    const queries = [
      txn`
        INSERT INTO orders (
          order_number, access_token, status, payment_status, payment_provider,
          payment_channel, currency, subtotal_sen, shipping_sen, total_sen,
          shipping_zone_id, shipping_rate_id, shipping_method_name,
          customer_name, customer_email, customer_phone,
          shipping_address_line1, shipping_address_line2,
          shipping_city, shipping_state, shipping_postcode,
          customer_notes, stock_deducted, created_at, updated_at
        ) VALUES (
          ${orderNumber}, ${accessToken}, 'pending_payment', 'unpaid', 'bayarcash',
          ${params.customer.paymentChannel}, 'MYR', ${params.subtotalSen}, ${shippingSen}, ${totalSen},
          ${params.shippingQuote.zoneId}, ${params.shippingQuote.rateId}, ${shippingMethodName},
          ${params.customer.customerName}, ${params.customer.customerEmail}, ${params.customer.customerPhone},
          ${params.customer.shippingAddressLine1}, ${params.customer.shippingAddressLine2},
          ${params.customer.shippingCity}, ${params.customer.shippingState}, ${params.customer.shippingPostcode},
          ${params.customer.customerNotes}, FALSE, ${nowIso}::timestamptz, ${nowIso}::timestamptz
        )
      `,
    ];

    for (const item of params.items) {
      if (!item.valid || item.unitPriceSen === null) {
        continue;
      }
      const customJson = JSON.stringify(item.customOptions || {});
      queries.push(
        txn`
          INSERT INTO order_items (
            order_number, product_id, slug, sku,
            variant_id, variant_name_ms, variant_name_en,
            name_ms, name_en, unit_price_sen, quantity, line_total_sen,
            custom_options, created_at
          ) VALUES (
            ${orderNumber}, ${item.productId}, ${item.slug || item.productId}, ${item.sku || item.productId},
            ${item.variantId}, ${item.variantNameMs}, ${item.variantNameEn},
            ${item.nameMs}, ${item.nameEn}, ${item.unitPriceSen}, ${item.quantity}, ${item.lineSubtotalSen},
            ${customJson}::jsonb, ${nowIso}::timestamptz
          )
        `
      );
    }

    return queries;
  });

  const created = await getOrderByNumber(orderNumber);
  if (!created) {
    return { ok: false, error: "Failed to load created order.", status: 500 };
  }
  return { ok: true, order: created };
}

export async function attachBayarcashPaymentIntent(
  orderNumber: string,
  paymentIntentId: string,
  paymentUrl: string
): Promise<void> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return;
  const sql = await ensureNeonSchema(neonUrl);
  await sql`
    UPDATE orders
    SET payment_intent_id = ${paymentIntentId},
        payment_url = ${paymentUrl},
        payment_status = CASE WHEN payment_status = 'unpaid' THEN 'pending' ELSE payment_status END,
        updated_at = NOW()
    WHERE order_number = ${orderNumber}
  `;
}

export async function getOrderByNumber(
  orderNumber: string
): Promise<OrderRecord | null> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return null;
  const sql = await ensureNeonSchema(neonUrl);
  const rows = (await sql`
    SELECT * FROM orders WHERE order_number = ${orderNumber} LIMIT 1
  `) as Record<string, unknown>[];
  if (rows.length === 0) return null;

  const itemRows = (await sql`
    SELECT * FROM order_items WHERE order_number = ${orderNumber} ORDER BY id ASC
  `) as Record<string, unknown>[];

  return hydrateOrderRow(rows[0], itemRows.map(hydrateItemRow));
}

export async function listOrdersForAdmin(limit = 50): Promise<OrderRecord[]> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return [];
  const sql = await ensureNeonSchema(neonUrl);
  const safeLimit = Math.max(1, Math.min(200, limit));
  const orderRows = (await sql`
    SELECT * FROM orders ORDER BY created_at DESC LIMIT ${safeLimit}
  `) as Record<string, unknown>[];
  if (orderRows.length === 0) return [];

  const orderNumbers = orderRows.map((r) => String(r.order_number));
  const itemRows = (await sql`
    SELECT * FROM order_items
    WHERE order_number = ANY(${orderNumbers}::text[])
    ORDER BY id ASC
  `) as Record<string, unknown>[];

  const itemsByOrder = new Map<string, OrderItemRecord[]>();
  for (const row of itemRows) {
    const num = String(row.order_number);
    const list = itemsByOrder.get(num) ?? [];
    list.push(hydrateItemRow(row));
    itemsByOrder.set(num, list);
  }

  return orderRows.map((r) =>
    hydrateOrderRow(r, itemsByOrder.get(String(r.order_number)) ?? [])
  );
}

/**
 * Applies a cryptographically or API-verified Bayarcash transaction update to an order.
 * Strictly refuses to mark an order PAID unless verifiedChecksum OR verifiedViaApi is true,
 * statusCode === 3 (Successful), and amountSen matches order.totalSen exactly.
 */
export async function applyVerifiedBayarcashTransaction(params: {
  orderNumber: string;
  transactionId: string;
  paymentIntentId?: string | null;
  paymentChannel?: number | null;
  statusCode: number;
  statusDescription: string;
  amountSen: number;
  verifiedChecksum: boolean;
  verifiedViaApi: boolean;
  rawPayload: Record<string, unknown>;
}): Promise<
  | { ok: true; order: OrderRecord; transitionedToPaid: boolean }
  | { ok: false; error: string; status: number }
> {
  if (!params.verifiedChecksum && !params.verifiedViaApi) {
    return {
      ok: false,
      error: "Refused to process unverified Bayarcash transaction.",
      status: 403,
    };
  }

  const order = await getOrderByNumber(params.orderNumber);
  if (!order) {
    return { ok: false, error: "Order not found.", status: 404 };
  }

  if (params.amountSen !== order.totalSen) {
    return {
      ok: false,
      error: "Transaction amount does not match order total.",
      status: 422,
    };
  }

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return { ok: false, error: "Database unavailable.", status: 503 };
  }
  const sql = await ensureNeonSchema(neonUrl);
  const mappedPayment = mapBayarcashStatusCode(params.statusCode);
  const isSuccess = isBayarcashTransactionSuccessful(params.statusCode);
  const alreadyPaid = order.paymentStatus === "paid";
  const shouldTransitionToPaid = isSuccess && !alreadyPaid;

  const nextOrderStatus: OrderLifecycleStatus = alreadyPaid
    ? order.status
    : isSuccess
      ? "paid"
      : mappedPayment === "failed"
        ? "failed"
        : mappedPayment === "cancelled" || mappedPayment === "abandoned"
          ? "cancelled"
          : "pending_payment";

  const nextPaymentStatus: OrderPaymentStatus = alreadyPaid
    ? "paid"
    : mappedPayment;

  const rawJson = JSON.stringify(params.rawPayload);

  await sql.transaction((txn) => {
    const queries = [
      txn`SELECT pg_advisory_xact_lock(72819408)`,
      txn`
        INSERT INTO payment_transactions (
          order_number, provider, transaction_id, payment_intent_id,
          payment_channel, status_code, status_description, amount_sen,
          verified_checksum, verified_via_api, raw_payload
        ) VALUES (
          ${order.orderNumber}, 'bayarcash', ${params.transactionId}, ${params.paymentIntentId ?? order.paymentIntentId},
          ${params.paymentChannel ?? order.paymentChannel}, ${params.statusCode},
          ${params.statusDescription.slice(0, 200)}, ${params.amountSen},
          ${params.verifiedChecksum}, ${params.verifiedViaApi}, ${rawJson}::jsonb
        )
        ON CONFLICT (provider, transaction_id, status_code) DO UPDATE SET
          verified_checksum = payment_transactions.verified_checksum OR EXCLUDED.verified_checksum,
          verified_via_api = payment_transactions.verified_via_api OR EXCLUDED.verified_via_api
      `,
      txn`
        UPDATE orders
        SET status = ${nextOrderStatus},
            payment_status = ${nextPaymentStatus},
            payment_transaction_id = ${params.transactionId},
            paid_at = CASE WHEN ${shouldTransitionToPaid} THEN NOW() ELSE paid_at END,
            stock_deducted = CASE WHEN ${shouldTransitionToPaid} THEN TRUE ELSE stock_deducted END,
            updated_at = NOW()
        WHERE order_number = ${order.orderNumber}
      `,
    ];

    // Atomically deduct stock and boost popularity ONLY on verified first transition to PAID
    if (shouldTransitionToPaid && !order.stockDeducted) {
      for (const item of order.items) {
        if (item.variantId) {
          queries.push(
            txn`
              UPDATE product_variants
              SET stock_quantity = GREATEST(0, stock_quantity - ${item.quantity}),
                  updated_at = NOW()
              WHERE variant_id = ${item.variantId}
            `
          );
        } else {
          queries.push(
            txn`
              UPDATE products
              SET stock_quantity = GREATEST(0, stock_quantity - ${item.quantity}),
                  updated_at = NOW()
              WHERE id = ${item.productId}
            `
          );
        }
        queries.push(
          txn`
            UPDATE products
            SET popularity_score = popularity_score + ${item.quantity}
            WHERE id = ${item.productId}
          `
        );
      }
    }

    return queries;
  });

  if (shouldTransitionToPaid) {
    await invalidateCatalogCache();
  }

  const updated = (await getOrderByNumber(order.orderNumber)) ?? order;
  return {
    ok: true,
    order: updated,
    transitionedToPaid: shouldTransitionToPaid,
  };
}

const ALLOWED_ADMIN_FULFILLMENT_STATUSES = new Set<OrderLifecycleStatus>([
  "processing",
  "shipped",
  "completed",
  "cancelled",
  "refunded",
]);

/**
 * Allows authenticated admins to update fulfillment progress for already-paid orders
 * (or cancel unpaid orders). Never allows bypassing Bayarcash verification to mark an order PAID.
 */
export async function updateOrderFulfillmentStatus(
  orderNumber: string,
  nextStatus: OrderLifecycleStatus
): Promise<
  | { ok: true; order: OrderRecord }
  | { ok: false; error: string; status: number }
> {
  if (!ALLOWED_ADMIN_FULFILLMENT_STATUSES.has(nextStatus)) {
    return { ok: false, error: "Invalid order fulfillment status.", status: 400 };
  }

  const existing = await getOrderByNumber(orderNumber);
  if (!existing) {
    return { ok: false, error: "Order not found.", status: 404 };
  }

  if (
    (nextStatus === "processing" ||
      nextStatus === "shipped" ||
      nextStatus === "completed" ||
      nextStatus === "refunded") &&
    existing.paymentStatus !== "paid"
  ) {
    return {
      ok: false,
      error: "Cannot fulfill or refund an order that has not been verified as PAID via Bayarcash.",
      status: 422,
    };
  }

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return { ok: false, error: "Database unavailable.", status: 503 };
  }
  const sql = await ensureNeonSchema(neonUrl);
  await sql`
    UPDATE orders
    SET status = ${nextStatus}, updated_at = NOW()
    WHERE order_number = ${orderNumber}
  `;

  const updated = (await getOrderByNumber(orderNumber)) ?? existing;
  return { ok: true, order: updated };
}
