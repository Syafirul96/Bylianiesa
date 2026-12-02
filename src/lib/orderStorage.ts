import crypto from "node:crypto";
import {
  DEFAULT_PAYMENT_EXPIRY_MINUTES,
  isBayarcashTransactionSuccessful,
  isOrderPaymentExpired,
  isValidBayarcashCurrency,
  mapBayarcashStatusCode,
  type ApprovedBayarcashChannelId,
} from "@/lib/bayarcash";
import type { ValidatedCartLineItem } from "@/lib/cartEngine";
import { invalidateCatalogCache } from "@/lib/catalogCache";
import {
  ensureNeonSchema,
  getNeonConnectionString,
  parseNeonTimestamp,
} from "@/lib/neonDb";
import type { ShippingQuoteResult } from "@/lib/shippingEngine";

export type OrderLifecycleStatus =
  | "pending_payment"
  | "paid"
  | "failed"
  | "cancelled"
  | "expired"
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
  | "abandoned"
  | "expired";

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
  idempotencyKey: string | null;
  status: OrderLifecycleStatus;
  paymentStatus: OrderPaymentStatus;
  paymentProvider: string;
  paymentChannel: number | null;
  paymentIntentId: string | null;
  paymentTransactionId: string | null;
  paymentUrl: string | null;
  paymentExpiresAt: string | null;
  currency: string;
  subtotalSen: number;
  discountSen: number;
  couponCode: string | null;
  shippingSen: number;
  totalSen: number;
  customerId: string | null;
  shippingZoneId: string | null;
  shippingRateId: string | null;
  shippingMethodName: string;
  shippingProvider: "zone" | "easyparcel";
  shippingFulfilmentMode: "dropoff" | "pickup" | null;
  shippingOriginPostcode: string | null;
  easyparcelQuotationRef: string | null;
  easyparcelQuotedAt: string | null;
  easyparcelQuoteExpiresAt: string | null;
  easyparcelServiceId: string | null;
  easyparcelCourierId: string | null;
  parcelWeightKg: number | null;
  parcelDimensionsCm: { width: number; length: number; height: number } | null;
  trackingNumber: string;
  courierName: string;
  estimatedDelivery: string;
  shippedAt: string | null;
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

export interface PaymentTransactionAdminRecord {
  id: number;
  orderNumber: string;
  provider: string;
  transactionId: string;
  merchantReference: string;
  paymentIntentId: string | null;
  paymentChannel: number | null;
  currency: string;
  statusCode: number;
  statusDescription: string;
  mappedStatus: "successful" | "pending" | "failed" | "expired";
  amountSen: number;
  verifiedChecksum: boolean;
  verifiedViaApi: boolean;
  customerName: string;
  customerEmail: string;
  orderStatus: string;
  orderPaymentStatus: string;
  createdAt: string;
}

export interface AdminCustomerSummary {
  customerEmail: string;
  customerName: string;
  customerPhone: string;
  shippingState: string;
  shippingCity: string;
  orderCount: number;
  paidOrderCount: number;
  totalSpentSen: number;
  lastOrderAt: string;
  recentOrderNumbers: string[];
  hasAccount?: boolean;
  accountStatus?: "active" | "vip" | "suspended" | null;
  note?: string;
}

export interface AdminActivityLogRecord {
  id: number;
  actor: string;
  action: string;
  targetType: string;
  targetId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface AdminInventoryAlertItem {
  productId: string;
  sku: string;
  nameEn: string;
  stockQuantity: number;
  lowStockThreshold: number;
  state: "out_of_stock" | "low_stock";
}

export interface AdminAnalyticsOverview {
  range: string;
  fromIso: string | null;
  toIso: string | null;
  kpis: {
    totalRevenueSen: number;
    todayRevenueSen: number;
    monthlyRevenueSen: number;
    totalOrders: number;
    pendingOrders: number;
    pendingPayments: number;
    processingOrders: number;
    shippedOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    paidOrders: number;
    failedPayments: number;
    expiredPayments: number;
    totalCustomers: number;
    activeShipments: number;
    averageOrderValueSen: number;
    paymentSuccessRatePct: number;
  };
  bestSellingProducts: Array<{
    productId: string;
    nameEn: string;
    sku: string;
    unitsSold: number;
    revenueSen: number;
  }>;
  dailyTrends: Array<{
    day: string;
    orders: number;
    paidOrders: number;
    revenueSen: number;
  }>;
  inventoryAlerts: AdminInventoryAlertItem[];
  recentActivities: AdminActivityLogRecord[];
  recentOrders: Array<Omit<OrderRecord, "accessToken">>;
  recentTransactions: PaymentTransactionAdminRecord[];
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
  idempotencyKey?: string | null;
  customerId?: string | null;
}

export function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `BYL-${y}${m}${d}-${rand}`;
}

function hydrateOrderRow(
  row: Record<string, unknown>,
  items: OrderItemRecord[]
): OrderRecord {
  const paymentExpiresAt = parseNeonTimestamp(row.payment_expires_at);
  let status = row.status as OrderLifecycleStatus;
  let paymentStatus = row.payment_status as OrderPaymentStatus;

  if (isOrderPaymentExpired(paymentExpiresAt, paymentStatus)) {
    status = "expired";
    paymentStatus = "expired";
  }

  return {
    orderNumber: String(row.order_number),
    accessToken: String(row.access_token || ""),
    idempotencyKey:
      typeof row.idempotency_key === "string" ? row.idempotency_key : null,
    status,
    paymentStatus,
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
    paymentExpiresAt,
    currency: String(row.currency || "MYR"),
    subtotalSen: Number(row.subtotal_sen) || 0,
    discountSen: Number(row.discount_sen) || 0,
    couponCode: typeof row.coupon_code === "string" ? row.coupon_code : null,
    shippingSen: Number(row.shipping_sen) || 0,
    totalSen: Number(row.total_sen) || 0,
    customerId: typeof row.customer_id === "string" ? row.customer_id : null,
    shippingZoneId:
      typeof row.shipping_zone_id === "string" ? row.shipping_zone_id : null,
    shippingRateId:
      typeof row.shipping_rate_id === "string" ? row.shipping_rate_id : null,
    shippingMethodName: String(row.shipping_method_name || ""),
    shippingProvider:
      row.shipping_provider === "easyparcel" ? "easyparcel" : "zone",
    shippingFulfilmentMode:
      row.shipping_fulfilment_mode === "pickup"
        ? "pickup"
        : row.shipping_fulfilment_mode === "dropoff"
          ? "dropoff"
          : null,
    shippingOriginPostcode:
      typeof row.shipping_origin_postcode === "string" && row.shipping_origin_postcode
        ? row.shipping_origin_postcode
        : null,
    easyparcelQuotationRef:
      typeof row.easyparcel_quotation_ref === "string" && row.easyparcel_quotation_ref
        ? row.easyparcel_quotation_ref
        : null,
    easyparcelQuotedAt: parseNeonTimestamp(row.easyparcel_quoted_at),
    easyparcelQuoteExpiresAt: parseNeonTimestamp(row.easyparcel_quote_expires_at),
    easyparcelServiceId:
      typeof row.easyparcel_service_id === "string" && row.easyparcel_service_id
        ? row.easyparcel_service_id
        : null,
    easyparcelCourierId:
      typeof row.easyparcel_courier_id === "string" && row.easyparcel_courier_id
        ? row.easyparcel_courier_id
        : null,
    parcelWeightKg:
      row.parcel_weight_kg !== null && row.parcel_weight_kg !== undefined
        ? Number(row.parcel_weight_kg) || null
        : null,
    parcelDimensionsCm: (() => {
      const raw = row.parcel_dimensions_cm;
      const parsed =
        typeof raw === "string"
          ? (() => {
              try {
                return JSON.parse(raw) as unknown;
              } catch {
                return null;
              }
            })()
          : raw;
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        !Array.isArray(parsed)
      ) {
        const rec = parsed as Record<string, unknown>;
        const w = Number(rec.width);
        const l = Number(rec.length);
        const h = Number(rec.height);
        if (Number.isFinite(w) && Number.isFinite(l) && Number.isFinite(h)) {
          return { width: w, length: l, height: h };
        }
      }
      return null;
    })(),
    trackingNumber: String(row.tracking_number || ""),
    courierName: String(row.courier_name || ""),
    estimatedDelivery: String(row.estimated_delivery || ""),
    shippedAt: parseNeonTimestamp(row.shipped_at),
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

export async function syncExpiredPendingOrders(): Promise<void> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return;
  try {
    const sql = await ensureNeonSchema(neonUrl);
    await sql`
      UPDATE orders
      SET status = 'expired',
          payment_status = 'expired',
          updated_at = NOW()
      WHERE payment_status IN ('unpaid', 'pending')
        AND payment_expires_at IS NOT NULL
        AND payment_expires_at < NOW()
    `;
  } catch {
    // Non-fatal background expiry sweep
  }
}

