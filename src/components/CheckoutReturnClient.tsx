"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCart } from "@/context/CartContext";
import { useLanguage } from "@/context/LanguageContext";
import { APPROVED_BAYARCASH_CHANNELS } from "@/lib/bayarcashChannels";
import { formatSenToMyr } from "@/lib/productEngine";

interface OrderStatusPayload {
  ok?: boolean;
  error?: string;
  order?: {
    orderNumber: string;
    status: string;
    paymentStatus: string;
    paymentChannel: number | null;
    paymentTransactionId: string | null;
    paymentExpiresAt: string | null;
    subtotalSen: number;
    discountSen?: number;
    couponCode?: string | null;
    shippingSen: number;
    totalSen: number;
    shippingMethodName: string;
    courierName?: string;
    trackingNumber?: string;
    estimatedDelivery?: string;
    paidAt: string | null;
    items: Array<{
      nameMs: string;
      nameEn: string;
      variantNameMs: string | null;
      variantNameEn: string | null;
      quantity: number;
      lineTotalSen: number;
    }>;
  };
}

type ConfirmationVisualState =
  | "processing"
  | "pending"
  | "successful"
  | "failed"
  | "expired"
  | "cancelled";

function resolveChannelName(channelId: number | null, lang: "ms" | "en"): string {
  if (channelId === 1) {
    return lang === "ms"
      ? APPROVED_BAYARCASH_CHANNELS[1].nameMs
      : APPROVED_BAYARCASH_CHANNELS[1].nameEn;
  }
  if (channelId === 5) {
    return lang === "ms"
      ? APPROVED_BAYARCASH_CHANNELS[5].nameMs
      : APPROVED_BAYARCASH_CHANNELS[5].nameEn;
  }
  if (channelId === 6) {
    return lang === "ms"
      ? APPROVED_BAYARCASH_CHANNELS[6].nameMs
      : APPROVED_BAYARCASH_CHANNELS[6].nameEn;
  }
  return "Bayarcash";
}

