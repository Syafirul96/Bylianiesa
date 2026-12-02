import {
  getResendServerConfig,
  sanitizeEmailError,
  sendTransactionalEmail,
} from "./emailService";
import {
  renderAdminLowStockEmail,
  renderAdminNewOrderEmail,
  renderAdminPaymentPaidEmail,
  renderOrderConfirmationEmail,
  renderPaymentFailedEmail,
  renderPaymentSuccessEmail,
  renderShippingNotificationEmail,
  type EmailOrderItemSummary,
} from "./emailTemplates";
import { ensureNeonSchema, getNeonConnectionString } from "./neonDb";
import type { OrderRecord } from "./orderStorage";
import { getCanonicalSiteUrl } from "./siteUrl";

function toEmailItems(order: OrderRecord): EmailOrderItemSummary[] {
  return order.items.map((item) => ({
    nameMs: item.nameMs,
    nameEn: item.nameEn,
    variantNameMs: item.variantNameMs,
    variantNameEn: item.variantNameEn,
    quantity: item.quantity,
    lineTotalSen: item.lineTotalSen,
  }));
}

export async function notifyOrderCreated(order: OrderRecord): Promise<void> {
  const siteUrl = getCanonicalSiteUrl();
  const config = getResendServerConfig();
  const items = toEmailItems(order);

  const customerTpl = renderOrderConfirmationEmail({
    siteUrl,
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    items,
    subtotalSen: order.subtotalSen,
    discountSen: order.discountSen,
    shippingSen: order.shippingSen,
    totalSen: order.totalSen,
    shippingMethodName: order.shippingMethodName,
  });

  const tasks: Promise<unknown>[] = [
    sendTransactionalEmail({
      idempotencyKey: `order_confirmation:${order.orderNumber}`,
      eventType: "order_confirmation",
      recipientRole: "customer",
      to: order.customerEmail,
      subject: customerTpl.subject,
      html: customerTpl.html,
      text: customerTpl.text,
      referenceId: order.orderNumber,
    }),
  ];

  if (config.adminRecipients.length > 0) {
    const adminTpl = renderAdminNewOrderEmail({
      siteUrl,
      orderNumber: order.orderNumber,
      itemCount: order.items.reduce((acc, i) => acc + i.quantity, 0),
      totalSen: order.totalSen,
      shippingState: order.shippingState,
    });
    tasks.push(
      sendTransactionalEmail({
        idempotencyKey: `admin_new_order:${order.orderNumber}`,
        eventType: "admin_new_order",
        recipientRole: "admin",
        to: config.adminRecipients,
        subject: adminTpl.subject,
        html: adminTpl.html,
        text: adminTpl.text,
        referenceId: order.orderNumber,
      })
    );
  }

  await Promise.allSettled(tasks);
}

