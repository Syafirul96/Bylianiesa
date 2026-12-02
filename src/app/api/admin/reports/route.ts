import {
  noStoreJson,
  requireAdminApiAuth,
} from "@/lib/adminAuth";
import { buildCsvDocument } from "@/lib/csvExport";
import {
  ensureNeonSchema,
  getNeonConnectionString,
  parseNeonTimestamp,
} from "@/lib/neonDb";
import { consumeRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

type ReportType = "sales" | "orders" | "inventory" | "payments" | "shipping";

const VALID_TYPES = new Set<ReportType>([
  "sales",
  "orders",
  "inventory",
  "payments",
  "shipping",
]);

function resolveMalaysiaDateBounds(fromParam: string | null, toParam: string | null): {
  fromIso: string;
  toIso: string;
  fromDate: string;
  toDate: string;
} {
  const mytNow = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const defaultTo = mytNow.toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date(mytNow.getTime() - 29 * 86_400_000);
  const defaultFrom = thirtyDaysAgo.toISOString().slice(0, 10);

  const fromDate =
    fromParam && /^\d{4}-\d{2}-\d{2}$/.test(fromParam) ? fromParam : defaultFrom;
  const toDate =
    toParam && /^\d{4}-\d{2}-\d{2}$/.test(toParam) ? toParam : defaultTo;

  const fromIso = `${fromDate}T00:00:00.000+08:00`;
  const toIso = `${toDate}T23:59:59.999+08:00`;
  return { fromIso, toIso, fromDate, toDate };
}

export async function GET(req: Request) {
  const auth = await requireAdminApiAuth("analytics:read");
  if (!auth.ok) return auth.response;

  const rate = await consumeRateLimit({
    namespace: "admin_reports",
    key: auth.username,
    limit: 30,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many report requests. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const url = new URL(req.url);
  const rawType = (url.searchParams.get("type") || "sales").trim().toLowerCase() as ReportType;
  const reportType: ReportType = VALID_TYPES.has(rawType) ? rawType : "sales";
  const format = (url.searchParams.get("format") || "json").trim().toLowerCase();
  const bounds = resolveMalaysiaDateBounds(
    url.searchParams.get("from"),
    url.searchParams.get("to")
  );

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return noStoreJson({ ok: false, error: "Database unavailable." }, 503);
  }

  try {
    const sql = await ensureNeonSchema(neonUrl);

    if (reportType === "sales") {
      const daily = (await sql`
        SELECT
          TO_CHAR(created_at AT TIME ZONE 'Asia/Kuala_Lumpur', 'YYYY-MM-DD') AS day,
          COUNT(*)::int AS total_orders,
          COUNT(*) FILTER (WHERE payment_status = 'paid')::int AS paid_orders,
          COALESCE(SUM(subtotal_sen) FILTER (WHERE payment_status = 'paid'), 0)::bigint AS gross_subtotal_sen,
          COALESCE(SUM(discount_sen) FILTER (WHERE payment_status = 'paid'), 0)::bigint AS discount_sen,
          COALESCE(SUM(shipping_sen) FILTER (WHERE payment_status = 'paid'), 0)::bigint AS shipping_sen,
          COALESCE(SUM(total_sen) FILTER (WHERE payment_status = 'paid'), 0)::bigint AS net_revenue_sen
        FROM orders
        WHERE created_at >= ${bounds.fromIso}::timestamptz
          AND created_at <= ${bounds.toIso}::timestamptz
        GROUP BY 1
        ORDER BY 1 DESC
      `) as Array<Record<string, unknown>>;

      const rows = daily.map((r) => ({
        day: String(r.day || ""),
        totalOrders: Number(r.total_orders) || 0,
        paidOrders: Number(r.paid_orders) || 0,
        grossSubtotalSen: Number(r.gross_subtotal_sen) || 0,
        discountSen: Number(r.discount_sen) || 0,
        shippingSen: Number(r.shipping_sen) || 0,
        netRevenueSen: Number(r.net_revenue_sen) || 0,
      }));

      const summary = rows.reduce(
        (acc, r) => ({
          totalOrders: acc.totalOrders + r.totalOrders,
          paidOrders: acc.paidOrders + r.paidOrders,
          grossSubtotalSen: acc.grossSubtotalSen + r.grossSubtotalSen,
          discountSen: acc.discountSen + r.discountSen,
          shippingSen: acc.shippingSen + r.shippingSen,
          netRevenueSen: acc.netRevenueSen + r.netRevenueSen,
        }),
        {
          totalOrders: 0,
          paidOrders: 0,
          grossSubtotalSen: 0,
          discountSen: 0,
          shippingSen: 0,
          netRevenueSen: 0,
        }
      );

      if (format === "csv") {
        const csv = buildCsvDocument(
          [
            "Date (MYT)",
            "Total Orders",
            "Paid Orders",
            "Gross Subtotal (MYR)",
            "Discount (MYR)",
            "Shipping (MYR)",
            "Net Revenue (MYR)",
          ],
          rows.map((r) => [
            r.day,
            r.totalOrders,
            r.paidOrders,
            (r.grossSubtotalSen / 100).toFixed(2),
            (r.discountSen / 100).toFixed(2),
            (r.shippingSen / 100).toFixed(2),
            (r.netRevenueSen / 100).toFixed(2),
          ])
        );
        return new Response(csv, {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="bylianiesa-sales-${bounds.fromDate}-to-${bounds.toDate}.csv"`,
            "Cache-Control": "no-store, private",
          },
        });
      }

      return noStoreJson({ ok: true, reportType, bounds, summary, rows }, 200);
    }

    if (reportType === "orders") {
      const orders = (await sql`
        SELECT
          order_number,
          status,
          payment_status,
          payment_channel,
          subtotal_sen,
          discount_sen,
          coupon_code,
          shipping_sen,
          total_sen,
          shipping_state,
          courier_name,
          tracking_number,
          created_at
        FROM orders
        WHERE created_at >= ${bounds.fromIso}::timestamptz
          AND created_at <= ${bounds.toIso}::timestamptz
        ORDER BY created_at DESC
        LIMIT 1000
      `) as Array<Record<string, unknown>>;

      const rows = orders.map((r) => ({
        orderNumber: String(r.order_number || ""),
        status: String(r.status || ""),
        paymentStatus: String(r.payment_status || ""),
        paymentChannel: r.payment_channel === null ? null : Number(r.payment_channel),
        subtotalSen: Number(r.subtotal_sen) || 0,
        discountSen: Number(r.discount_sen) || 0,
        couponCode: r.coupon_code ? String(r.coupon_code) : null,
        shippingSen: Number(r.shipping_sen) || 0,
        totalSen: Number(r.total_sen) || 0,
        shippingState: String(r.shipping_state || ""),
        courierName: String(r.courier_name || ""),
        trackingNumber: String(r.tracking_number || ""),
        createdAt: parseNeonTimestamp(r.created_at),
      }));

      if (format === "csv") {
        const csv = buildCsvDocument(
          [
            "Order Number",
            "Status",
            "Payment Status",
            "Coupon",
            "Subtotal (MYR)",
            "Discount (MYR)",
            "Shipping (MYR)",
            "Total (MYR)",
            "State",
            "Courier",
            "Tracking Number",
            "Created At",
          ],
          rows.map((r) => [
            r.orderNumber,
            r.status,
            r.paymentStatus,
            r.couponCode || "",
            (r.subtotalSen / 100).toFixed(2),
            (r.discountSen / 100).toFixed(2),
            (r.shippingSen / 100).toFixed(2),
            (r.totalSen / 100).toFixed(2),
            r.shippingState,
            r.courierName,
            r.trackingNumber,
            r.createdAt || "",
          ])
        );
        return new Response(csv, {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="bylianiesa-orders-${bounds.fromDate}-to-${bounds.toDate}.csv"`,
            "Cache-Control": "no-store, private",
          },
        });
      }

      return noStoreJson({ ok: true, reportType, bounds, count: rows.length, rows }, 200);
    }

    if (reportType === "inventory") {
      const stockRows = (await sql`
        SELECT
          p.id AS product_id,
          p.sku,
          p.name_en,
          p.status,
          p.stock_quantity,
          p.low_stock_threshold,
          p.price_sen,
          COALESCE(
            (SELECT SUM(pv.stock_quantity)::int FROM product_variants pv WHERE pv.product_id = p.id AND pv.active = TRUE),
            -1
          ) AS variant_stock_total
        FROM products p
        WHERE p.archived_at IS NULL
        ORDER BY p.stock_quantity ASC, p.name_en ASC
      `) as Array<Record<string, unknown>>;

      const rows = stockRows.map((r) => {
        const variantTotal = Number(r.variant_stock_total);
        const effectiveStock = variantTotal >= 0 ? variantTotal : Number(r.stock_quantity) || 0;
        const threshold = Number(r.low_stock_threshold) || 5;
        return {
          productId: String(r.product_id || ""),
          sku: String(r.sku || ""),
          nameEn: String(r.name_en || ""),
          status: String(r.status || ""),
          effectiveStock,
          lowStockThreshold: threshold,
          stockState:
            effectiveStock <= 0
              ? "out_of_stock"
              : effectiveStock <= threshold
                ? "low_stock"
                : "healthy",
          priceSen: r.price_sen === null ? null : Number(r.price_sen),
        };
      });

      if (format === "csv") {
        const csv = buildCsvDocument(
          ["Product ID", "SKU", "Product Name", "Status", "Effective Stock", "Low Stock Threshold", "Stock State", "Price (MYR)"],
          rows.map((r) => [
            r.productId,
            r.sku,
            r.nameEn,
            r.status,
            r.effectiveStock,
            r.lowStockThreshold,
            r.stockState,
            r.priceSen !== null ? (r.priceSen / 100).toFixed(2) : "",
          ])
        );
        return new Response(csv, {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="bylianiesa-inventory-${bounds.toDate}.csv"`,
            "Cache-Control": "no-store, private",
          },
        });
      }

      return noStoreJson({ ok: true, reportType, bounds, count: rows.length, rows }, 200);
    }

    if (reportType === "payments") {
      const txRows = (await sql`
        SELECT
          transaction_id,
          order_number,
          payment_channel,
          status_code,
          status_description,
          amount_sen,
          verified_checksum,
          verified_via_api,
          created_at
        FROM payment_transactions
        WHERE created_at >= ${bounds.fromIso}::timestamptz
          AND created_at <= ${bounds.toIso}::timestamptz
        ORDER BY created_at DESC
        LIMIT 1000
      `) as Array<Record<string, unknown>>;

      const rows = txRows.map((r) => ({
        transactionId: String(r.transaction_id || ""),
        orderNumber: String(r.order_number || ""),
        paymentChannel: r.payment_channel === null ? null : Number(r.payment_channel),
        statusCode: Number(r.status_code) || 0,
        statusDescription: String(r.status_description || ""),
        amountSen: Number(r.amount_sen) || 0,
        verifiedChecksum: Boolean(r.verified_checksum),
        verifiedViaApi: Boolean(r.verified_via_api),
        createdAt: parseNeonTimestamp(r.created_at),
      }));

      if (format === "csv") {
        const csv = buildCsvDocument(
          [
            "Transaction ID",
            "Order Number",
            "Channel",
            "Status Code",
            "Description",
            "Amount (MYR)",
            "HMAC Verified",
            "API Verified",
            "Timestamp",
          ],
          rows.map((r) => [
            r.transactionId,
            r.orderNumber,
            r.paymentChannel ?? "",
            r.statusCode,
            r.statusDescription,
            (r.amountSen / 100).toFixed(2),
            r.verifiedChecksum ? "Yes" : "No",
            r.verifiedViaApi ? "Yes" : "No",
            r.createdAt || "",
          ])
        );
        return new Response(csv, {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="bylianiesa-payments-${bounds.fromDate}-to-${bounds.toDate}.csv"`,
            "Cache-Control": "no-store, private",
          },
        });
      }

      return noStoreJson({ ok: true, reportType, bounds, count: rows.length, rows }, 200);
    }

    // Shipping report
    const shipRows = (await sql`
      SELECT
        order_number,
        easyparcel_env,
        fulfilment_mode,
        courier_name,
        service_name,
        awb_number,
        shipment_price_sen,
        shipment_status,
        booked_at,
        last_synced_at
      FROM easyparcel_shipments
      WHERE created_at >= ${bounds.fromIso}::timestamptz
        AND created_at <= ${bounds.toIso}::timestamptz
      ORDER BY created_at DESC
      LIMIT 1000
    `) as Array<Record<string, unknown>>;

    const rows = shipRows.map((r) => ({
      orderNumber: String(r.order_number || ""),
      env: String(r.easyparcel_env || ""),
      fulfilmentMode: String(r.fulfilment_mode || ""),
      courierName: String(r.courier_name || ""),
      serviceName: String(r.service_name || ""),
      awbNumber: String(r.awb_number || ""),
      shipmentPriceSen: Number(r.shipment_price_sen) || 0,
      shipmentStatus: String(r.shipment_status || ""),
      bookedAt: parseNeonTimestamp(r.booked_at),
      lastSyncedAt: parseNeonTimestamp(r.last_synced_at),
    }));

    if (format === "csv") {
      const csv = buildCsvDocument(
        [
          "Order Number",
          "Environment",
          "Fulfilment Mode",
          "Courier",
          "Service",
          "AWB Number",
          "Shipping Cost (MYR)",
          "Shipment Status",
          "Booked At",
          "Last Synced",
        ],
        rows.map((r) => [
          r.orderNumber,
          r.env,
          r.fulfilmentMode,
          r.courierName,
          r.serviceName,
          r.awbNumber,
          (r.shipmentPriceSen / 100).toFixed(2),
          r.shipmentStatus,
          r.bookedAt || "",
          r.lastSyncedAt || "",
        ])
      );
      return new Response(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="bylianiesa-shipping-${bounds.fromDate}-to-${bounds.toDate}.csv"`,
          "Cache-Control": "no-store, private",
        },
      });
    }

    return noStoreJson({ ok: true, reportType, bounds, count: rows.length, rows }, 200);
  } catch {
    return noStoreJson(
      { ok: false, error: "Unable to generate report right now." },
      503
    );
  }
}