export function CheckoutReturnClient() {
  const searchParams = useSearchParams();
  const { lang } = useLanguage();
  const { clearCart } = useCart();

  const orderNumber =
    searchParams.get("order") || searchParams.get("order_number") || "";
  const token = searchParams.get("token") || "";
  const txId = searchParams.get("transaction_id") || "";

  const [polling, setPolling] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<OrderStatusPayload["order"] | null>(null);
  const [pollTrigger, setPollTrigger] = useState(0);

  useEffect(() => {
    if (!orderNumber || !token) {
      setError(
        "Rujukan pesanan atau token pengesahan tidak lengkap. / Missing order reference or verification token."
      );
      setPolling(false);
      return;
    }

    let cancelled = false;
    let attempts = 0;

    const poll = async () => {
      attempts += 1;
      try {
        const qs = new URLSearchParams({ token });
        if (txId) qs.set("transactionId", txId);
        const res = await fetch(
          `/api/orders/${encodeURIComponent(orderNumber)}/status?${qs.toString()}`,
          { cache: "no-store" }
        );
        const data = (await res.json()) as OrderStatusPayload;
        if (cancelled) return;

        if (!res.ok || !data.ok || !data.order) {
          setError(
            data.error ||
              (lang === "ms" ? "Pesanan tidak ditemui." : "Order not found.")
          );
          setPolling(false);
          return;
        }

        setOrder(data.order);
        if (data.order.paymentStatus === "paid") {
          clearCart();
          setPolling(false);
          return;
        }

        if (
          data.order.paymentStatus === "failed" ||
          data.order.paymentStatus === "cancelled" ||
          data.order.paymentStatus === "abandoned" ||
          data.order.paymentStatus === "expired"
        ) {
          setPolling(false);
          return;
        }

        if (attempts < 6) {
          window.setTimeout(() => {
            if (!cancelled) void poll();
          }, 2500);
        } else {
          setPolling(false);
        }
      } catch {
        if (!cancelled) {
          setError(
            "Ralat rangkaian semasa menyemak status pembayaran. / Network error while verifying payment status."
          );
          setPolling(false);
        }
      }
    };

    setPolling(true);
    void poll();
    return () => {
      cancelled = true;
    };
  }, [orderNumber, token, txId, clearCart, pollTrigger]);

  const visualState: ConfirmationVisualState = (() => {
    if (order?.paymentStatus === "paid") return "successful";
    if (order?.paymentStatus === "expired") return "expired";
    if (order?.paymentStatus === "cancelled" || order?.paymentStatus === "abandoned") {
      return "cancelled";
    }
    if (order?.paymentStatus === "failed") return "failed";
    if (polling) return "processing";
    return "pending";
  })();

  const stateCopy: Record<
    ConfirmationVisualState,
    { badgeMs: string; badgeEn: string; titleMs: string; titleEn: string; bodyMs: string; bodyEn: string; toneClass: string }
  > = {
    processing: {
      badgeMs: "Memproses Pembayaran",
      badgeEn: "Processing Payment",
      titleMs: "Sedang mengesahkan transaksi Bayarcash anda...",
      titleEn: "Verifying your Bayarcash transaction...",
      bodyMs:
        "Kami sedang menunggu pengesahan rasmi daripada pelayan Bayarcash. Jangan tutup halaman ini.",
      bodyEn:
        "We are verifying server-to-server settlement with Bayarcash. This page updates automatically.",
      toneClass: "border-hairline-silver bg-gallery-white text-ink",
    },
    pending: {
      badgeMs: "Menunggu Pembayaran",
      badgeEn: "Pending Payment",
      titleMs: "Pembayaran masih menunggu pengesahan",
      titleEn: "Payment is awaiting confirmation",
      bodyMs:
        "Status pesanan akan dikemas kini secara automatik sebaik sahaja callback Bayarcash diterima. Jika anda belum melengkapkan bayaran, sila semak aplikasi bank anda.",
      bodyEn:
        "Your order updates automatically once Bayarcash settlement arrives. If payment was not completed, you can retry checkout.",
      toneClass: "border-launch-orange bg-gallery-white text-launch-orange",
    },
    successful: {
      badgeMs: "Pembayaran Berjaya",
      badgeEn: "Payment Successful",
      titleMs: "Terima kasih! Pesanan anda telah disahkan dibayar.",
      titleEn: "Thank you! Your payment has been verified.",
      bodyMs:
        "Transaksi Bayarcash anda telah disahkan oleh pelayan dan pesanan sedang disediakan untuk penghantaran.",
      bodyEn:
        "Your Bayarcash transaction has been verified server-side and your order is queued for fulfillment.",
      toneClass: "border-ink bg-ink text-gallery-white",
    },
    failed: {
      badgeMs: "Pembayaran Gagal",
      badgeEn: "Payment Failed",
      titleMs: "Transaksi tidak berjaya",
      titleEn: "Payment could not be completed",
      bodyMs:
        "Bank atau saluran pembayaran menolak transaksi ini. Tiada caj disahkan untuk pesanan ini dan anda boleh mencuba semula.",
      bodyEn:
        "The payment was declined or unsuccessful. No paid order was finalized, and you may retry checkout.",
      toneClass: "border-launch-orange bg-gallery-white text-launch-orange",
    },
    expired: {
      badgeMs: "Pembayaran Tamat Tempoh",
      badgeEn: "Payment Expired",
      titleMs: "Tempoh pembayaran telah tamat",
      titleEn: "This payment session has expired",
      bodyMs:
        "Pautan pembayaran bagi pesanan ini telah melebihi tempoh sah 30 minit. Sila buat semula checkout daripada troli anda.",
      bodyEn:
        "The 30-minute payment window for this order elapsed before settlement. Start a new checkout from your bag.",
      toneClass: "border-launch-orange bg-gallery-white text-launch-orange",
    },
    cancelled: {
      badgeMs: "Pembayaran Dibatalkan",
      badgeEn: "Payment Cancelled",
      titleMs: "Transaksi dibatalkan",
      titleEn: "Payment was cancelled",
      bodyMs:
        "Anda telah membatalkan pembayaran di gerbang Bayarcash. Item anda masih boleh disemak di halaman checkout.",
      bodyEn:
        "The transaction was cancelled at Bayarcash. You can return to checkout whenever you are ready.",
      toneClass: "border-steel bg-gallery-white text-ink",
    },
  };

  const activeMeta = stateCopy[visualState];
  const showRetry =
    visualState === "failed" ||
    visualState === "expired" ||
    visualState === "cancelled";

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[780px] px-4 py-12 sm:px-6 sm:py-16">
        <div className="rounded-[28px] border border-hairline-silver bg-studio-mist p-6 sm:p-8">
          {error ? (
            <>
              <span className="inline-flex rounded-full border border-launch-orange bg-gallery-white px-3 py-1 text-[12px] font-semibold text-launch-orange">
                {lang === "ms" ? "Semakan Pesanan" : "Order Verification"}
              </span>
              <h1 className="mt-3 text-[26px] font-semibold text-ink">
                {lang === "ms"
                  ? "Tidak dapat mengesahkan pesanan"
                  : "Unable to verify order"}
              </h1>
              <p className="mt-2 text-[15px] text-slate">{error}</p>
            </>
          ) : (
            <>
              <span
                className={`inline-flex rounded-full border px-3.5 py-1 text-[12px] font-semibold ${activeMeta.toneClass}`}
              >
                {lang === "ms" ? activeMeta.badgeMs : activeMeta.badgeEn}
              </span>
              <h1 className="mt-3 text-[28px] font-semibold tracking-[-0.02em] text-ink">
                {lang === "ms" ? activeMeta.titleMs : activeMeta.titleEn}
              </h1>
              <p className="mt-2 text-[15px] leading-relaxed text-slate">
                {lang === "ms" ? activeMeta.bodyMs : activeMeta.bodyEn}
              </p>
            </>
          )}

          {order && (
            <div className="mt-6 space-y-5">
              {/* Order Confirmation Key Facts */}
              <dl className="grid grid-cols-1 gap-3 rounded-[20px] border border-hairline-silver bg-gallery-white p-5 text-[14px] sm:grid-cols-2">
                <div>
                  <dt className="text-[12px] font-medium text-slate">
                    {lang === "ms" ? "Nombor Pesanan" : "Order Number"}
                  </dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-ink">
                    {order.orderNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-[12px] font-medium text-slate">
                    {lang === "ms" ? "Rujukan Pembayaran" : "Payment Reference"}
                  </dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-ink">
                    {order.paymentTransactionId ||
                      (lang === "ms" ? "Menunggu rujukan" : "Pending reference")}
                  </dd>
                </div>
                <div>
                  <dt className="text-[12px] font-medium text-slate">
                    {lang === "ms" ? "Saluran Dipilih" : "Selected Method"}
                  </dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {resolveChannelName(order.paymentChannel, lang)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[12px] font-medium text-slate">
                    {lang === "ms" ? "Jumlah Bayaran" : "Amount"}
                  </dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-ink">
                    {formatSenToMyr(order.totalSen)}
                  </dd>
                </div>
                {(order.courierName || order.shippingMethodName) && (
                  <div>
                    <dt className="text-[12px] font-medium text-slate">
                      {lang === "ms" ? "Kurier Penghantaran" : "Shipping Courier"}
                    </dt>
                    <dd className="mt-0.5 font-medium text-ink">
                      {order.courierName || order.shippingMethodName}
                    </dd>
                  </div>
                )}
                {order.trackingNumber && (
                  <div>
                    <dt className="text-[12px] font-medium text-slate">
                      {lang === "ms" ? "Nombor Tracking / AWB" : "Tracking / AWB"}
                    </dt>
                    <dd className="mt-0.5 font-mono font-semibold text-ink">
                      {order.trackingNumber}
                    </dd>
                  </div>
                )}
              </dl>

              {/* Line Items Summary */}
              <div className="rounded-[20px] border border-hairline-silver bg-gallery-white p-5">
                <ul className="divide-y divide-hairline-silver text-[14px]">
                  {order.items.map((item, idx) => (
                    <li
                      key={`${item.nameEn}-${idx}`}
                      className="flex justify-between gap-3 py-2.5"
                    >
                      <div>
                        <p className="font-medium text-ink">
                          {lang === "ms" ? item.nameMs : item.nameEn}
                        </p>
                        <p className="text-[12px] text-slate">
                          {`${item.quantity}x${
                            item.variantNameEn
                              ? ` (${
                                  lang === "ms"
                                    ? item.variantNameMs
                                    : item.variantNameEn
                                })`
                              : ""
                          }`}
                        </p>
                      </div>
                      <p className="font-semibold tabular-nums text-ink">
                        {formatSenToMyr(item.lineTotalSen)}
                      </p>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 space-y-1.5 border-t border-hairline-silver pt-3 text-[14px]">
                  <div className="flex justify-between">
                    <span className="text-slate">
                      {lang === "ms" ? "Subjumlah" : "Subtotal"}
                    </span>
                    <span className="tabular-nums text-ink">
                      {formatSenToMyr(order.subtotalSen)}
                    </span>
                  </div>
                  {(order.discountSen ?? 0) > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate">
                        {order.couponCode
                          ? `${lang === "ms" ? "Kupon" : "Coupon"} (${order.couponCode})`
                          : lang === "ms"
                            ? "Diskaun"
                            : "Discount"}
                      </span>
                      <span className="tabular-nums text-launch-orange">
                        {`-${formatSenToMyr(order.discountSen ?? 0)}`}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate">
                      {lang === "ms" ? "Penghantaran" : "Shipping"}
                    </span>
                    <span className="tabular-nums text-ink">
                      {formatSenToMyr(order.shippingSen)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-hairline-silver pt-2 text-[16px] font-semibold">
                    <span className="text-ink">
                      {lang === "ms" ? "Jumlah Akhir" : "Final Total"}
                    </span>
                    <span className="tabular-nums text-ink">
                      {formatSenToMyr(order.totalSen)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Clear Next Action */}
          <div className="mt-6 flex flex-wrap gap-3">
            {visualState === "pending" && !polling && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setPollTrigger((n) => n + 1);
                }}
                className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-pricing-blue px-6 text-[14px] font-medium text-gallery-white hover:bg-apple-blue transition-colors"
              >
                {lang === "ms" ? "Semak Semula Status" : "Refresh Status"}
              </button>
            )}
            {showRetry && (
              <Link
                href="/checkout"
                className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-pricing-blue px-6 text-[14px] font-medium text-gallery-white hover:bg-apple-blue"
              >
                {lang === "ms" ? "Cuba Pembayaran Semula" : "Retry Checkout"}
              </Link>
            )}
            {order && (
              <Link
                href={`/track-order?order=${encodeURIComponent(order.orderNumber)}`}
                className="inline-flex min-h-[46px] items-center justify-center rounded-full border border-ink bg-gallery-white px-5 text-[14px] font-medium text-ink hover:bg-studio-mist"
              >
                {lang === "ms" ? "Jejak Pesanan" : "Track Order"}
              </Link>
            )}
            <Link
              href="/products"
              className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-ink px-6 text-[14px] font-medium text-gallery-white"
            >
              {lang === "ms" ? "Kembali ke Katalog" : "Continue Shopping"}
            </Link>
            <Link
              href="/contact"
              className="inline-flex min-h-[46px] items-center justify-center rounded-full border border-steel bg-gallery-white px-5 text-[14px] font-medium text-ink"
            >
              {lang === "ms" ? "Hubungi Sokongan" : "Contact Support"}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