async function checkAndNotifyLowStock(order: OrderRecord): Promise<void> {
  const config = getResendServerConfig();
  if (config.adminRecipients.length === 0) return;

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return;

  try {
    const sql = await ensureNeonSchema(neonUrl);
    const alerts: Array<{
      sku: string;
      nameMs: string;
      nameEn?: string;
      variantNameMs?: string | null;
      variantNameEn?: string | null;
      stockQuantity: number;
      threshold: number;
    }> = [];
    const seenKeys = new Set<string>();

    for (const item of order.items) {
      const dedupeKey = `${item.productId}::${item.variantId || "_"}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      if (item.variantId) {
        const rows = (await sql`
          SELECT pv.sku, pv.stock_quantity, pv.variant_name_ms, pv.variant_name_en, p.name_ms, p.name_en, p.low_stock_threshold
          FROM product_variants pv
          INNER JOIN products p ON p.id = pv.product_id
          WHERE pv.variant_id = ${item.variantId}
          LIMIT 1
        `) as Array<{
          sku?: string;
          stock_quantity?: number;
          variant_name_ms?: string;
          variant_name_en?: string;
          name_ms?: string;
          name_en?: string;
          low_stock_threshold?: number;
        }>;
        if (rows.length > 0) {
          const stock = Number(rows[0].stock_quantity) || 0;
          const threshold = Number(rows[0].low_stock_threshold) || 5;
          if (stock <= threshold) {
            alerts.push({
              sku: String(rows[0].sku || item.sku),
              nameMs: String(rows[0].name_ms || item.nameMs),
              nameEn: String(rows[0].name_en || item.nameEn || rows[0].name_ms || item.nameMs),
              variantNameMs: rows[0].variant_name_ms || item.variantNameMs,
              variantNameEn: rows[0].variant_name_en || item.variantNameEn || rows[0].variant_name_ms || item.variantNameMs,
              stockQuantity: stock,
              threshold,
            });
          }
        }
      } else {
        const rows = (await sql`
          SELECT sku, name_ms, name_en, stock_quantity, low_stock_threshold
          FROM products
          WHERE id = ${item.productId}
          LIMIT 1
        `) as Array<{
          sku?: string;
          name_ms?: string;
          name_en?: string;
          stock_quantity?: number;
          low_stock_threshold?: number;
        }>;
        if (rows.length > 0) {
          const stock = Number(rows[0].stock_quantity) || 0;
          const threshold = Number(rows[0].low_stock_threshold) || 5;
          if (stock <= threshold) {
            alerts.push({
              sku: String(rows[0].sku || item.sku),
              nameMs: String(rows[0].name_ms || item.nameMs),
              nameEn: String(rows[0].name_en || item.nameEn || rows[0].name_ms || item.nameMs),
              stockQuantity: stock,
              threshold,
            });
          }
        }
      }
    }

    if (alerts.length === 0) return;

    const siteUrl = getCanonicalSiteUrl();
    const tpl = renderAdminLowStockEmail({ siteUrl, alerts });
    const dayKey = new Date().toISOString().slice(0, 10);
    await sendTransactionalEmail({
      idempotencyKey: `admin_low_stock:${order.orderNumber}:${dayKey}`,
      eventType: "admin_low_stock",
      recipientRole: "admin",
      to: config.adminRecipients,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text,
      referenceId: order.orderNumber,
    });
  } catch (err) {
    console.error("[email] Low-stock check failed:", sanitizeEmailError(err));
  }
}

/**
 * Triggers server-verified payment outcome emails safely and idempotently.
 * Guaranteed to never send duplicate payment-success emails across repeated callbacks.
 */
export async function notifyBayarcashOutcome(params: {
  order: OrderRecord;
  transitionedToPaid: boolean;
  transactionId: string;
}): Promise<void> {
  const { order, transitionedToPaid, transactionId } = params;
  const siteUrl = getCanonicalSiteUrl();
  const config = getResendServerConfig();

  // Only send payment-success notifications when order is genuinely verified PAID server-side
  if (transitionedToPaid && order.paymentStatus === "paid") {
    const items = toEmailItems(order);
    const custTpl = renderPaymentSuccessEmail({
      siteUrl,
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      transactionId: transactionId || order.paymentTransactionId || order.orderNumber,
      items,
      totalSen: order.totalSen,
    });

    const tasks: Promise<unknown>[] = [
      sendTransactionalEmail({
        idempotencyKey: `payment_success:${order.orderNumber}`,
        eventType: "payment_success",
        recipientRole: "customer",
        to: order.customerEmail,
        subject: custTpl.subject,
        html: custTpl.html,
        text: custTpl.text,
        referenceId: order.orderNumber,
      }),
      checkAndNotifyLowStock(order),
    ];

    if (config.adminRecipients.length > 0) {
      const adminTpl = renderAdminPaymentPaidEmail({
        siteUrl,
        orderNumber: order.orderNumber,
        transactionId: transactionId || order.paymentTransactionId || order.orderNumber,
        totalSen: order.totalSen,
        itemCount: order.items.reduce((acc, i) => acc + i.quantity, 0),
      });
      tasks.push(
        sendTransactionalEmail({
          idempotencyKey: `admin_payment_paid:${order.orderNumber}`,
          eventType: "admin_payment_paid",
          recipientRole: "admin",
          to: config.adminRecipients,
          subject: adminTpl.subject,
          html: adminTpl.html,
          text: adminTpl.text,
          referenceId: order.orderNumber,
        })
      );
    }

    await Promise.allSettled(tasks);
    return;
  }

  // Payment failure / cancellation notice (only when order is not already paid)
  if (
    order.paymentStatus === "failed" ||
    order.paymentStatus === "cancelled" ||
    order.paymentStatus === "abandoned"
  ) {
    const statusLabel =
      order.paymentStatus === "cancelled"
        ? "Cancelled"
        : order.paymentStatus === "abandoned"
          ? "Abandoned"
          : "Unsuccessful";
    const failTpl = renderPaymentFailedEmail({
      siteUrl,
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      statusLabel,
      totalSen: order.totalSen,
    });
    await sendTransactionalEmail({
      idempotencyKey: `payment_failed:${order.orderNumber}:${transactionId || order.paymentStatus}`,
      eventType: "payment_failed",
      recipientRole: "customer",
      to: order.customerEmail,
      subject: failTpl.subject,
      html: failTpl.html,
      text: failTpl.text,
      referenceId: order.orderNumber,
    }).catch(() => {});
  }
}

export async function notifyOrderShipped(order: OrderRecord): Promise<void> {
  if (order.status !== "shipped" && order.status !== "completed") return;
  const siteUrl = getCanonicalSiteUrl();
  const tpl = renderShippingNotificationEmail({
    siteUrl,
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    courierName: order.courierName,
    trackingNumber: order.trackingNumber,
    estimatedDelivery: order.estimatedDelivery,
  });
  const suffix = order.trackingNumber.trim() || "shipped";
  await sendTransactionalEmail({
    idempotencyKey: `shipping_tracking:${order.orderNumber}:${suffix}`,
    eventType: "shipping_tracking",
    recipientRole: "customer",
    to: order.customerEmail,
    subject: tpl.subject,
    html: tpl.html,
    text: tpl.text,
    referenceId: order.orderNumber,
  }).catch(() => {});
}