export async function getOrderByIdempotencyKey(
  idempotencyKey: string
): Promise<OrderRecord | null> {
  const cleaned = idempotencyKey.trim();
  if (!cleaned) return null;
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return null;
  const sql = await ensureNeonSchema(neonUrl);
  const rows = (await sql`
    SELECT * FROM orders WHERE idempotency_key = ${cleaned} LIMIT 1
  `) as Record<string, unknown>[];
  if (rows.length === 0) return null;
  const orderNumber = String(rows[0].order_number);
  const itemRows = (await sql`
    SELECT * FROM order_items WHERE order_number = ${orderNumber} ORDER BY id ASC
  `) as Record<string, unknown>[];
  return hydrateOrderRow(rows[0], itemRows.map(hydrateItemRow));
}

export interface EasyParcelOrderSelection {
  provider: "easyparcel";
  fulfilmentMode: "dropoff" | "pickup";
  originPostcode: string;
  quotationRef: string | null;
  quotedAt: string | null;
  quoteExpiresAt: string | null;
  serviceId: string;
  courierId: string;
  courierName: string;
  serviceName: string;
  deliveryEta: string;
  weightKg: number;
  dimensionsCm: { width: number; length: number; height: number };
}

export async function createPendingOrder(params: {
  items: ValidatedCartLineItem[];
  subtotalSen: number;
  discountSen?: number;
  couponCode?: string | null;
  shippingQuote: ShippingQuoteResult;
  easyparcelSelection?: EasyParcelOrderSelection | null;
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
  const discountSen = Math.max(
    0,
    Math.min(params.subtotalSen, Math.trunc(params.discountSen ?? 0))
  );
  const couponCode = params.couponCode ? params.couponCode.trim().toUpperCase() : null;
  const shippingSen = params.shippingQuote.shippingSen;
  const totalSen = Math.max(0, params.subtotalSen - discountSen) + shippingSen;
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAtIso = new Date(
    now.getTime() + DEFAULT_PAYMENT_EXPIRY_MINUTES * 60_000
  ).toISOString();
  const ep = params.easyparcelSelection ?? null;
  const shippingProvider: "zone" | "easyparcel" = ep ? "easyparcel" : "zone";
  const shippingFulfilmentMode = ep ? ep.fulfilmentMode : null;
  const shippingOriginPostcode = ep ? ep.originPostcode.slice(0, 10) : null;
  const easyparcelQuotationRef = ep?.quotationRef ? ep.quotationRef.slice(0, 80) : null;
  const easyparcelQuotedAt = ep?.quotedAt ?? null;
  const easyparcelQuoteExpiresAt = ep?.quoteExpiresAt ?? null;
  const shippingMethodName = ep
    ? `${ep.courierName} (${ep.serviceName})`.slice(0, 140)
    : `${params.shippingQuote.zoneNameEn} (${params.shippingQuote.rateNameEn})`;
  const courierName = ep ? ep.courierName.slice(0, 80) : "";
  const estimatedDelivery = ep ? ep.deliveryEta.slice(0, 80) : "";
  const easyparcelServiceId = ep ? ep.serviceId.slice(0, 80) : null;
  const easyparcelCourierId = ep ? ep.courierId.slice(0, 80) : null;
  const parcelWeightKg = ep ? ep.weightKg : null;
  const parcelDimensionsJson = ep ? JSON.stringify(ep.dimensionsCm) : null;
  const idempotencyKey = params.customer.idempotencyKey?.trim() || null;
  const customerId = params.customer.customerId?.trim() || null;

  const sql = await ensureNeonSchema(neonUrl);

  await sql.transaction((txn) => {
    const queries = [
      txn`
        INSERT INTO orders (
          order_number, access_token, idempotency_key, status, payment_status, payment_provider,
          payment_channel, payment_expires_at, currency, subtotal_sen, discount_sen, coupon_code,
          shipping_sen, total_sen, customer_id,
          shipping_zone_id, shipping_rate_id, shipping_method_name,
          shipping_provider, shipping_fulfilment_mode, shipping_origin_postcode,
          easyparcel_quotation_ref, easyparcel_quoted_at, easyparcel_quote_expires_at,
          easyparcel_service_id, easyparcel_courier_id,
          parcel_weight_kg, parcel_dimensions_cm, courier_name, estimated_delivery,
          customer_name, customer_email, customer_phone,
          shipping_address_line1, shipping_address_line2,
          shipping_city, shipping_state, shipping_postcode,
          customer_notes, stock_deducted, created_at, updated_at
        ) VALUES (
          ${orderNumber}, ${accessToken}, ${idempotencyKey}, 'pending_payment', 'unpaid', 'bayarcash',
          ${params.customer.paymentChannel}, ${expiresAtIso}::timestamptz, 'MYR',
          ${params.subtotalSen}, ${discountSen}, ${couponCode},
          ${shippingSen}, ${totalSen}, ${customerId},
          ${params.shippingQuote.zoneId}, ${params.shippingQuote.rateId}, ${shippingMethodName},
          ${shippingProvider}, ${shippingFulfilmentMode}, ${shippingOriginPostcode},
          ${easyparcelQuotationRef}, ${easyparcelQuotedAt}::timestamptz, ${easyparcelQuoteExpiresAt}::timestamptz,
          ${easyparcelServiceId}, ${easyparcelCourierId},
          ${parcelWeightKg}, ${parcelDimensionsJson}::jsonb, ${courierName}, ${estimatedDelivery},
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

  const order = hydrateOrderRow(rows[0], itemRows.map(hydrateItemRow));
  // Persist expired state cleanly if detected
  if (
    order.paymentStatus === "expired" &&
    rows[0].payment_status !== "expired"
  ) {
    await sql`
      UPDATE orders
      SET status = 'expired', payment_status = 'expired', updated_at = NOW()
      WHERE order_number = ${orderNumber}
        AND payment_status IN ('unpaid', 'pending')
    `;
  }
  return order;
}

export async function listOrdersForAdmin(limit = 100): Promise<OrderRecord[]> {
  await syncExpiredPendingOrders();
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return [];
  const sql = await ensureNeonSchema(neonUrl);
  const safeLimit = Math.max(1, Math.min(250, limit));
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
 * Verifies: signature/API authenticity, order existence, currency === MYR, exact MYR sen amount match,
 * and idempotent stock deduction ONLY when statusCode === 3 (Successful).
 */
export async function applyVerifiedBayarcashTransaction(params: {
  orderNumber: string;
  transactionId: string;
  merchantReference?: string;
  paymentIntentId?: string | null;
  paymentChannel?: number | null;
  currency?: string;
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

  const txId = params.transactionId.trim().slice(0, 120);
  if (!txId || !Number.isInteger(params.amountSen) || params.amountSen <= 0) {
    return { ok: false, error: "Invalid transaction reference or amount.", status: 400 };
  }

  const currency = (params.currency || "MYR").trim().toUpperCase();
  if (!isValidBayarcashCurrency(currency)) {
    return {
      ok: false,
      error: "Unsupported transaction currency. Expected MYR.",
      status: 422,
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

  // Prevent cross-order transaction ID replay
  const existingTx = (await sql`
    SELECT order_number FROM payment_transactions
    WHERE provider = 'bayarcash'
      AND transaction_id = ${txId}
      AND status_code = ${params.statusCode}
    LIMIT 1
  `) as Array<{ order_number?: string }>;
  if (existingTx.length > 0 && existingTx[0].order_number !== order.orderNumber) {
    return {
      ok: false,
      error: "Transaction ID is already associated with a different order.",
      status: 409,
    };
  }
  const mappedPayment = mapBayarcashStatusCode(params.statusCode);
  const isSuccess = isBayarcashTransactionSuccessful(params.statusCode);
  const alreadyPaid = order.paymentStatus === "paid";
  const isTerminalUnpaid =
    order.status === "failed" ||
    order.status === "cancelled" ||
    order.status === "expired";

  // Never regress a terminal unpaid order back to pending_payment on a stale pending callback
  const nextOrderStatus: OrderLifecycleStatus = alreadyPaid
    ? order.status
    : isSuccess
      ? "paid"
      : mappedPayment === "failed"
        ? "failed"
        : mappedPayment === "cancelled" || mappedPayment === "abandoned"
          ? "cancelled"
          : isTerminalUnpaid
            ? order.status
            : "pending_payment";

  const nextPaymentStatus: OrderPaymentStatus = alreadyPaid
    ? "paid"
    : isSuccess
      ? "paid"
      : isTerminalUnpaid && mappedPayment === "pending"
        ? order.paymentStatus
        : mappedPayment;

  const merchantReference = (params.merchantReference || "").trim().slice(0, 120);
  const rawJson = JSON.stringify(params.rawPayload);

  const txResults = await sql.transaction((txn) => {
    const queries = [
      txn`SELECT pg_advisory_xact_lock(72819408)`,
      txn`
        INSERT INTO payment_transactions (
          order_number, provider, transaction_id, merchant_reference, payment_intent_id,
          payment_channel, currency, status_code, status_description, amount_sen,
          verified_checksum, verified_via_api, raw_payload
        ) VALUES (
          ${order.orderNumber}, 'bayarcash', ${txId}, ${merchantReference},
          ${params.paymentIntentId ?? order.paymentIntentId},
          ${params.paymentChannel ?? order.paymentChannel}, ${currency}, ${params.statusCode},
          ${params.statusDescription.slice(0, 200)}, ${params.amountSen},
          ${params.verifiedChecksum}, ${params.verifiedViaApi}, ${rawJson}::jsonb
        )
        ON CONFLICT (provider, transaction_id, status_code) DO UPDATE SET
          merchant_reference = CASE WHEN payment_transactions.merchant_reference = '' THEN EXCLUDED.merchant_reference ELSE payment_transactions.merchant_reference END,
          verified_checksum = payment_transactions.verified_checksum OR EXCLUDED.verified_checksum,
          verified_via_api = payment_transactions.verified_via_api OR EXCLUDED.verified_via_api
      `,
    ];

    // Atomic race-proof stock deduction, movement logging, popularity update, and coupon usage increment:
    // Every side effect is guarded inside the locked transaction by `stock_deducted = FALSE` on the live DB row
    // BEFORE `orders.stock_deducted` is flipped to TRUE at the end of the same transaction.
    if (isSuccess) {
      for (const item of order.items) {
        if (item.variantId) {
          queries.push(
            txn`
              INSERT INTO inventory_movements (
                product_id, variant_id, sku, delta, previous_stock, new_stock,
                reason, note, reference_id, actor
              )
              SELECT
                pv.product_id,
                pv.variant_id,
                pv.sku,
                -LEAST(pv.stock_quantity, ${item.quantity}),
                pv.stock_quantity,
                GREATEST(0, pv.stock_quantity - ${item.quantity}),
                'order_paid',
                CASE
                  WHEN pv.stock_quantity < ${item.quantity} THEN 'Verified Bayarcash settlement (oversell shortfall detected)'
                  ELSE 'Verified Bayarcash settlement'
                END,
                ${order.orderNumber},
                'bayarcash'
              FROM product_variants pv
              INNER JOIN orders o ON o.order_number = ${order.orderNumber}
              WHERE pv.variant_id = ${item.variantId}
                AND o.stock_deducted = FALSE
            `
          );
          queries.push(
            txn`
              INSERT INTO admin_activity_logs (actor, action, target_type, target_id, details)
              SELECT
                'bayarcash',
                'inventory.oversell_alert',
                'product',
                pv.product_id,
                jsonb_build_object(
                  'orderNumber', ${order.orderNumber}::text,
                  'variantId', pv.variant_id,
                  'sku', pv.sku,
                  'requestedQty', ${item.quantity}::int,
                  'availableStock', pv.stock_quantity
                )
              FROM product_variants pv
              INNER JOIN orders o ON o.order_number = ${order.orderNumber}
              WHERE pv.variant_id = ${item.variantId}
                AND o.stock_deducted = FALSE
                AND pv.stock_quantity < ${item.quantity}
            `
          );
          queries.push(
            txn`
              UPDATE product_variants
              SET stock_quantity = GREATEST(0, stock_quantity - ${item.quantity}),
                  updated_at = NOW()
              WHERE variant_id = ${item.variantId}
                AND EXISTS (
                  SELECT 1 FROM orders
                  WHERE order_number = ${order.orderNumber}
                    AND stock_deducted = FALSE
                )
            `
          );
        } else {
          queries.push(
            txn`
              INSERT INTO inventory_movements (
                product_id, variant_id, sku, delta, previous_stock, new_stock,
                reason, note, reference_id, actor
              )
              SELECT
                p.id,
                NULL,
                p.sku,
                -LEAST(p.stock_quantity, ${item.quantity}),
                p.stock_quantity,
                GREATEST(0, p.stock_quantity - ${item.quantity}),
                'order_paid',
                CASE
                  WHEN p.stock_quantity < ${item.quantity} THEN 'Verified Bayarcash settlement (oversell shortfall detected)'
                  ELSE 'Verified Bayarcash settlement'
                END,
                ${order.orderNumber},
                'bayarcash'
              FROM products p
              INNER JOIN orders o ON o.order_number = ${order.orderNumber}
              WHERE p.id = ${item.productId}
                AND o.stock_deducted = FALSE
            `
          );
          queries.push(
            txn`
              INSERT INTO admin_activity_logs (actor, action, target_type, target_id, details)
              SELECT
                'bayarcash',
                'inventory.oversell_alert',
                'product',
                p.id,
                jsonb_build_object(
                  'orderNumber', ${order.orderNumber}::text,
                  'sku', p.sku,
                  'requestedQty', ${item.quantity}::int,
                  'availableStock', p.stock_quantity
                )
              FROM products p
              INNER JOIN orders o ON o.order_number = ${order.orderNumber}
              WHERE p.id = ${item.productId}
                AND o.stock_deducted = FALSE
                AND p.stock_quantity < ${item.quantity}
            `
          );
          queries.push(
            txn`
              UPDATE products
              SET stock_quantity = GREATEST(0, stock_quantity - ${item.quantity}),
                  updated_at = NOW()
              WHERE id = ${item.productId}
                AND EXISTS (
                  SELECT 1 FROM orders
                  WHERE order_number = ${order.orderNumber}
                    AND stock_deducted = FALSE
                )
            `
          );
        }
        queries.push(
          txn`
            UPDATE products
            SET popularity_score = popularity_score + ${item.quantity}
            WHERE id = ${item.productId}
              AND EXISTS (
                SELECT 1 FROM orders
                WHERE order_number = ${order.orderNumber}
                  AND stock_deducted = FALSE
              )
          `
        );
      }

      if (order.couponCode) {
        queries.push(
          txn`
            UPDATE discount_codes
            SET used_count = used_count + 1, updated_at = NOW()
            WHERE code = ${order.couponCode}
              AND EXISTS (
                SELECT 1 FROM orders
                WHERE order_number = ${order.orderNumber}
                  AND stock_deducted = FALSE
              )
          `
        );
      }
    }

    // Atomically read prior payment_status and update in one statement inside the advisory lock
    // so concurrent callbacks/polls cannot both see transitionedToPaid = true.
    queries.push(
      txn`
        WITH prev AS (
          SELECT payment_status AS prev_payment_status
          FROM orders
          WHERE order_number = ${order.orderNumber}
        )
        UPDATE orders
        SET status = CASE WHEN orders.payment_status = 'paid' THEN orders.status ELSE ${nextOrderStatus} END,
            payment_status = CASE WHEN orders.payment_status = 'paid' THEN 'paid' ELSE ${nextPaymentStatus} END,
            payment_transaction_id = CASE
              WHEN orders.payment_status = 'paid' AND orders.payment_transaction_id IS NOT NULL AND NOT ${isSuccess}
                THEN orders.payment_transaction_id
              ELSE ${txId}
            END,
            paid_at = CASE WHEN ${isSuccess} AND orders.paid_at IS NULL THEN NOW() ELSE orders.paid_at END,
            stock_deducted = CASE WHEN ${isSuccess} THEN TRUE ELSE orders.stock_deducted END,
            updated_at = NOW()
        FROM prev
        WHERE orders.order_number = ${order.orderNumber}
        RETURNING prev.prev_payment_status, orders.payment_status AS new_payment_status
      `
    );

    return queries;
  });

  const lastResult = txResults[txResults.length - 1] as Array<{
    prev_payment_status?: string;
    new_payment_status?: string;
  }>;
  const atomicTransitionedToPaid =
    isSuccess &&
    lastResult?.[0]?.prev_payment_status !== "paid" &&
    lastResult?.[0]?.new_payment_status === "paid";

  if (atomicTransitionedToPaid) {
    await invalidateCatalogCache();
  }

  const updated = (await getOrderByNumber(order.orderNumber)) ?? order;
  return {
    ok: true,
    order: updated,
    transitionedToPaid: atomicTransitionedToPaid,
  };
}

const ALLOWED_ADMIN_FULFILLMENT_STATUSES = new Set<OrderLifecycleStatus>([
  "processing",
  "shipped",
  "completed",
  "cancelled",
  "refunded",
]);

const ORDER_STATUS_TRANSITION_MAP: Record<OrderLifecycleStatus, ReadonlySet<OrderLifecycleStatus>> = {
  pending_payment: new Set(["cancelled"]),
  failed: new Set(["cancelled"]),
  expired: new Set(["cancelled"]),
  paid: new Set(["processing", "shipped", "completed", "cancelled", "refunded"]),
  processing: new Set(["processing", "shipped", "completed", "cancelled", "refunded"]),
  shipped: new Set(["shipped", "completed", "refunded"]),
  completed: new Set(["completed", "refunded"]),
  cancelled: new Set(["cancelled"]),
  refunded: new Set(["refunded"]),
};

export function isValidOrderStatusTransition(
  currentStatus: OrderLifecycleStatus,
  nextStatus: OrderLifecycleStatus
): boolean {
  const allowed = ORDER_STATUS_TRANSITION_MAP[currentStatus];
  return Boolean(allowed && allowed.has(nextStatus));
}

export async function updateOrderFulfillmentStatus(
  orderNumber: string,
  nextStatus: OrderLifecycleStatus,
  shippingMeta?: {
    trackingNumber?: string;
    courierName?: string;
    estimatedDelivery?: string;
  }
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
      error:
        "Cannot fulfill or refund an order that has not been verified as PAID via Bayarcash.",
      status: 422,
    };
  }

  if (!isValidOrderStatusTransition(existing.status, nextStatus)) {
    return {
      ok: false,
      error: `Invalid order status transition from '${existing.status}' to '${nextStatus}'.`,
      status: 422,
    };
  }

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return { ok: false, error: "Database unavailable.", status: 503 };
  }
  const cleanStr = (v: string | undefined, fallback: string, max: number) =>
    v !== undefined
      ? v.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, max)
      : fallback;

  const trackingNumber = cleanStr(
    shippingMeta?.trackingNumber,
    existing.trackingNumber,
    80
  );
  const courierName = cleanStr(
    shippingMeta?.courierName,
    existing.courierName,
    80
  );
  const estimatedDelivery = cleanStr(
    shippingMeta?.estimatedDelivery,
    existing.estimatedDelivery,
    80
  );
  const markShippedAt = nextStatus === "shipped" && !existing.shippedAt;

  const sql = await ensureNeonSchema(neonUrl);
  await sql`
    UPDATE orders
    SET status = ${nextStatus},
        tracking_number = ${trackingNumber},
        courier_name = ${courierName},
        estimated_delivery = ${estimatedDelivery},
        shipped_at = CASE WHEN ${markShippedAt} THEN NOW() ELSE shipped_at END,
        updated_at = NOW()
    WHERE order_number = ${orderNumber}
  `;

  const updated = (await getOrderByNumber(orderNumber)) ?? existing;
  return { ok: true, order: updated };
}

export async function updateOrderTrackingDetails(
  orderNumber: string,
  details: {
    trackingNumber: string;
    courierName: string;
    estimatedDelivery: string;
  }
): Promise<
  | { ok: true; order: OrderRecord }
  | { ok: false; error: string; status: number }
> {
  const existing = await getOrderByNumber(orderNumber);
  if (!existing) {
    return { ok: false, error: "Order not found.", status: 404 };
  }
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return { ok: false, error: "Database unavailable.", status: 503 };
  const clean = (v: string, max: number) =>
    v.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, max);

  const sql = await ensureNeonSchema(neonUrl);
  await sql`
    UPDATE orders
    SET tracking_number = ${clean(details.trackingNumber, 80)},
        courier_name = ${clean(details.courierName, 80)},
        estimated_delivery = ${clean(details.estimatedDelivery, 80)},
        updated_at = NOW()
    WHERE order_number = ${orderNumber}
  `;
  const updated = (await getOrderByNumber(orderNumber)) ?? existing;
  return { ok: true, order: updated };
}

export async function listOrdersForCustomer(
  customerId: string,
  _customerEmail?: string
): Promise<Array<Omit<OrderRecord, "accessToken">>> {
  void _customerEmail;
  await syncExpiredPendingOrders();
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return [];
  const sql = await ensureNeonSchema(neonUrl);

  const orderRows = (await sql`
    SELECT * FROM orders
    WHERE customer_id = ${customerId}
    ORDER BY created_at DESC
    LIMIT 100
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

  return orderRows.map((r) => {
    const hydrated = hydrateOrderRow(
      r,
      itemsByOrder.get(String(r.order_number)) ?? []
    );
    const { accessToken: _t, ...safe } = hydrated;
    void _t;
    return safe;
  });
}

function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D/g, "");
}

/**
 * Verifies ownership of an order using Order Number + matching customer email OR phone number.
 * Never reveals other customers' orders from an order number alone.
 */
export async function findVerifiedOrderForTracking(
  rawOrderNumber: string,
  rawContactVerification: string
): Promise<{
  orderNumber: string;
  status: OrderLifecycleStatus;
  paymentStatus: OrderPaymentStatus;
  paymentChannel: number | null;
  currency: string;
  subtotalSen: number;
  discountSen: number;
  couponCode: string | null;
  shippingSen: number;
  totalSen: number;
  shippingMethodName: string;
  shippingCity: string;
  shippingState: string;
  trackingNumber: string;
  courierName: string;
  estimatedDelivery: string;
  shippedAt: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItemRecord[];
} | null> {
  const orderNumber = rawOrderNumber.trim().toUpperCase();
  const verification = rawContactVerification.trim();
  if (!/^[A-Z0-9-]{6,30}$/.test(orderNumber) || verification.length < 4) {
    return null;
  }

  const order = await getOrderByNumber(orderNumber);
  if (!order) return null;

  const normalizeMalaysiaNationalPhone = (raw: string): string => {
    const digits = normalizePhoneDigits(raw);
    if (digits.startsWith("60") && digits.length >= 10) return digits.slice(2);
    if (digits.startsWith("0") && digits.length >= 9) return digits.slice(1);
    return digits;
  };
  const safeEqual = (a: string, b: string): boolean => {
    if (!a || !b) return false;
    const ha = crypto.createHash("sha256").update(a, "utf8").digest();
    const hb = crypto.createHash("sha256").update(b, "utf8").digest();
    return crypto.timingSafeEqual(ha, hb);
  };

  const emailMatch =
    verification.includes("@") &&
    safeEqual(
      verification.toLowerCase(),
      order.customerEmail.trim().toLowerCase()
    );

  const inputNorm = normalizeMalaysiaNationalPhone(verification);
  const storedNorm = normalizeMalaysiaNationalPhone(order.customerPhone);
  const phoneMatch =
    inputNorm.length >= 8 &&
    storedNorm.length >= 8 &&
    safeEqual(inputNorm, storedNorm);

  if (!emailMatch && !phoneMatch) {
    return null;
  }

  return {
    orderNumber: order.orderNumber,
    status: order.status,
    paymentStatus: order.paymentStatus,
    paymentChannel: order.paymentChannel,
    currency: order.currency,
    subtotalSen: order.subtotalSen,
    discountSen: order.discountSen,
    couponCode: order.couponCode,
    shippingSen: order.shippingSen,
    totalSen: order.totalSen,
    shippingMethodName: order.shippingMethodName,
    shippingCity: order.shippingCity,
    shippingState: order.shippingState,
    trackingNumber: order.trackingNumber,
    courierName: order.courierName,
    estimatedDelivery: order.estimatedDelivery,
    shippedAt: order.shippedAt,
    paidAt: order.paidAt,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    items: order.items,
  };
}

function mapTransactionRowStatus(
  statusCode: number,
  orderPaymentStatus: string
): "successful" | "pending" | "failed" | "expired" {
  if (statusCode === 3) return "successful";
  if (orderPaymentStatus === "expired") return "expired";
  if (statusCode === 2 || statusCode === 4 || statusCode === 5) return "failed";
  return "pending";
}

export async function listPaymentTransactionsForAdmin(options?: {
  status?: string;
  query?: string;
  limit?: number;
}): Promise<PaymentTransactionAdminRecord[]> {
  await syncExpiredPendingOrders();
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return [];
  const sql = await ensureNeonSchema(neonUrl);
  const safeLimit = Math.max(1, Math.min(200, options?.limit ?? 100));

  const rows = (await sql`
    SELECT
      pt.id,
      pt.order_number,
      pt.provider,
      pt.transaction_id,
      pt.merchant_reference,
      pt.payment_intent_id,
      pt.payment_channel,
      pt.currency,
      pt.status_code,
      pt.status_description,
      pt.amount_sen,
      pt.verified_checksum,
      pt.verified_via_api,
      pt.created_at,
      o.customer_name,
      o.customer_email,
      o.status AS order_status,
      o.payment_status AS order_payment_status
    FROM payment_transactions pt
    INNER JOIN orders o ON o.order_number = pt.order_number
    ORDER BY pt.created_at DESC
    LIMIT ${safeLimit}
  `) as Record<string, unknown>[];

  const mapped: PaymentTransactionAdminRecord[] = rows.map((r) => {
    const statusCode = Number(r.status_code) || 0;
    const orderPaymentStatus = String(r.order_payment_status || "unpaid");
    return {
      id: Number(r.id),
      orderNumber: String(r.order_number),
      provider: String(r.provider || "bayarcash"),
      transactionId: String(r.transaction_id),
      merchantReference: String(r.merchant_reference || ""),
      paymentIntentId:
        typeof r.payment_intent_id === "string" ? r.payment_intent_id : null,
      paymentChannel:
        typeof r.payment_channel === "number" ? r.payment_channel : null,
      currency: String(r.currency || "MYR"),
      statusCode,
      statusDescription: String(r.status_description || ""),
      mappedStatus: mapTransactionRowStatus(statusCode, orderPaymentStatus),
      amountSen: Number(r.amount_sen) || 0,
      verifiedChecksum: Boolean(r.verified_checksum),
      verifiedViaApi: Boolean(r.verified_via_api),
      customerName: String(r.customer_name || ""),
      customerEmail: String(r.customer_email || ""),
      orderStatus: String(r.order_status || ""),
      orderPaymentStatus,
      createdAt: parseNeonTimestamp(r.created_at) ?? new Date().toISOString(),
    };
  });

  const statusFilter = (options?.status || "all").toLowerCase();
  const q = (options?.query || "").trim().toLowerCase();

  return mapped.filter((tx) => {
    if (statusFilter !== "all" && tx.mappedStatus !== statusFilter) {
      return false;
    }
    if (!q) return true;
    return (
      tx.orderNumber.toLowerCase().includes(q) ||
      tx.transactionId.toLowerCase().includes(q) ||
      tx.merchantReference.toLowerCase().includes(q) ||
      tx.customerName.toLowerCase().includes(q) ||
      tx.customerEmail.toLowerCase().includes(q)
    );
  });
}

export async function listAdminCustomers(
  search = ""
): Promise<AdminCustomerSummary[]> {
  const [orders, neonUrl] = [await listOrdersForAdmin(250), getNeonConnectionString()];
  const byEmail = new Map<string, AdminCustomerSummary>();

  for (const order of orders) {
    const key = order.customerEmail.trim().toLowerCase();
    if (!key) continue;
    const existing = byEmail.get(key);
    const isPaid = order.paymentStatus === "paid";
    if (!existing) {
      byEmail.set(key, {
        customerEmail: key,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        shippingState: order.shippingState,
        shippingCity: order.shippingCity,
        orderCount: 1,
        paidOrderCount: isPaid ? 1 : 0,
        totalSpentSen: isPaid ? order.totalSen : 0,
        lastOrderAt: order.createdAt,
        recentOrderNumbers: [order.orderNumber],
        hasAccount: Boolean(order.customerId),
        note: "",
      });
    } else {
      existing.orderCount += 1;
      if (isPaid) {
        existing.paidOrderCount += 1;
        existing.totalSpentSen += order.totalSen;
      }
      if (order.customerId) {
        existing.hasAccount = true;
      }
      if (order.createdAt > existing.lastOrderAt) {
        existing.lastOrderAt = order.createdAt;
        existing.customerName = order.customerName;
        existing.customerPhone = order.customerPhone;
      }
      if (existing.recentOrderNumbers.length < 5) {
        existing.recentOrderNumbers.push(order.orderNumber);
      }
    }
  }

  // Merge registered customers and admin notes from Neon
  if (neonUrl) {
    try {
      const sql = await ensureNeonSchema(neonUrl);
      const [regRows, noteRows] = (await Promise.all([
        sql`SELECT email, full_name, phone, COALESCE(status, 'active') AS status, created_at FROM customers ORDER BY created_at DESC LIMIT 500`,
        sql`SELECT customer_email, note FROM customer_notes`,
      ])) as [Record<string, unknown>[], Record<string, unknown>[]];

      for (const r of regRows) {
        const key = String(r.email || "").trim().toLowerCase();
        if (!key) continue;
        const rawStatus = String(r.status || "active").toLowerCase();
        const accountStatus: "active" | "vip" | "suspended" =
          rawStatus === "vip" || rawStatus === "suspended" ? rawStatus : "active";
        const existing = byEmail.get(key);
        if (existing) {
          existing.hasAccount = true;
          existing.accountStatus = accountStatus;
          if (!existing.customerPhone && typeof r.phone === "string") {
            existing.customerPhone = r.phone;
          }
        } else {
          byEmail.set(key, {
            customerEmail: key,
            customerName: String(r.full_name || ""),
            customerPhone: String(r.phone || ""),
            shippingState: "",
            shippingCity: "",
            orderCount: 0,
            paidOrderCount: 0,
            totalSpentSen: 0,
            lastOrderAt: parseNeonTimestamp(r.created_at) ?? new Date().toISOString(),
            recentOrderNumbers: [],
            hasAccount: true,
            accountStatus,
            note: "",
          });
        }
      }

      for (const n of noteRows) {
        const key = String(n.customer_email || "").trim().toLowerCase();
        const existing = byEmail.get(key);
        if (existing) {
          existing.note = String(n.note || "");
        }
      }
    } catch {
      // Non-fatal fallback to order-derived customers
    }
  }

  const q = search.trim().toLowerCase();
  return Array.from(byEmail.values())
    .filter((c) => {
      if (!q) return true;
      return (
        c.customerName.toLowerCase().includes(q) ||
        c.customerEmail.toLowerCase().includes(q) ||
        c.customerPhone.toLowerCase().includes(q) ||
        c.shippingState.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => b.lastOrderAt.localeCompare(a.lastOrderAt));
}

function resolveDateRangeBounds(
  range: string,
  fromParam?: string | null,
  toParam?: string | null
): { fromIso: string | null; toIso: string | null } {
  const nowMs = Date.now();
  const mytNow = new Date(nowMs + 8 * 60 * 60 * 1000);
  const mytTodayStr = mytNow.toISOString().slice(0, 10);
  const mytMonthPrefix = mytTodayStr.slice(0, 7);

  if (range === "today") {
    return {
      fromIso: new Date(`${mytTodayStr}T00:00:00.000+08:00`).toISOString(),
      toIso: new Date(nowMs).toISOString(),
    };
  }
  if (range === "7d") {
    const startDate = new Date(mytNow.getTime() - 6 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    return {
      fromIso: new Date(`${startDate}T00:00:00.000+08:00`).toISOString(),
      toIso: new Date(nowMs).toISOString(),
    };
  }
  if (range === "30d") {
    const startDate = new Date(mytNow.getTime() - 29 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    return {
      fromIso: new Date(`${startDate}T00:00:00.000+08:00`).toISOString(),
      toIso: new Date(nowMs).toISOString(),
    };
  }
  if (range === "month") {
    return {
      fromIso: new Date(`${mytMonthPrefix}-01T00:00:00.000+08:00`).toISOString(),
      toIso: new Date(nowMs).toISOString(),
    };
  }
  if (range === "custom") {
    const fromIso =
      fromParam && /^\d{4}-\d{2}-\d{2}$/.test(fromParam)
        ? new Date(`${fromParam}T00:00:00.000+08:00`).toISOString()
        : fromParam && !Number.isNaN(Date.parse(fromParam))
          ? new Date(fromParam).toISOString()
          : null;
    const toIso =
      toParam && /^\d{4}-\d{2}-\d{2}$/.test(toParam)
        ? new Date(`${toParam}T23:59:59.999+08:00`).toISOString()
        : toParam && !Number.isNaN(Date.parse(toParam))
          ? new Date(new Date(toParam).getTime() + 86399_000).toISOString()
          : null;
    return { fromIso, toIso };
  }
  return { fromIso: null, toIso: null };
}

export async function getAdminAnalyticsOverview(params?: {
  range?: string;
  from?: string | null;
  to?: string | null;
}): Promise<AdminAnalyticsOverview> {
  const range = params?.range || "30d";
  const { fromIso, toIso } = resolveDateRangeBounds(range, params?.from, params?.to);

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return {
      range,
      fromIso,
      toIso,
      kpis: {
        totalRevenueSen: 0,
        todayRevenueSen: 0,
        monthlyRevenueSen: 0,
        totalOrders: 0,
        pendingOrders: 0,
        pendingPayments: 0,
        processingOrders: 0,
        shippedOrders: 0,
        completedOrders: 0,
        cancelledOrders: 0,
        paidOrders: 0,
        failedPayments: 0,
        expiredPayments: 0,
        totalCustomers: 0,
        activeShipments: 0,
        averageOrderValueSen: 0,
        paymentSuccessRatePct: 0,
      },
      bestSellingProducts: [],
      dailyTrends: [],
      inventoryAlerts: [],
      recentActivities: [],
      recentOrders: [],
      recentTransactions: [],
    };
  }

  const sql = await ensureNeonSchema(neonUrl);
  const mytNow = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const mytTodayStartIso = new Date(`${mytNow.toISOString().slice(0, 10)}T00:00:00.000+08:00`).toISOString();
  const mytMonthStartIso = new Date(`${mytNow.toISOString().slice(0, 7)}-01T00:00:00.000+08:00`).toISOString();
  const effectiveFrom = fromIso ?? "1970-01-01T00:00:00.000Z";
  const effectiveTo = toIso ?? "2999-12-31T23:59:59.999Z";

  const [
    kpiRows,
    periodSalesRows,
    bestSellingRows,
    dailyRows,
    shipmentCountRows,
    inventoryAlertRows,
    recentOrdersAll,
    recentTxAll,
    recentActivities,
  ] = await Promise.all([
    sql`
      SELECT
        COUNT(*)::int AS total_orders,
        COALESCE(SUM(total_sen) FILTER (WHERE payment_status = 'paid'), 0)::bigint AS total_revenue_sen,
        COUNT(*) FILTER (WHERE payment_status = 'paid')::int AS paid_orders,
        COUNT(*) FILTER (WHERE payment_status IN ('unpaid', 'pending'))::int AS pending_payments,
        COUNT(*) FILTER (WHERE status = 'pending_payment')::int AS pending_orders,
        COUNT(*) FILTER (WHERE status = 'processing')::int AS processing_orders,
        COUNT(*) FILTER (WHERE status = 'shipped')::int AS shipped_orders,
        COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_orders,
        COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled_orders,
        COUNT(*) FILTER (WHERE payment_status IN ('failed', 'cancelled', 'abandoned'))::int AS failed_payments,
        COUNT(*) FILTER (WHERE payment_status = 'expired')::int AS expired_payments,
        COUNT(DISTINCT LOWER(customer_email))::int AS range_customers
      FROM orders
      WHERE created_at >= ${effectiveFrom}::timestamptz
        AND created_at <= ${effectiveTo}::timestamptz
    ` as Promise<Array<Record<string, unknown>>>,
    sql`
      SELECT
        COALESCE(SUM(total_sen) FILTER (WHERE payment_status = 'paid' AND created_at >= ${mytTodayStartIso}::timestamptz), 0)::bigint AS today_revenue_sen,
        COALESCE(SUM(total_sen) FILTER (WHERE payment_status = 'paid' AND created_at >= ${mytMonthStartIso}::timestamptz), 0)::bigint AS monthly_revenue_sen,
        (
          SELECT COUNT(DISTINCT email_key)::int FROM (
            SELECT LOWER(customer_email) AS email_key FROM orders
            UNION
            SELECT LOWER(email) AS email_key FROM customers
          ) combined_customers
        ) AS all_customers
      FROM orders
    ` as Promise<Array<Record<string, unknown>>>,
    sql`
      SELECT
        oi.product_id,
        MAX(oi.name_en) AS name_en,
        MAX(oi.sku) AS sku,
        COALESCE(SUM(oi.quantity), 0)::int AS units_sold,
        COALESCE(SUM(oi.line_total_sen), 0)::bigint AS revenue_sen
      FROM order_items oi
      INNER JOIN orders o ON o.order_number = oi.order_number
      WHERE o.payment_status = 'paid'
        AND o.created_at >= ${effectiveFrom}::timestamptz
        AND o.created_at <= ${effectiveTo}::timestamptz
      GROUP BY oi.product_id
      ORDER BY units_sold DESC, revenue_sen DESC
      LIMIT 8
    ` as Promise<Array<Record<string, unknown>>>,
    sql`
      SELECT
        TO_CHAR(created_at AT TIME ZONE 'Asia/Kuala_Lumpur', 'YYYY-MM-DD') AS day,
        COUNT(*)::int AS orders,
        COUNT(*) FILTER (WHERE payment_status = 'paid')::int AS paid_orders,
        COALESCE(SUM(total_sen) FILTER (WHERE payment_status = 'paid'), 0)::bigint AS revenue_sen
      FROM orders
      WHERE created_at >= ${effectiveFrom}::timestamptz
        AND created_at <= ${effectiveTo}::timestamptz
      GROUP BY 1
      ORDER BY 1 ASC
    ` as Promise<Array<Record<string, unknown>>>,
    sql`
      SELECT COUNT(*)::int AS active_shipments
      FROM easyparcel_shipments
      WHERE shipment_status IN ('pending', 'booking_in_progress', 'submitted', 'booked', 'collected', 'in_transit')
    ` as Promise<Array<Record<string, unknown>>>,
    sql`
      SELECT
        p.id AS product_id,
        p.sku,
        p.name_en,
        p.stock_quantity,
        p.low_stock_threshold,
        COALESCE(
          (SELECT SUM(pv.stock_quantity)::int FROM product_variants pv WHERE pv.product_id = p.id AND pv.active = TRUE),
          -1
        ) AS variant_stock_total
      FROM products p
      WHERE p.archived_at IS NULL AND p.status = 'active'
      ORDER BY p.stock_quantity ASC
    ` as Promise<Array<Record<string, unknown>>>,
    listOrdersForAdmin(25),
    listPaymentTransactionsForAdmin({ limit: 25 }),
    listAdminActivityLogs(8),
  ]);

  const kpi = kpiRows[0] ?? {};
  const period = periodSalesRows[0] ?? {};
  const totalRevenueSen = Number(kpi.total_revenue_sen) || 0;
  const totalOrders = Number(kpi.total_orders) || 0;
  const paidOrders = Number(kpi.paid_orders) || 0;
  const averageOrderValueSen =
    paidOrders > 0 ? Math.round(totalRevenueSen / paidOrders) : 0;
  const paymentSuccessRatePct =
    totalOrders > 0 ? Math.round((paidOrders * 1000) / totalOrders) / 10 : 0;

  const inventoryAlerts: AdminInventoryAlertItem[] = [];
  for (const r of inventoryAlertRows) {
    const variantTotal = Number(r.variant_stock_total);
    const effectiveStock = variantTotal >= 0 ? variantTotal : Number(r.stock_quantity) || 0;
    const threshold = Number(r.low_stock_threshold) || 5;
    if (effectiveStock <= threshold) {
      inventoryAlerts.push({
        productId: String(r.product_id || ""),
        sku: String(r.sku || ""),
        nameEn: String(r.name_en || ""),
        stockQuantity: effectiveStock,
        lowStockThreshold: threshold,
        state: effectiveStock <= 0 ? "out_of_stock" : "low_stock",
      });
    }
  }
  inventoryAlerts.sort((a, b) => a.stockQuantity - b.stockQuantity);

  const inRange = (iso: string) => {
    if (fromIso && iso < fromIso) return false;
    if (toIso && iso > toIso) return false;
    return true;
  };

  const recentOrders = recentOrdersAll
    .filter((o) => inRange(o.createdAt))
    .slice(0, 8)
    .map(({ accessToken: _t, ...rest }) => {
      void _t;
      return rest;
    });

  const recentTransactions = recentTxAll
    .filter((t) => inRange(t.createdAt))
    .slice(0, 8);

  return {
    range,
    fromIso,
    toIso,
    kpis: {
      totalRevenueSen,
      todayRevenueSen: Number(period.today_revenue_sen) || 0,
      monthlyRevenueSen: Number(period.monthly_revenue_sen) || 0,
      totalOrders,
      pendingOrders: Number(kpi.pending_orders) || 0,
      pendingPayments: Number(kpi.pending_payments) || 0,
      processingOrders: Number(kpi.processing_orders) || 0,
      shippedOrders: Number(kpi.shipped_orders) || 0,
      completedOrders: Number(kpi.completed_orders) || 0,
      cancelledOrders: Number(kpi.cancelled_orders) || 0,
      paidOrders,
      failedPayments: Number(kpi.failed_payments) || 0,
      expiredPayments: Number(kpi.expired_payments) || 0,
      totalCustomers: Number(period.all_customers) || Number(kpi.range_customers) || 0,
      activeShipments: Number(shipmentCountRows[0]?.active_shipments) || 0,
      averageOrderValueSen,
      paymentSuccessRatePct,
    },
    bestSellingProducts: bestSellingRows.map((r) => ({
      productId: String(r.product_id || ""),
      nameEn: String(r.name_en || ""),
      sku: String(r.sku || ""),
      unitsSold: Number(r.units_sold) || 0,
      revenueSen: Number(r.revenue_sen) || 0,
    })),
    dailyTrends: dailyRows.map((r) => ({
      day: String(r.day || ""),
      orders: Number(r.orders) || 0,
      paidOrders: Number(r.paid_orders) || 0,
      revenueSen: Number(r.revenue_sen) || 0,
    })),
    inventoryAlerts: inventoryAlerts.slice(0, 10),
    recentActivities,
    recentOrders,
    recentTransactions,
  };
}

export async function recordAdminActivity(params: {
  actor: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: Record<string, unknown>;
}): Promise<void> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return;
  try {
    const sql = await ensureNeonSchema(neonUrl);
    const detailsJson = JSON.stringify(params.details ?? {});
    await sql`
      INSERT INTO admin_activity_logs (actor, action, target_type, target_id, details)
      VALUES (
        ${params.actor.slice(0, 80)},
        ${params.action.slice(0, 100)},
        ${params.targetType.slice(0, 60)},
        ${params.targetId ? params.targetId.slice(0, 100) : null},
        ${detailsJson}::jsonb
      )
    `;
  } catch {
    // Non-fatal audit logging failure
  }
}

export async function listAdminActivityLogs(
  limit = 60
): Promise<AdminActivityLogRecord[]> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return [];
  const sql = await ensureNeonSchema(neonUrl);
  const safeLimit = Math.max(1, Math.min(200, limit));
  const rows = (await sql`
    SELECT id, actor, action, target_type, target_id, details, created_at
    FROM admin_activity_logs
    ORDER BY created_at DESC
    LIMIT ${safeLimit}
  `) as Record<string, unknown>[];

  return rows.map((r) => {
    let details: Record<string, unknown> = {};
    if (typeof r.details === "string") {
      try {
        details = JSON.parse(r.details) as Record<string, unknown>;
      } catch {
        details = {};
      }
    } else if (
      typeof r.details === "object" &&
      r.details !== null &&
      !Array.isArray(r.details)
    ) {
      details = r.details as Record<string, unknown>;
    }
    return {
      id: Number(r.id),
      actor: String(r.actor || "admin"),
      action: String(r.action || ""),
      targetType: String(r.target_type || ""),
      targetId: typeof r.target_id === "string" ? r.target_id : null,
      details,
      createdAt: parseNeonTimestamp(r.created_at) ?? new Date().toISOString(),
    };
  });
}
