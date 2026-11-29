"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCart } from "@/context/CartContext";
import { useLanguage } from "@/context/LanguageContext";
import { formatSenToMyr } from "@/lib/productEngine";

interface OrderStatusPayload {
  ok?: boolean;
  error?: string;
  order?: {
    orderNumber: string;
    status: string;
    paymentStatus: string;
    paymentTransactionId: string | null;
    subtotalSen: number;
    shippingSen: number;
    totalSen: number;
    shippingMethodName: string;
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

export function CheckoutReturnClient() {
  const searchParams = useSearchParams();
  const { lang } = useLanguage();
  const { clearCart } = useCart();

  const orderNumber = searchParams.get("order") || searchParams.get("order_number") || "";
  const token = searchParams.get("token") || "";
  const txId = searchParams.get("transaction_id") || "";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<OrderStatusPayload["order"] | null>(null);

  useEffect(() => {
    if (!orderNumber || !token) {
      setError(
        lang === "ms"
          ? "Rujukan pesanan tidak lengkap."
          : "Missing order reference or verification token."
      );
      setLoading(false);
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
              (lang === "ms"
                ? "Pesanan tidak ditemui."
                : "Unable to find this order.")
          );
          setLoading(false);
          return;
        }

        setOrder(data.order);
        if (data.order.paymentStatus === "paid") {
          clearCart();
          setLoading(false);
          return;
        }

        if (
          data.order.paymentStatus === "failed" ||
          data.order.paymentStatus === "cancelled" ||
          data.order.paymentStatus === "abandoned"
        ) {
          setLoading(false);
          return;
        }

        if (attempts < 6) {
          window.setTimeout(() => {
            if (!cancelled) void poll();
          }, 2500);
        } else {
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setError(
            lang === "ms"
              ? "Ralat rangkaian semasa menyemak status pembayaran."
              : "Network error while checking payment status."
          );
          setLoading(false);
        }
      }
    };

    void poll();
    return () => {
      cancelled = true;
    };
  }, [orderNumber, token, txId, lang, clearCart]);

  const isPaid = order?.paymentStatus === "paid";
  const isFailed =
    order?.paymentStatus === "failed" ||
    order?.paymentStatus === "cancelled" ||
    order?.paymentStatus === "abandoned";

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[760px] px-4 py-12 sm:px-6 sm:py-16">
        <div className="rounded-[28px] border border-hairline-silver bg-studio-mist p-6 sm:p-8">
          {error ? (
            <>
              <p className="text-[12px] font-semibold text-launch-orange">
                {lang === "ms" ? "Semakan Pesanan" : "Order Verification"}
              </p>
              <h1 className="mt-2 text-[26px] font-semibold text-ink">
                {lang === "ms" ? "Tidak dapat mengesahkan pesanan" : "Unable to verify order"}
              </h1>
              <p className="mt-2 text-[15px] text-slate">{error}</p>
            </>
          ) : loading && !isPaid && !isFailed ? (
            <>
              <p className="text-[12px] font-semibold text-slate">
                {lang === "ms" ? "Pengesahan Bayarcash" : "Bayarcash Verification"}
              </p>
              <h1 className="mt-2 text-[26px] font-semibold text-ink">
                {lang === "ms"
                  ? "Sedang mengesahkan pembayaran anda..."
                  : "Confirming your payment..."}
              </h1>
              <p className="mt-2 text-[15px] text-slate">
                {lang === "ms"
                  ? "Kami sedang menunggu pengesahan sah daripada pelayan Bayarcash. Halaman ini akan dikemas kini secara automatik."
                  : "We are waiting for verified server-to-server confirmation from Bayarcash. This page updates automatically."}
              </p>
            </>
          ) : isPaid && order ? (
            <>
              <span className="inline-flex rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1 text-[12px] font-semibold text-[#166534]">
                {lang === "ms" ? "Pembayaran Disahkan" : "Payment Verified"}
              </span>
              <h1 className="mt-3 text-[28px] font-semibold tracking-[-0.02em] text-ink">
                {lang === "ms"
                  ? "Terima kasih! Pesanan anda telah dibayar."
                  : "Thank you! Your order has been paid."}
              </h1>
              <p className="mt-2 text-[15px] text-slate">
                {lang === "ms"
                  ? `Nombor pesanan: ${order.orderNumber}`
                  : `Order number: ${order.orderNumber}`}
              </p>
              {order.paymentTransactionId && (
                <p className="mt-1 text-[13px] tabular-nums text-slate">
                  {`Bayarcash Ref: ${order.paymentTransactionId}`}
                </p>
              )}
            </>
          ) : isFailed && order ? (
            <>
              <span className="inline-flex rounded-full border border-[#FECACA] bg-[#FEF2F2] px-3 py-1 text-[12px] font-semibold text-[#991B1B]">
                {lang === "ms" ? "Pembayaran Tidak Berjaya" : "Payment Incomplete"}
              </span>
              <h1 className="mt-3 text-[26px] font-semibold text-ink">
                {lang === "ms"
                  ? "Transaksi dibatalkan atau gagal"
                  : "Transaction was cancelled or failed"}
              </h1>
              <p className="mt-2 text-[15px] text-slate">
                {lang === "ms"
                  ? `Pesanan ${order.orderNumber} belum dibayar. Anda boleh mencuba semula di halaman checkout.`
                  : `Order ${order.orderNumber} has not been paid. You can retry checkout using another enabled Bayarcash channel.`}
              </p>
            </>
          ) : (
            <>
              <span className="inline-flex rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-3 py-1 text-[12px] font-semibold text-[#92400E]">
                {lang === "ms" ? "Menunggu Pengesahan" : "Pending Confirmation"}
              </span>
              <h1 className="mt-3 text-[26px] font-semibold text-ink">
                {lang === "ms"
                  ? "Pembayaran masih dalam pengesahan"
                  : "Payment is still being confirmed"}
              </h1>
              <p className="mt-2 text-[15px] text-slate">
                {lang === "ms"
                  ? "Jika wang telah ditolak daripada akaun bank anda, pesanan akan dikemas kini secara automatik sebaik sahaja callback Bayarcash diterima."
                  : "If funds were deducted, your order will automatically update to PAID once the verified Bayarcash callback settles."}
              </p>
            </>
          )}

          {order && (
            <div className="mt-6 rounded-[20px] border border-hairline-silver bg-gallery-white p-5">
              <ul className="divide-y divide-hairline-silver text-[14px]">
                {order.items.map((item, idx) => (
                  <li key={`${item.nameEn}-${idx}`} className="flex justify-between gap-3 py-2.5">
                    <div>
                      <p className="font-medium text-ink">
                        {lang === "ms" ? item.nameMs : item.nameEn}
                      </p>
                      <p className="text-[12px] text-slate">
                        {`${item.quantity}x${item.variantNameEn ? ` (${lang === "ms" ? item.variantNameMs : item.variantNameEn})` : ""}`}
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
                    {lang === "ms" ? "Jumlah" : "Total"}
                  </span>
                  <span className="tabular-nums text-ink">
                    {formatSenToMyr(order.totalSen)}
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            {isFailed && (
              <Link
                href="/checkout"
                className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-pricing-blue px-6 text-[14px] font-medium text-gallery-white"
              >
                {lang === "ms" ? "Cuba Pembayaran Semula" : "Retry Checkout"}
              </Link>
            )}
            <Link
              href="/products"
              className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-ink px-6 text-[14px] font-medium text-gallery-white"
            >
              {lang === "ms" ? "Kembali ke Katalog" : "Back to Catalog"}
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
