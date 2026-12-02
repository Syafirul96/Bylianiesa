"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCmsContent } from "@/context/CmsContext";
import { useLanguage } from "@/context/LanguageContext";
import { getCustomerSupportLabel } from "@/lib/i18n";
import { formatSenToMyr } from "@/lib/productEngine";

interface TrackedShipmentInfo {
  provider: "easyparcel";
  courierName: string;
  serviceName: string;
  trackingNumber: string;
  shipmentStatus: string;
  estimatedDelivery: string;
  trackingUrl: string;
  pickupDate: string | null;
  lastSyncedAt: string | null;
  trackingEvents: Array<{
    eventDate: string;
    eventTime: string;
    location: string;
    status: string;
  }>;
}

interface TrackedOrder {
  orderNumber: string;
  status: string;
  paymentStatus: string;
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
  shipment?: TrackedShipmentInfo | null;
  items: Array<{
    nameMs: string;
    nameEn: string;
    variantNameMs: string | null;
    variantNameEn: string | null;
    quantity: number;
    lineTotalSen: number;
  }>;
}

const TIMELINE_STAGES = [
  { key: "pending_payment", ms: "Pesanan Diterima", en: "Order Placed" },
  { key: "paid", ms: "Bayaran Disahkan", en: "Payment Verified" },
  { key: "processing", ms: "Sedang Disediakan", en: "Preparing Parcel" },
  { key: "shipped", ms: "Dihantar Kurier", en: "Shipped" },
  { key: "completed", ms: "Selesai", en: "Completed" },
] as const;

const STATUS_LABELS: Record<string, { ms: string; en: string }> = {
  pending_payment: { ms: "Menunggu Bayaran", en: "Pending Payment" },
  pending: { ms: "Menunggu", en: "Pending" },
  paid: { ms: "Dibayar", en: "Paid" },
  processing: { ms: "Sedang Disediakan", en: "Processing" },
  shipped: { ms: "Telah Dihantar", en: "Shipped" },
  completed: { ms: "Selesai", en: "Completed" },
  failed: { ms: "Gagal", en: "Failed" },
  expired: { ms: "Tamat Tempoh", en: "Expired" },
  cancelled: { ms: "Dibatalkan", en: "Cancelled" },
  refunded: { ms: "Dipulangkan", en: "Refunded" },
  submitted: { ms: "Menunggu Pengesahan Kurier", en: "Awaiting Courier Confirmation" },
  booked: { ms: "Ditempah (Menunggu Kutipan)", en: "Booked (Pending Collection)" },
  collected: { ms: "Telah Dikutip Kurier", en: "Collected by Courier" },
  in_transit: { ms: "Dalam Perjalanan", en: "In Transit" },
  delivered: { ms: "Telah Dihantar", en: "Delivered" },
  returned: { ms: "Dipulangkan kepada Pengirim", en: "Returned to Sender" },
};

function formatStatusLabel(status: string, lang: "ms" | "en"): string {
  const mapped = STATUS_LABELS[status.toLowerCase()];
  if (mapped) return mapped[lang];
  return status.replace(/_/g, " ");
}

function getStageIndex(status: string, paymentStatus: string): number {
  if (status === "completed") return 4;
  if (status === "shipped") return 3;
  if (status === "processing") return 2;
  if (status === "paid" || paymentStatus === "paid") return 1;
  return 0;
}

