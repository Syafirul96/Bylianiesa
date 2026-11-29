"use client";

import { useEffect, useState } from "react";
import { APPROVED_BAYARCASH_CHANNELS } from "@/lib/bayarcashChannels";
import type { OrderLifecycleStatus, OrderRecord } from "@/lib/orderStorage";
import { formatSenToMyr } from "@/lib/productEngine";
import { SectionCard } from "./AdminFieldPrimitives";

type SafeOrderRecord = Omit<OrderRecord, "accessToken">;

function channelLabel(id: number | null): string {
  if (id === 1) return APPROVED_BAYARCASH_CHANNELS[1].nameEn;
  if (id === 5) return APPROVED_BAYARCASH_CHANNELS[5].nameEn;
  if (id === 6) return APPROVED_BAYARCASH_CHANNELS[6].nameEn;
  return "Bayarcash";
}

function statusPillClasses(paymentStatus: string): string {
  if (paymentStatus === "paid") {
    return "border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]";
  }
  if (paymentStatus === "failed" || paymentStatus === "cancelled" || paymentStatus === "abandoned") {
    return "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]";
  }
  return "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]";
}

export function AdminOrdersSection() {
  const [orders, setOrders] = useState<SafeOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingOrder, setUpdatingOrder] = useState<string | null>(null);

  const loadOrders = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/orders", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        orders?: SafeOrderRecord[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to load orders.");
        return;
      }
      setOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch {
      setError("Network error while loading orders.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOrders();
  }, []);

  const updateFulfillment = async (
    orderNumber: string,
    nextStatus: OrderLifecycleStatus
  ) => {
    setUpdatingOrder(orderNumber);
    setError(null);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, status: nextStatus }),
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        order?: SafeOrderRecord;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.order) {
        setError(data.error || "Unable to update order status.");
        return;
      }
      setOrders((prev) =>
        prev.map((o) => (o.orderNumber === orderNumber ? data.order! : o))
      );
    } catch {
      setError("Network error while updating order.");
    } finally {
      setUpdatingOrder(null);
    }
  };

  return (
    <SectionCard
      title="Bayarcash Orders & Fulfillment"
      description="Monitor website orders created via Bayarcash checkout. Orders transition to PAID automatically only after verified Bayarcash callbacks or transaction verification."
      actions={
        <button
          type="button"
          onClick={() => void loadOrders()}
          disabled={loading}
          className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist"
        >
          {loading ? "Refreshing..." : "Refresh Orders"}
        </button>
      }
    >
      {error && (
        <div
          role="alert"
          className="rounded-[14px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] font-medium text-[#991B1B]"
        >
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-[14px] text-slate">Loading orders from Neon PostgreSQL...</p>
      ) : orders.length === 0 ? (
        <div className="rounded-[18px] border border-hairline-silver bg-studio-mist p-6 text-center">
          <p className="text-[16px] font-semibold text-ink">No online orders yet</p>
          <p className="mt-1 text-[13px] text-slate">
            Orders placed through Bayarcash checkout will appear here with verified transaction IDs and delivery addresses.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <article
              key={order.orderNumber}
              className="rounded-[20px] border border-hairline-silver bg-studio-mist p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[16px] font-semibold tabular-nums text-ink">
                      {order.orderNumber}
                    </h3>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${statusPillClasses(
                        order.paymentStatus
                      )}`}
                    >
                      {`Payment: ${order.paymentStatus}`}
                    </span>
                    <span className="rounded-full border border-hairline-silver bg-gallery-white px-2.5 py-0.5 text-[11px] font-medium text-ink">
                      {`Order: ${order.status}`}
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] text-slate">
                    {`${channelLabel(order.paymentChannel)}${
                      order.paymentTransactionId
                        ? ` · Tx: ${order.paymentTransactionId}`
                        : ""
                    } · ${new Date(order.createdAt).toLocaleString("en-MY")}`}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-[18px] font-semibold tabular-nums text-ink">
                    {formatSenToMyr(order.totalSen)}
                  </p>
                  <p className="text-[12px] tabular-nums text-slate">
                    {`Subtotal ${formatSenToMyr(order.subtotalSen)} + Ship ${formatSenToMyr(order.shippingSen)}`}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 border-t border-hairline-silver pt-3 text-[13px] md:grid-cols-2">
                <div>
                  <p className="font-semibold text-ink">Customer &amp; Delivery</p>
                  <p className="mt-1 text-ink">{order.customerName}</p>
                  <p className="text-slate">{`${order.customerEmail} · ${order.customerPhone}`}</p>
                  <p className="mt-1 text-slate">
                    {[
                      order.shippingAddressLine1,
                      order.shippingAddressLine2,
                      `${order.shippingPostcode} ${order.shippingCity}`,
                      order.shippingState,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                  {order.customerNotes && (
                    <p className="mt-1 text-ink">{`Notes: ${order.customerNotes}`}</p>
                  )}
                </div>

                <div>
                  <p className="font-semibold text-ink">Items</p>
                  <ul className="mt-1 space-y-1">
                    {order.items.map((item, idx) => (
                      <li key={`${order.orderNumber}-item-${idx}`} className="flex justify-between gap-2">
                        <span className="text-ink">
                          {`${item.quantity}x ${item.nameEn}${
                            item.variantNameEn ? ` (${item.variantNameEn})` : ""
                          }`}
                        </span>
                        <span className="shrink-0 tabular-nums text-slate">
                          {formatSenToMyr(item.lineTotalSen)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline-silver pt-3">
                <span className="text-[12px] text-slate">
                  {order.paymentStatus === "paid"
                    ? "Verified PAID via Bayarcash. Update fulfillment status:"
                    : "Awaiting verified Bayarcash payment before fulfillment."}
                </span>

                <div className="flex flex-wrap gap-2">
                  {order.paymentStatus === "paid" && (
                    <>
                      {(["processing", "shipped", "completed"] as OrderLifecycleStatus[]).map(
                        (nextSt) => (
                          <button
                            key={nextSt}
                            type="button"
                            disabled={
                              updatingOrder === order.orderNumber ||
                              order.status === nextSt
                            }
                            onClick={() =>
                              void updateFulfillment(order.orderNumber, nextSt)
                            }
                            className={`min-h-[40px] rounded-full px-3.5 text-[12px] font-medium capitalize transition-colors ${
                              order.status === nextSt
                                ? "bg-ink text-gallery-white"
                                : "border border-steel bg-gallery-white text-ink hover:bg-control-gray/70"
                            }`}
                          >
                            {nextSt}
                          </button>
                        )
                      )}
                    </>
                  )}
                  {order.status !== "cancelled" && order.status !== "completed" && (
                    <button
                      type="button"
                      disabled={updatingOrder === order.orderNumber}
                      onClick={() =>
                        void updateFulfillment(order.orderNumber, "cancelled")
                      }
                      className="min-h-[40px] rounded-full border border-hairline-silver bg-gallery-white px-3.5 text-[12px] font-medium text-launch-orange hover:bg-studio-mist"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </SectionCard>
  );
}
