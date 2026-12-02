import { formatSenToMyr } from "./productEngine.ts";

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export interface EmailOrderItemSummary {
  nameMs: string;
  nameEn: string;
  variantNameMs?: string | null;
  variantNameEn?: string | null;
  quantity: number;
  lineTotalSen: number;
}

export function escapeHtml(raw: string): string {
  return (raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderEmailShell(params: {
  preheader: string;
  kicker: string;
  title: string;
  subtitle?: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
  siteUrl: string;
}): string {
  const safePreheader = escapeHtml(params.preheader);
  const safeKicker = escapeHtml(params.kicker);
  const safeTitle = escapeHtml(params.title);
  const safeSubtitle = params.subtitle ? escapeHtml(params.subtitle) : "";
  const safeSiteUrl = escapeHtml(params.siteUrl);

  const ctaBlock =
    params.ctaLabel && params.ctaUrl
      ? `
      <tr>
        <td style="padding:24px 0 8px 0;">
          <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;background-color:#0071e3;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;line-height:20px;padding:12px 24px;border-radius:9999px;">
            ${escapeHtml(params.ctaLabel)}
          </a>
        </td>
      </tr>`
      : "";

  const subtitleHtml = safeSubtitle
    ? `<p style="margin:6px 0 0 0;font-size:13px;line-height:1.4;color:#707070;">${safeSubtitle}</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:0;background-color:#f5f5f7;color:#1d1d1f;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${safePreheader}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f5f5f7;padding:28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border:1px solid #d6d6d6;border-radius:20px;overflow:hidden;">
          <tr>
            <td style="padding:28px 28px 20px 28px;border-bottom:1px solid #d6d6d6;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="font-size:18px;font-weight:600;letter-spacing:-0.01em;color:#1d1d1f;">
                    Bylianiesa
                  </td>
                  <td align="right" style="font-size:12px;font-weight:600;color:#707070;">
                    ${safeKicker}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td>
                    <h1 style="margin:0;font-size:22px;line-height:1.25;font-weight:600;color:#1d1d1f;">${safeTitle}</h1>
                    ${subtitleHtml}
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:20px;font-size:15px;line-height:1.55;color:#1d1d1f;">
                    ${params.bodyHtml}
                  </td>
                </tr>
                ${ctaBlock}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 28px;background-color:#f5f5f7;border-top:1px solid #d6d6d6;font-size:12px;line-height:1.5;color:#707070;">
              <p style="margin:0;">Bylianiesa Studio Malaysia · <a href="${safeSiteUrl}" style="color:#0066cc;text-decoration:none;">${safeSiteUrl}</a></p>
              <p style="margin:6px 0 0 0;">Automated transactional email. Visit our Track Order page for the latest order status.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function renderOrderItemsTable(items: EmailOrderItemSummary[]): string {
  const rows = items
    .map((item) => {
      const title = escapeHtml(item.nameEn || item.nameMs);
      const variantLabel = item.variantNameEn || item.variantNameMs;
      const variant = variantLabel ? ` (${escapeHtml(variantLabel)})` : "";
      const price = escapeHtml(formatSenToMyr(item.lineTotalSen));
      return `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #d6d6d6;font-size:14px;color:#1d1d1f;">
          ${title}${variant} <span style="color:#707070;">x ${item.quantity}</span>
        </td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid #d6d6d6;font-size:14px;font-weight:600;color:#1d1d1f;white-space:nowrap;">
          ${price}
        </td>
      </tr>`;
    })
    .join("");

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:16px 0;border-top:1px solid #d6d6d6;">${rows}</table>`;
}

function formatPlainOrderItems(items: EmailOrderItemSummary[]): string {
  return items
    .map((i) => {
      const variant = i.variantNameEn || i.variantNameMs;
      return `- ${i.nameEn || i.nameMs}${variant ? ` (${variant})` : ""} x${i.quantity}: ${formatSenToMyr(i.lineTotalSen)}`;
    })
    .join("\n");
}

export function renderOrderConfirmationEmail(params: {
  siteUrl: string;
  orderNumber: string;
  customerName: string;
  items: EmailOrderItemSummary[];
  subtotalSen: number;
  discountSen: number;
  shippingSen: number;
  totalSen: number;
  shippingMethodName: string;
}): RenderedEmail {
  const trackUrl = `${params.siteUrl}/track-order?order=${encodeURIComponent(params.orderNumber)}`;
  const discountLine =
    params.discountSen > 0
      ? `<tr><td style="padding:4px 0;font-size:14px;color:#707070;">Discount</td><td align="right" style="padding:4px 0;font-size:14px;color:#1d1d1f;">-${escapeHtml(formatSenToMyr(params.discountSen))}</td></tr>`
      : "";

  const bodyHtml = `
    <p style="margin:0 0 12px 0;">Hi ${escapeHtml(params.customerName)},</p>
    <p style="margin:0 0 16px 0;">Your order <strong>${escapeHtml(params.orderNumber)}</strong> has been recorded and is awaiting payment verification via Bayarcash.</p>
    ${renderOrderItemsTable(params.items)}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
      <tr><td style="padding:4px 0;font-size:14px;color:#707070;">Subtotal</td><td align="right" style="padding:4px 0;font-size:14px;color:#1d1d1f;">${escapeHtml(formatSenToMyr(params.subtotalSen))}</td></tr>
      ${discountLine}
      <tr><td style="padding:4px 0;font-size:14px;color:#707070;">Shipping (${escapeHtml(params.shippingMethodName)})</td><td align="right" style="padding:4px 0;font-size:14px;color:#1d1d1f;">${escapeHtml(formatSenToMyr(params.shippingSen))}</td></tr>
      <tr><td style="padding:10px 0 0 0;font-size:15px;font-weight:600;color:#1d1d1f;">Total</td><td align="right" style="padding:10px 0 0 0;font-size:16px;font-weight:600;color:#1d1d1f;">${escapeHtml(formatSenToMyr(params.totalSen))}</td></tr>
    </table>`;

  return {
    subject: `Order Received: ${params.orderNumber} | Bylianiesa`,
    html: renderEmailShell({
      preheader: `Order ${params.orderNumber} (${formatSenToMyr(params.totalSen)}) has been recorded.`,
      kicker: "Order Confirmation",
      title: `Order ${params.orderNumber} Received`,
      subtitle: "Awaiting Bayarcash payment confirmation",
      bodyHtml,
      ctaLabel: "Track Order",
      ctaUrl: trackUrl,
      siteUrl: params.siteUrl,
    }),
    text: `Bylianiesa - Order ${params.orderNumber} Received\n\nHi ${params.customerName},\nYour order ${params.orderNumber} has been recorded and is awaiting Bayarcash payment verification.\n\n${formatPlainOrderItems(params.items)}\n\nTotal: ${formatSenToMyr(params.totalSen)}\nTrack your order: ${trackUrl}`,
  };
}

export function renderPaymentSuccessEmail(params: {
  siteUrl: string;
  orderNumber: string;
  customerName: string;
  transactionId: string;
  items: EmailOrderItemSummary[];
  totalSen: number;
}): RenderedEmail {
  const trackUrl = `${params.siteUrl}/track-order?order=${encodeURIComponent(params.orderNumber)}`;
  const bodyHtml = `
    <p style="margin:0 0 12px 0;">Hi ${escapeHtml(params.customerName)},</p>
    <p style="margin:0 0 16px 0;">Your Bayarcash payment for order <strong>${escapeHtml(params.orderNumber)}</strong> has been verified successfully.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f5f5f7;border:1px solid #d6d6d6;border-radius:12px;">
      <tr><td style="padding:14px 16px;font-size:13px;color:#1d1d1f;">
        <strong>Status:</strong> PAID<br/>
        <strong>Bayarcash Reference:</strong> ${escapeHtml(params.transactionId)}<br/>
        <strong>Amount Paid:</strong> ${escapeHtml(formatSenToMyr(params.totalSen))}
      </td></tr>
    </table>
    ${renderOrderItemsTable(params.items)}
    <p style="margin:12px 0 0 0;font-size:14px;color:#707070;">Our team will prepare your parcel and share your tracking number once it ships.</p>`;

  return {
    subject: `Payment Confirmed: ${params.orderNumber} | Bylianiesa`,
    html: renderEmailShell({
      preheader: `Payment of ${formatSenToMyr(params.totalSen)} for ${params.orderNumber} is confirmed.`,
      kicker: "Payment Verified",
      title: `Payment Confirmed (${params.orderNumber})`,
      subtitle: "Your Bayarcash payment has been verified",
      bodyHtml,
      ctaLabel: "Track Order",
      ctaUrl: trackUrl,
      siteUrl: params.siteUrl,
    }),
    text: `Payment Confirmed - ${params.orderNumber}\nBayarcash Reference: ${params.transactionId}\nAmount Paid: ${formatSenToMyr(params.totalSen)}\n\n${formatPlainOrderItems(params.items)}\n\nTrack your order: ${trackUrl}`,
  };
}

export function renderPaymentFailedEmail(params: {
  siteUrl: string;
  orderNumber: string;
  customerName: string;
  statusLabel: string;
  totalSen: number;
}): RenderedEmail {
  const checkoutUrl = `${params.siteUrl}/checkout`;
  const bodyHtml = `
    <p style="margin:0 0 12px 0;">Hi ${escapeHtml(params.customerName)},</p>
    <p style="margin:0 0 16px 0;">The payment for order <strong>${escapeHtml(params.orderNumber)}</strong> (${escapeHtml(formatSenToMyr(params.totalSen))}) was not completed (Status: <strong style="color:#b64400;">${escapeHtml(params.statusLabel)}</strong>).</p>
    <p style="margin:0;font-size:14px;color:#707070;">No stock was deducted and no charge was confirmed for this incomplete session. You may return to your cart and retry checkout at any time.</p>`;

  return {
    subject: `Payment Not Completed: ${params.orderNumber} | Bylianiesa`,
    html: renderEmailShell({
      preheader: `Payment for order ${params.orderNumber} was not completed (${params.statusLabel}).`,
      kicker: "Payment Notice",
      title: `Payment Not Completed (${params.orderNumber})`,
      subtitle: "No charge was confirmed for this session",
      bodyHtml,
      ctaLabel: "Retry Checkout",
      ctaUrl: checkoutUrl,
      siteUrl: params.siteUrl,
    }),
    text: `Payment Not Completed - ${params.orderNumber}\nStatus: ${params.statusLabel}\nAmount: ${formatSenToMyr(params.totalSen)}\nRetry checkout: ${checkoutUrl}`,
  };
}

export function renderShippingNotificationEmail(params: {
  siteUrl: string;
  orderNumber: string;
  customerName: string;
  courierName: string;
  trackingNumber: string;
  estimatedDelivery?: string;
}): RenderedEmail {
  const trackUrl = `${params.siteUrl}/track-order?order=${encodeURIComponent(params.orderNumber)}`;
  const etaRow = params.estimatedDelivery
    ? `<br/><strong>Estimated Delivery:</strong> ${escapeHtml(params.estimatedDelivery)}`
    : "";

  const bodyHtml = `
    <p style="margin:0 0 12px 0;">Hi ${escapeHtml(params.customerName)},</p>
    <p style="margin:0 0 16px 0;">Your order <strong>${escapeHtml(params.orderNumber)}</strong> has been dispatched.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f5f5f7;border:1px solid #d6d6d6;border-radius:12px;">
      <tr><td style="padding:14px 16px;font-size:14px;line-height:1.6;color:#1d1d1f;">
        <strong>Courier:</strong> ${escapeHtml(params.courierName || "Assigned by store")}<br/>
        <strong>Tracking Number:</strong> ${escapeHtml(params.trackingNumber || "To be updated")}${etaRow}
      </td></tr>
    </table>`;

  return {
    subject: `Order Shipped: ${params.orderNumber} | Bylianiesa`,
    html: renderEmailShell({
      preheader: `Parcel for ${params.orderNumber} has shipped${params.trackingNumber ? ` (${params.trackingNumber})` : ""}.`,
      kicker: "Shipping Update",
      title: "Your Order Has Shipped",
      subtitle: `Order ${params.orderNumber} is on the way`,
      bodyHtml,
      ctaLabel: "Track Shipment",
      ctaUrl: trackUrl,
      siteUrl: params.siteUrl,
    }),
    text: `Order Shipped - ${params.orderNumber}\nCourier: ${params.courierName || "-"}\nTracking Number: ${params.trackingNumber || "-"}\nTrack your order: ${trackUrl}`,
  };
}

export function renderPasswordResetEmail(params: {
  siteUrl: string;
  customerName: string;
  resetUrl: string;
}): RenderedEmail {
  const bodyHtml = `
    <p style="margin:0 0 12px 0;">Hi ${escapeHtml(params.customerName || "Customer")},</p>
    <p style="margin:0 0 16px 0;">We received a request to reset your Bylianiesa account password. This link is valid for <strong>30 minutes</strong> and can only be used once.</p>
    <p style="margin:12px 0 0 0;font-size:13px;color:#707070;">If you did not request a password reset, you can safely ignore this email and your password will remain unchanged.</p>`;

  return {
    subject: "Reset Your Account Password | Bylianiesa",
    html: renderEmailShell({
      preheader: "Single-use link to reset your Bylianiesa account password (valid for 30 minutes).",
      kicker: "Account Security",
      title: "Reset Your Password",
      subtitle: "Single-use password reset link (valid for 30 minutes)",
      bodyHtml,
      ctaLabel: "Set New Password",
      ctaUrl: params.resetUrl,
      siteUrl: params.siteUrl,
    }),
    text: `Bylianiesa Password Reset\n\nUse this single-use link (valid for 30 minutes):\n${params.resetUrl}\n\nIf you did not request this reset, you can safely ignore this email.`,
  };
}

export function renderAccountSecurityEmail(params: {
  siteUrl: string;
  customerName: string;
  actionType: "password_reset" | "password_changed";
  occurredAtIso: string;
}): RenderedEmail {
  const accountUrl = `${params.siteUrl}/account`;
  const isReset = params.actionType === "password_reset";
  const bodyHtml = `
    <p style="margin:0 0 12px 0;">Hi ${escapeHtml(params.customerName || "Customer")},</p>
    <p style="margin:0 0 16px 0;">${
      isReset
        ? "Your Bylianiesa account password has been reset and all previous sign-in sessions have been signed out."
        : "Your Bylianiesa account password was recently updated."
    }</p>
    <p style="margin:0;font-size:13px;color:#707070;">Recorded time (UTC): ${escapeHtml(params.occurredAtIso)}. If you did not make this change, please contact Bylianiesa customer service immediately.</p>`;

  return {
    subject: "Account Security Notice | Bylianiesa",
    html: renderEmailShell({
      preheader: "A password change on your Bylianiesa account has been recorded.",
      kicker: "Security Alert",
      title: "Account Password Updated",
      subtitle: "Account security notification",
      bodyHtml,
      ctaLabel: "Review Account",
      ctaUrl: accountUrl,
      siteUrl: params.siteUrl,
    }),
    text: `Bylianiesa Account Security Notice\n\nYour account password was ${isReset ? "reset" : "updated"} at ${params.occurredAtIso}.\nIf this was not you, please contact customer service immediately.`,
  };
}

export function renderAdminNewOrderEmail(params: {
  siteUrl: string;
  orderNumber: string;
  itemCount: number;
  totalSen: number;
  shippingState: string;
}): RenderedEmail {
  const adminUrl = `${params.siteUrl}/admin`;
  const bodyHtml = `
    <p style="margin:0 0 12px 0;">A new order <strong>${escapeHtml(params.orderNumber)}</strong> was created at checkout and is awaiting Bayarcash payment confirmation.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f5f5f7;border:1px solid #d6d6d6;border-radius:12px;">
      <tr><td style="padding:14px 16px;font-size:14px;line-height:1.6;color:#1d1d1f;">
        <strong>Order Number:</strong> ${escapeHtml(params.orderNumber)}<br/>
        <strong>Item Count:</strong> ${params.itemCount}<br/>
        <strong>Destination State:</strong> ${escapeHtml(params.shippingState)}<br/>
        <strong>Total MYR:</strong> ${escapeHtml(formatSenToMyr(params.totalSen))}
      </td></tr>
    </table>`;

  return {
    subject: `[Admin] New Order: ${params.orderNumber} (${formatSenToMyr(params.totalSen)})`,
    html: renderEmailShell({
      preheader: `New order ${params.orderNumber} (${formatSenToMyr(params.totalSen)}).`,
      kicker: "Admin Order Alert",
      title: `New Order ${params.orderNumber}`,
      subtitle: "Checkout order awaiting Bayarcash payment",
      bodyHtml,
      ctaLabel: "Open Admin Dashboard",
      ctaUrl: adminUrl,
      siteUrl: params.siteUrl,
    }),
    text: `[Admin] New Order ${params.orderNumber}\nItems: ${params.itemCount}\nState: ${params.shippingState}\nTotal: ${formatSenToMyr(params.totalSen)}\nAdmin: ${adminUrl}`,
  };
}

export function renderAdminPaymentPaidEmail(params: {
  siteUrl: string;
  orderNumber: string;
  transactionId: string;
  totalSen: number;
  itemCount: number;
}): RenderedEmail {
  const adminUrl = `${params.siteUrl}/admin`;
  const bodyHtml = `
    <p style="margin:0 0 12px 0;">Bayarcash payment for order <strong>${escapeHtml(params.orderNumber)}</strong> has been server-verified as <strong>PAID</strong> and inventory was deducted atomically.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f5f5f7;border:1px solid #d6d6d6;border-radius:12px;">
      <tr><td style="padding:14px 16px;font-size:14px;line-height:1.6;color:#1d1d1f;">
        <strong>Order Number:</strong> ${escapeHtml(params.orderNumber)}<br/>
        <strong>Bayarcash Transaction ID:</strong> ${escapeHtml(params.transactionId)}<br/>
        <strong>Verified Amount:</strong> ${escapeHtml(formatSenToMyr(params.totalSen))}<br/>
        <strong>Items to Pack:</strong> ${params.itemCount}
      </td></tr>
    </table>`;

  return {
    subject: `[Admin] Payment Confirmed (PAID): ${params.orderNumber}`,
    html: renderEmailShell({
      preheader: `PAID settlement verified for ${params.orderNumber} (${formatSenToMyr(params.totalSen)}).`,
      kicker: "Admin Payment Alert",
      title: `Payment PAID: ${params.orderNumber}`,
      subtitle: "Server-verified Bayarcash payment ready for fulfillment",
      bodyHtml,
      ctaLabel: "Manage Order in Admin",
      ctaUrl: adminUrl,
      siteUrl: params.siteUrl,
    }),
    text: `[Admin] Payment PAID: ${params.orderNumber}\nTransaction: ${params.transactionId}\nAmount: ${formatSenToMyr(params.totalSen)}\nAdmin: ${adminUrl}`,
  };
}

export function renderAdminLowStockEmail(params: {
  siteUrl: string;
  alerts: Array<{
    sku: string;
    nameMs: string;
    nameEn?: string;
    variantNameMs?: string | null;
    variantNameEn?: string | null;
    stockQuantity: number;
    threshold: number;
  }>;
}): RenderedEmail {
  const adminUrl = `${params.siteUrl}/admin`;
  const rows = params.alerts
    .map((a) => {
      const name = a.nameEn || a.nameMs;
      const variant = a.variantNameEn || a.variantNameMs;
      return `<tr>
          <td style="padding:8px 0;border-bottom:1px solid #d6d6d6;font-size:13px;color:#1d1d1f;">
            <strong>${escapeHtml(a.sku)}</strong> - ${escapeHtml(name)}${variant ? ` (${escapeHtml(variant)})` : ""}
          </td>
          <td align="right" style="padding:8px 0;border-bottom:1px solid #d6d6d6;font-size:13px;font-weight:600;color:#b64400;white-space:nowrap;">
            Stock: ${a.stockQuantity} (threshold ${a.threshold})
          </td>
        </tr>`;
    })
    .join("");

  const bodyHtml = `
    <p style="margin:0 0 12px 0;">The following products have reached or fallen below their low-stock threshold after recent orders:</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top:1px solid #d6d6d6;">${rows}</table>`;

  return {
    subject: `[Admin] Low Stock Alert (${params.alerts.length} SKU) | Bylianiesa`,
    html: renderEmailShell({
      preheader: `${params.alerts.length} SKU(s) reached their low-stock threshold.`,
      kicker: "Inventory Alert",
      title: "Low Stock Alert",
      subtitle: "One or more SKUs reached their low-stock threshold",
      bodyHtml,
      ctaLabel: "Update Stock in Admin",
      ctaUrl: adminUrl,
      siteUrl: params.siteUrl,
    }),
    text: `[Admin] Low Stock Alert\n\n${params.alerts.map((a) => `- ${a.sku} (${a.nameEn || a.nameMs}): ${a.stockQuantity} left (threshold ${a.threshold})`).join("\n")}\n\nAdmin: ${adminUrl}`,
  };
}