export function TrackOrderClient() {
  const searchParams = useSearchParams();
  const { lang } = useLanguage();
  const cms = useCmsContent();

  const [orderNumber, setOrderNumber] = useState("");
  const [contact, setContact] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [copiedAwb, setCopiedAwb] = useState(false);

  useEffect(() => {
    const preset = searchParams.get("order");
    if (preset) setOrderNumber(preset.toUpperCase());
  }, [searchParams]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setOrder(null);
    try {
      const res = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: orderNumber.trim().toUpperCase(),
          contact: contact.trim(),
        }),
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        order?: TrackedOrder;
        messageMs?: string;
        messageEn?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.order) {
        setError(
          (lang === "ms" ? data.messageMs : data.messageEn) ||
            data.error ||
            (lang === "ms"
              ? "Pesanan tidak ditemui."
              : "Order could not be verified.")
        );
        return;
      }
      setOrder(data.order);
    } catch {
      setError(
        lang === "ms"
          ? "Ralat rangkaian semasa menyemak status pesanan."
          : "Network error while checking order status."
      );
    } finally {
      setLoading(false);
    }
  };

  const activeStage = order
    ? getStageIndex(order.status, order.paymentStatus)
    : -1;
  const isTerminalProblem =
    order &&
    (order.status === "failed" ||
      order.status === "cancelled" ||
      order.status === "expired" ||
      order.status === "refunded");

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[920px] px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:px-8">
        <p className="type-kicker text-ink">
          {lang === "ms" ? "Semakan Status Pesanan" : "Order Tracking"}
        </p>
        <h1 className="type-section-heading mt-2 text-ink">
          {lang === "ms" ? "Jejak Pesanan Anda" : "Track Your Order"}
        </h1>
        <p className="type-body mt-3 max-w-[60ch] text-slate">
          {lang === "ms"
            ? "Masukkan Nombor Pesanan bersama emel atau nombor telefon yang digunakan semasa checkout untuk melindungi privasi pesanan anda."
            : "Enter your Order Number together with the email or phone number used at checkout to verify ownership before viewing tracking details."}
        </p>

        <form
          onSubmit={handleSubmit}
          className="mt-7 rounded-[28px] border border-hairline-silver bg-studio-mist p-6 sm:p-7"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="track-order-num"
                className="mb-1.5 block text-[13px] font-medium text-ink"
              >
                {lang === "ms" ? "Nombor Pesanan *" : "Order Number *"}
              </label>
              <input
                id="track-order-num"
                type="text"
                required
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
                placeholder="BYL-20261129-XXXXXX"
                className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 font-mono text-[14px] uppercase text-ink placeholder:text-slate"
              />
            </div>

            <div>
              <label
                htmlFor="track-contact"
                className="mb-1.5 block text-[13px] font-medium text-ink"
              >
                {lang === "ms"
                  ? "Emel atau Nombor Telefon *"
                  : "Email or Phone Number *"}
              </label>
              <input
                id="track-contact"
                type="text"
                required
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="email@example.com / 0123456789"
                className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[14px] text-ink placeholder:text-slate"
              />
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-[12px] border border-launch-orange bg-gallery-white px-4 py-3 text-[13px] font-medium text-launch-orange"
            >
              {error}
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-pricing-blue px-6 text-[14px] font-medium text-gallery-white hover:bg-apple-blue disabled:opacity-50"
            >
              {loading
                ? lang === "ms"
                  ? "Menyemak..."
                  : "Checking..."
                : lang === "ms"
                  ? "Semak Status Pesanan"
                  : "Check Order Status"}
            </button>
            <Link
              href="/account"
              className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 hover:underline"
            >
              {lang === "ms"
                ? "Atau log masuk akaun untuk sejarah pesanan"
                : "Or sign in to view full order history"}
            </Link>
          </div>
        </form>

        {order && (
          <div className="mt-8 space-y-6 rounded-[28px] border border-hairline-silver bg-studio-mist p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline-silver pb-5">
              <div>
                <p className="text-[12px] font-medium text-slate">
                  {lang === "ms" ? "Nombor Pesanan" : "Order Number"}
                </p>
                <h2 className="mt-0.5 font-mono text-[22px] font-semibold text-ink">
                  {order.orderNumber}
                </h2>
                <p className="mt-1 text-[13px] text-slate">
                  {`${lang === "ms" ? "Dicipta" : "Placed"}: ${new Date(
                    order.createdAt
                  ).toLocaleString("en-MY")}`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full border border-ink bg-ink px-3.5 py-1 text-[12px] font-semibold text-gallery-white">
                  {`${lang === "ms" ? "Bayaran" : "Payment"}: ${formatStatusLabel(
                    order.paymentStatus,
                    lang
                  )}`}
                </span>
                <span className="rounded-full border border-hairline-silver bg-gallery-white px-3.5 py-1 text-[12px] font-semibold text-ink">
                  {`${lang === "ms" ? "Status" : "Order"}: ${formatStatusLabel(
                    order.status,
                    lang
                  )}`}
                </span>
              </div>
            </div>

            {/* Processing Timeline */}
            {!isTerminalProblem ? (
              <ol
                aria-label={lang === "ms" ? "Garis masa pesanan" : "Order processing timeline"}
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-5"
              >
                {TIMELINE_STAGES.map((stage, idx) => {
                  const done = idx <= activeStage;
                  return (
                    <li
                      key={stage.key}
                      className={`rounded-[14px] border px-3.5 py-3 text-[12px] font-semibold ${
                        done
                          ? "border-ink bg-ink text-gallery-white"
                          : "border-hairline-silver bg-gallery-white text-slate"
                      }`}
                    >
                      <span
                        className={`block text-[11px] font-semibold ${
                          done ? "text-gallery-white" : "text-ink"
                        }`}
                      >{`0${idx + 1}`}</span>
                      <span className="mt-0.5 block">
                        {lang === "ms" ? stage.ms : stage.en}
                      </span>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-launch-orange bg-gallery-white p-4 text-[13px] font-medium text-launch-orange"
              >
                <span>
                  {lang === "ms"
                    ? `Status pesanan semasa ialah "${formatStatusLabel(order.status, lang)}". Hubungi khidmat pelanggan kami jika anda memerlukan bantuan.`
                    : `This order is currently marked "${formatStatusLabel(order.status, lang)}". Contact customer service if you need assistance.`}
                </span>
                <a
                  href={cms.links.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center rounded-full border border-launch-orange px-4 text-[12px] font-semibold text-launch-orange hover:bg-studio-mist"
                >
                  {getCustomerSupportLabel(lang)}
                </a>
              </div>
            )}

            {/* Shipping & Courier Details */}
            <dl className="grid grid-cols-1 gap-4 rounded-[20px] border border-hairline-silver bg-gallery-white p-5 text-[14px] sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-[12px] font-medium text-slate">
                  {lang === "ms" ? "Destinasi" : "Destination"}
                </dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {`${order.shippingCity}, ${order.shippingState}`}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] font-medium text-slate">
                  {lang === "ms" ? "Kurier" : "Courier"}
                </dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {order.courierName ||
                    (lang === "ms" ? "Belum ditetapkan" : "Pending dispatch")}
                </dd>
                {order.shipment?.serviceName && (
                  <dd className="mt-0.5 text-[12px] text-slate">
                    {order.shipment.serviceName}
                  </dd>
                )}
              </div>
              <div>
                <dt className="text-[12px] font-medium text-slate">
                  {lang === "ms" ? "Nombor Tracking / AWB" : "Tracking / AWB Number"}
                </dt>
                <dd className="mt-0.5 flex flex-wrap items-center gap-2 font-mono font-semibold text-ink">
                  <span>
                    {order.trackingNumber ||
                      (lang === "ms" ? "Akan dikemas kini" : "Will update once booked")}
                  </span>
                  {order.trackingNumber && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(order.trackingNumber);
                          setCopiedAwb(true);
                          window.setTimeout(() => setCopiedAwb(false), 2500);
                        } catch {
                          setCopiedAwb(false);
                        }
                      }}
                      className="inline-flex min-h-[36px] items-center rounded-full border border-hairline-silver bg-studio-mist px-3 font-sans text-[11px] font-medium text-ink hover:bg-control-gray"
                    >
                      {copiedAwb
                        ? lang === "ms"
                          ? "Disalin"
                          : "Copied"
                        : lang === "ms"
                          ? "Salin"
                          : "Copy"}
                    </button>
                  )}
                </dd>
                {order.shipment?.trackingUrl && (
                  <dd className="mt-1">
                    <a
                      href={order.shipment.trackingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center text-[12px] font-medium text-apple-blue underline-offset-4 hover:underline"
                    >
                      {lang === "ms" ? "Semak di EasyTrack" : "View on EasyTrack"}
                    </a>
                  </dd>
                )}
              </div>
              <div>
                <dt className="text-[12px] font-medium text-slate">
                  {lang === "ms" ? "Status Penghantaran" : "Shipment Status"}
                </dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {order.shipment?.shipmentStatus
                    ? formatStatusLabel(order.shipment.shipmentStatus, lang)
                    : order.estimatedDelivery ||
                      (lang === "ms" ? "Bergantung kurier" : "Depends on courier")}
                </dd>
                {order.estimatedDelivery && (
                  <dd className="mt-0.5 text-[12px] text-slate">
                    {`${lang === "ms" ? "Anggaran" : "ETA"}: ${order.estimatedDelivery}`}
                  </dd>
                )}
              </div>
            </dl>

            {/* Courier Tracking History */}
            {order.shipment && (
              <div className="rounded-[20px] border border-hairline-silver bg-gallery-white p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-[15px] font-semibold text-ink">
                    {lang === "ms" ? "Sejarah Tracking Penghantaran" : "Shipment Tracking History"}
                  </h3>
                  {order.shipment.lastSyncedAt && (
                    <p className="text-[12px] text-slate">
                      {`${lang === "ms" ? "Dikemas kini" : "Updated"}: ${new Date(
                        order.shipment.lastSyncedAt
                      ).toLocaleString("en-MY")}`}
                    </p>
                  )}
                </div>

                {order.shipment.trackingEvents.length > 0 ? (
                  <ol className="mt-4 space-y-2.5 text-[13px]">
                    {order.shipment.trackingEvents.map((ev, idx) => (
                      <li
                        key={`${ev.eventDate}-${ev.eventTime}-${idx}`}
                        className="rounded-[14px] border border-hairline-silver bg-studio-mist px-4 py-3"
                      >
                        <p className="font-medium text-ink">{ev.status}</p>
                        <p className="mt-0.5 text-[12px] text-slate">
                          {[ev.eventDate, ev.eventTime, ev.location]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-3 text-[13px] text-slate">
                    {order.trackingNumber
                      ? lang === "ms"
                        ? "Nombor tracking telah dijana. Imbasan kurier akan dipaparkan di sini sebaik sahaja bungkusan dikutip atau diterima di pusat kurier."
                        : "Tracking number has been assigned. Courier scan events will appear here once the parcel is collected or scanned at the hub."
                      : lang === "ms"
                        ? "Bungkusan anda sedang disediakan untuk tempahan kurier."
                        : "Your parcel is being prepared for courier dispatch."}
                  </p>
                )}
              </div>
            )}

            {/* Items & Totals */}
            <div className="rounded-[20px] border border-hairline-silver bg-gallery-white p-5">
              <ul className="divide-y divide-hairline-silver text-[14px]">
                {order.items.map((item, idx) => (
                  <li key={`${item.nameEn}-${idx}`} className="flex justify-between gap-3 py-2.5">
                    <div>
                      <p className="font-medium text-ink">
                        {lang === "ms" ? item.nameMs : item.nameEn}
                      </p>
                      <p className="text-[12px] text-slate">
                        {`${item.quantity}x${
                          item.variantNameEn
                            ? ` (${lang === "ms" ? item.variantNameMs : item.variantNameEn})`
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
                  <span className="text-slate">{lang === "ms" ? "Subjumlah" : "Subtotal"}</span>
                  <span className="tabular-nums text-ink">{formatSenToMyr(order.subtotalSen)}</span>
                </div>
                {order.discountSen > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate">
                      {order.couponCode
                        ? lang === "ms"
                          ? `Kupon (${order.couponCode})`
                          : `Coupon (${order.couponCode})`
                        : lang === "ms"
                          ? "Diskaun"
                          : "Discount"}
                    </span>
                    <span className="tabular-nums text-launch-orange">
                      {`-${formatSenToMyr(order.discountSen)}`}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate">{lang === "ms" ? "Penghantaran" : "Shipping"}</span>
                  <span className="tabular-nums text-ink">{formatSenToMyr(order.shippingSen)}</span>
                </div>
                <div className="flex justify-between border-t border-hairline-silver pt-2 text-[16px] font-semibold">
                  <span className="text-ink">{lang === "ms" ? "Jumlah" : "Total"}</span>
                  <span className="tabular-nums text-ink">{formatSenToMyr(order.totalSen)}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
