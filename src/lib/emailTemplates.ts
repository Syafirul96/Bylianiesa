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
  titleMs: string;
  titleEn: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
  siteUrl: string;
}): string {
  const safePreheader = escapeHtml(params.preheader);
  const safeKicker = escapeHtml(params.kicker);
  const safeTitleMs = escapeHtml(params.titleMs);
  const safeTitleEn = escapeHtml(params.titleEn);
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

  return `<!DOCTYPE html>
<html lang="ms">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitleMs}</title>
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
                    <h1 style="margin:0;font-size:22px;line-height:1.25;font-weight:600;color:#1d1d1f;">${safeTitleMs}</h1>
                    <p style="margin:6px 0 0 0;font-size:13px;line-height:1.4;color:#707070;">${safeTitleEn}</p>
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
              <p style="margin:6px 0 0 0;">Emel transaksional automatik. Sila rujuk halaman Jejak Pesanan untuk status terkini.</p>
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
      const title = escapeHtml(item.nameMs || item.nameEn);
      const variant = item.variantNameMs ? ` (${escapeHtml(item.variantNameMs)})` : "";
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
    .map(
      (i) =>
        `- ${i.nameMs || i.nameEn}${i.variantNameMs ? ` (${i.variantNameMs})` : ""} x${i.quantity}: ${formatSenToMyr(i.lineTotalSen)}`
    )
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
      ? `<tr><td style="padding:4px 0;font-size:14px;color:#707070;">Diskaun / Discount</td><td align="right" style="padding:4px 0;font-size:14px;color:#1d1d1f;">-${escapeHtml(formatSenToMyr(params.discountSen))}</td></tr>`
      : "";

  const bodyHtml = `
    <p style="margin:0 0 12px 0;">Hai ${escapeHtml(params.customerName)},</p>
    <p style="margin:0 0 16px 0;">Pesanan anda <strong>${escapeHtml(params.orderNumber)}</strong> telah direkodkan dan sedang menunggu pengesahan pembayaran melalui Bayarcash.</p>
    ${renderOrderItemsTable(params.items)}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
      <tr><td style="padding:4px 0;font-size:14px;color:#707070;">Subjumlah / Subtotal</td><td align="right" style="padding:4px 0;font-size:14px;color:#1d1d1f;">${escapeHtml(formatSenToMyr(params.subtotalSen))}</td></tr>
      ${discountLine}
      <tr><td style="padding:4px 0;font-size:14px;color:#707070;">Penghantaran (${escapeHtml(params.shippingMethodName)})</td><td align="right" style="padding:4px 0;font-size:14px;color:#1d1d1f;">${escapeHtml(formatSenToMyr(params.shippingSen))}</td></tr>
      <tr><td style="padding:10px 0 0 0;font-size:15px;font-weight:600;color:#1d1d1f;">Jumlah / Total</td><td align="right" style="padding:10px 0 0 0;font-size:16px;font-weight:600;color:#1d1d1f;">${escapeHtml(formatSenToMyr(params.totalSen))}</td></tr>
    </table>`;

  return {
    subject: `Pesanan Diterima: ${params.orderNumber} | Bylianiesa`,
    html: renderEmailShell({
      preheader: `Pesanan ${params.orderNumber} (${formatSenToMyr(params.totalSen)}) diterima.`,
      kicker: "Order Confirmation",
      titleMs: `Pesanan ${params.orderNumber} Diterima`,
      titleEn: "Order recorded and awaiting Bayarcash payment confirmation",
      bodyHtml,
      ctaLabel: "Jejak Pesanan / Track Order",
      ctaUrl: trackUrl,
      siteUrl: params.siteUrl,
    }),
    text: `Bylianiesa - Pesanan ${params.orderNumber} Diterima\n\nHai ${params.customerName},\nPesanan anda ${params.orderNumber} telah direkodkan dan menunggu pengesahan Bayarcash.\n\n${formatPlainOrderItems(params.items)}\n\nJumlah: ${formatSenToMyr(params.totalSen)}\nJejak pesanan: ${trackUrl}`,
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
    <p style="margin:0 0 12px 0;">Hai ${escapeHtml(params.customerName)},</p>
    <p style="margin:0 0 16px 0;">Pembayaran Bayarcash anda bagi pesanan <strong>${escapeHtml(params.orderNumber)}</strong> telah disahkan berjaya.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f5f5f7;border:1px solid #d6d6d6;border-radius:12px;">
      <tr><td style="padding:14px 16px;font-size:13px;color:#1d1d1f;">
        <strong>Status:</strong> Dibayar (PAID)<br/>
        <strong>Rujukan Bayarcash:</strong> ${escapeHtml(params.transactionId)}<br/>
        <strong>Jumlah Dibayar:</strong> ${escapeHtml(formatSenToMyr(params.totalSen))}
      </td></tr>
    </table>
    ${renderOrderItemsTable(params.items)}
    <p style="margin:12px 0 0 0;font-size:14px;color:#707070;">Pasukan kami akan menyediakan bungkusan anda dan memaklumkan nombor tracking setelah dihantar.</p>`;

  return {
    subject: `Pembayaran Disahkan: ${params.orderNumber} | Bylianiesa`,
    html: renderEmailShell({
      preheader: `Pembayaran ${formatSenToMyr(params.totalSen)} untuk ${params.orderNumber} berjaya.`,
      kicker: "Payment Verified",
      titleMs: `Pembayaran Berjaya (${params.orderNumber})`,
      titleEn: "Your Bayarcash payment has been verified",
      bodyHtml,
      ctaLabel: "Lihat Status Pesanan / Track Order",
      ctaUrl: trackUrl,
      siteUrl: params.siteUrl,
    }),
    text: `Pembayaran Disahkan - ${params.orderNumber}\nRujukan Bayarcash: ${params.transactionId}\nJumlah: ${formatSenToMyr(params.totalSen)}\n\n${formatPlainOrderItems(params.items)}\n\nJejak pesanan: ${trackUrl}`,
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
    <p style="margin:0 0 12px 0;">Hai ${escapeHtml(params.customerName)},</p>
    <p style="margin:0 0 16px 0;">Pembayaran untuk pesanan <strong>${escapeHtml(params.orderNumber)}</strong> (${escapeHtml(formatSenToMyr(params.totalSen))}) tidak berjaya diselesaikan (Status: <strong style="color:#b64400;">${escapeHtml(params.statusLabel)}</strong>).</p>
    <p style="margin:0;font-size:14px;color:#707070;">Tiada stok ditolak dan tiada caj disahkan bagi sesi yang gagal atau dibatalkan. Anda boleh mencuba semula melalui troli dan checkout pada bila-bila masa.</p>`;

  return {
    subject: `Pembayaran Tidak Diselesaikan: ${params.orderNumber} | Bylianiesa`,
    html: renderEmailShell({
      preheader: `Pembayaran pesanan ${params.orderNumber} tidak diselesaikan (${params.statusLabel}).`,
      kicker: "Payment Notice",
      titleMs: `Pembayaran Tidak Berjaya (${params.orderNumber})`,
      titleEn: "Payment was not completed",
      bodyHtml,
      ctaLabel: "Cuba Semula Checkout / Retry Checkout",
      ctaUrl: checkoutUrl,
      siteUrl: params.siteUrl,
    }),
    text: `Pembayaran Tidak Diselesaikan - ${params.orderNumber}\nStatus: ${params.statusLabel}\nJumlah: ${formatSenToMyr(params.totalSen)}\nCuba semula di: ${checkoutUrl}`,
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
    ? `<br/><strong>Anggaran Tiba / ETA:</strong> ${escapeHtml(params.estimatedDelivery)}`
    : "";

  const bodyHtml = `
    <p style="margin:0 0 12px 0;">Hai ${escapeHtml(params.customerName)},</p>
    <p style="margin:0 0 16px 0;">Pesanan anda <strong>${escapeHtml(params.orderNumber)}</strong> telah dihantar.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f5f5f7;border:1px solid #d6d6d6;border-radius:12px;">
      <tr><td style="padding:14px 16px;font-size:14px;line-height:1.6;color:#1d1d1f;">
        <strong>Kurier / Courier:</strong> ${escapeHtml(params.courierName || "Disediakan oleh kedai")}<br/>
        <strong>No. Tracking:</strong> ${escapeHtml(params.trackingNumber || "Akan dikemas kini")}${etaRow}
      </td></tr>
    </table>`;

  return {
    subject: `Pesanan Dihantar: ${params.orderNumber} | Bylianiesa`,
    html: renderEmailShell({
      preheader: `Bungkusan ${params.orderNumber} telah dihantar${params.trackingNumber ? ` (${params.trackingNumber})` : ""}.`,
      kicker: "Shipping Update",
      titleMs: `Pesanan Anda Telah Dihantar`,
      titleEn: `Order ${params.orderNumber} is on the way`,
      bodyHtml,
      ctaLabel: "Jejak Bungkusan / Track Shipment",
      ctaUrl: trackUrl,
      siteUrl: params.siteUrl,
    }),
    text: `Pesanan Dihantar - ${params.orderNumber}\nKurier: ${params.courierName || "-"}\nTracking: ${params.trackingNumber || "-"}\nJejak pesanan: ${trackUrl}`,
  };
}

export function renderPasswordResetEmail(params: {
  siteUrl: string;
  customerName: string;
  resetUrl: string;
}): RenderedEmail {
  const bodyHtml = `
    <p style="margin:0 0 12px 0;">Hai ${escapeHtml(params.customerName || "Pelanggan")},</p>
    <p style="margin:0 0 16px 0;">Kami menerima permintaan untuk menetapkan semula kata laluan akaun Bylianiesa anda. Pautan ini sah selama <strong>30 minit</strong> dan hanya boleh digunakan sekali sahaja.</p>
    <p style="margin:12px 0 0 0;font-size:13px;color:#707070;">Jika anda tidak membuat permintaan ini, abaikan emel ini dan kata laluan anda akan kekal selamat.</p>`;

  return {
    subject: "Tetapan Semula Kata Laluan Akaun | Bylianiesa",
    html: renderEmailShell({
      preheader: "Pautan sekali guna untuk menetapkan semula kata laluan akaun Bylianiesa anda (sah 30 minit).",
      kicker: "Account Security",
      titleMs: "Tetapkan Semula Kata Laluan",
      titleEn: "Single-use password reset link (valid for 30 minutes)",
      bodyHtml,
      ctaLabel: "Tetapkan Kata Laluan Baharu",
      ctaUrl: params.resetUrl,
      siteUrl: params.siteUrl,
    }),
    text: `Tetapan Semula Kata Laluan Bylianiesa\n\nGunakan pautan sekali guna ini (sah 30 minit):\n${params.resetUrl}\n\nJika anda tidak meminta tetapan semula ini, abaikan emel ini.`,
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
    <p style="margin:0 0 12px 0;">Hai ${escapeHtml(params.customerName || "Pelanggan")},</p>
    <p style="margin:0 0 16px 0;">${
      isReset
        ? "Kata laluan akaun Bylianiesa anda telah ditetapkan semula dan semua sesi log masuk terdahulu telah ditamatkan."
        : "Kata laluan akaun Bylianiesa anda baru sahaja dikemas kini."
    }</p>
    <p style="margin:0;font-size:13px;color:#707070;">Masa direkodkan (UTC): ${escapeHtml(params.occurredAtIso)}. Jika tindakan ini bukan daripada anda, sila hubungi pasukan Bylianiesa dengan segera.</p>`;

  return {
    subject: "Notis Keselamatan Akaun | Bylianiesa",
    html: renderEmailShell({
      preheader: "Perubahan kata laluan akaun Bylianiesa anda telah direkodkan.",
      kicker: "Security Alert",
      titleMs: "Kata Laluan Akaun Dikemas Kini",
      titleEn: "Account security notification",
      bodyHtml,
      ctaLabel: "Semak Akaun / Review Account",
      ctaUrl: accountUrl,
      siteUrl: params.siteUrl,
    }),
    text: `Notis Keselamatan Bylianiesa\n\nKata laluan akaun anda telah ${isReset ? "ditetapkan semula" : "dikemas kini"} pada ${params.occurredAtIso}.\nJika ini bukan anda, hubungi pasukan kami dengan segera.`,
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
    <p style="margin:0 0 12px 0;">Pesanan baharu <strong>${escapeHtml(params.orderNumber)}</strong> telah dicipta di checkout (menunggu Bayarcash).</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f5f5f7;border:1px solid #d6d6d6;border-radius:12px;">
      <tr><td style="padding:14px 16px;font-size:14px;line-height:1.6;color:#1d1d1f;">
        <strong>No. Pesanan:</strong> ${escapeHtml(params.orderNumber)}<br/>
        <strong>Jumlah Item:</strong> ${params.itemCount}<br/>
        <strong>Negeri Penghantaran:</strong> ${escapeHtml(params.shippingState)}<br/>
        <strong>Jumlah MYR:</strong> ${escapeHtml(formatSenToMyr(params.totalSen))}
      </td></tr>
    </table>`;

  return {
    subject: `[Admin] Pesanan Baharu: ${params.orderNumber} (${formatSenToMyr(params.totalSen)})`,
    html: renderEmailShell({
      preheader: `Pesanan baharu ${params.orderNumber} (${formatSenToMyr(params.totalSen)}).`,
      kicker: "Admin Order Alert",
      titleMs: `Pesanan Baharu ${params.orderNumber}`,
      titleEn: "New checkout order awaiting payment",
      bodyHtml,
      ctaLabel: "Buka Admin Dashboard",
      ctaUrl: adminUrl,
      siteUrl: params.siteUrl,
    }),
    text: `[Admin] Pesanan Baharu ${params.orderNumber}\nItem: ${params.itemCount}\nNegeri: ${params.shippingState}\nJumlah: ${formatSenToMyr(params.totalSen)}\nAdmin: ${adminUrl}`,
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
    <p style="margin:0 0 12px 0;">Pembayaran Bayarcash untuk pesanan <strong>${escapeHtml(params.orderNumber)}</strong> telah disahkan <strong>PAID</strong> dan stok telah ditolak secara automatik.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f5f5f7;border:1px solid #d6d6d6;border-radius:12px;">
      <tr><td style="padding:14px 16px;font-size:14px;line-height:1.6;color:#1d1d1f;">
        <strong>No. Pesanan:</strong> ${escapeHtml(params.orderNumber)}<br/>
        <strong>ID Transaksi Bayarcash:</strong> ${escapeHtml(params.transactionId)}<br/>
        <strong>Jumlah Disahkan:</strong> ${escapeHtml(formatSenToMyr(params.totalSen))}<br/>
        <strong>Item untuk Dibungkus:</strong> ${params.itemCount}
      </td></tr>
    </table>`;

  return {
    subject: `[Admin] Bayaran Berjaya (PAID): ${params.orderNumber}`,
    html: renderEmailShell({
      preheader: `Bayaran PAID disahkan untuk ${params.orderNumber} (${formatSenToMyr(params.totalSen)}).`,
      kicker: "Admin Payment Alert",
      titleMs: `Bayaran PAID: ${params.orderNumber}`,
      titleEn: "Server-verified Bayarcash payment ready for fulfillment",
      bodyHtml,
      ctaLabel: "Urus Pesanan di Admin",
      ctaUrl: adminUrl,
      siteUrl: params.siteUrl,
    }),
    text: `[Admin] Bayaran PAID: ${params.orderNumber}\nTransaksi: ${params.transactionId}\nJumlah: ${formatSenToMyr(params.totalSen)}\nAdmin: ${adminUrl}`,
  };
}

export function renderAdminLowStockEmail(params: {
  siteUrl: string;
  alerts: Array<{
    sku: string;
    nameMs: string;
    variantNameMs?: string | null;
    stockQuantity: number;
    threshold: number;
  }>;
}): RenderedEmail {
  const adminUrl = `${params.siteUrl}/admin`;
  const rows = params.alerts
    .map(
      (a) =>
        `<tr>
          <td style="padding:8px 0;border-bottom:1px solid #d6d6d6;font-size:13px;color:#1d1d1f;">
            <strong>${escapeHtml(a.sku)}</strong> - ${escapeHtml(a.nameMs)}${a.variantNameMs ? ` (${escapeHtml(a.variantNameMs)})` : ""}
          </td>
          <td align="right" style="padding:8px 0;border-bottom:1px solid #d6d6d6;font-size:13px;font-weight:600;color:#b64400;white-space:nowrap;">
            Stok: ${a.stockQuantity} (had ${a.threshold})
          </td>
        </tr>`
    )
    .join("");

  const bodyHtml = `
    <p style="margin:0 0 12px 0;">Produk berikut telah mencapai atau berada di bawah paras amaran stok rendah selepas pesanan terkini:</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top:1px solid #d6d6d6;">${rows}</table>`;

  return {
    subject: `[Admin] Amaran Stok Rendah (${params.alerts.length} SKU) | Bylianiesa`,
    html: renderEmailShell({
      preheader: `${params.alerts.length} SKU mencapai paras stok rendah.`,
      kicker: "Inventory Alert",
      titleMs: "Amaran Stok Rendah",
      titleEn: "One or more SKUs reached their low-stock threshold",
      bodyHtml,
      ctaLabel: "Kemaskini Stok di Admin",
      ctaUrl: adminUrl,
      siteUrl: params.siteUrl,
    }),
    text: `[Admin] Amaran Stok Rendah\n\n${params.alerts.map((a) => `- ${a.sku} (${a.nameMs}): ${a.stockQuantity} baki (had ${a.threshold})`).join("\n")}\n\nAdmin: ${adminUrl}`,
  };
}
