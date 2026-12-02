"use client";

import { useEffect, useMemo, useState } from "react";
import { APPROVED_BAYARCASH_CHANNELS } from "@/lib/bayarcashChannels";
import type { OrderLifecycleStatus, OrderRecord } from "@/lib/orderStorage";
import { formatSenToMyr } from "@/lib/productEngine";
import { ConfirmDialog, SectionCard } from "./AdminFieldPrimitives";

type SafeOrderRecord = Omit<OrderRecord, "accessToken">;
const ORDERS_PER_PAGE = 10;

function channelLabel(id: number | null): string {
  if (id === 1) return APPROVED_BAYARCASH_CHANNELS[1].nameEn;
  if (id === 5) return APPROVED_BAYARCASH_CHANNELS[5].nameEn;
  if (id === 6) return APPROVED_BAYARCASH_CHANNELS[6].nameEn;
  return "Bayarcash";
}

function paymentStatusClass(paymentStatus: string): string {
  if (paymentStatus === "paid") return "border-ink bg-ink text-gallery-white";
  if (
    paymentStatus === "failed" ||
    paymentStatus === "expired" ||
    paymentStatus === "cancelled" ||
    paymentStatus === "abandoned"
  ) {
    return "border-launch-orange bg-gallery-white text-launch-orange";
  }
  return "border-hairline-silver bg-studio-mist text-ink";
}

export function AdminOrdersSection({ canWrite = true }: { canWrite?: boolean }) {
  const [orders, setOrders] = useState<SafeOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingOrder, setUpdatingOrder] = useState<string | null>(null);
  const [pendingStatusAction, setPendingStatusAction] = useState<{
    orderNumber: string;
    nextStatus: OrderLifecycleStatus;
  } | null>(null);

  // Filters & pagination
  const [search, setSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [page, setPage] = useState(1);
  const [selectedOrderNumber, setSelectedOrderNumber] = useState<string | null>(null);
  const [courierInput, setCourierInput] = useState("");
  const [trackingInput, setTrackingInput] = useState("");
  const [etaInput, setEtaInput] = useState("");
  const [trackingNotice, setTrackingNotice] = useState<string | null>(null);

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

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== "all" && o.status !== orderStatusFilter) {
        return false;
      }
      if (paymentStatusFilter !== "all" && o.paymentStatus !== paymentStatusFilter) {
        return false;
      }
      if (dateFilter && !o.createdAt.startsWith(dateFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q) ||
        (o.paymentTransactionId || "").toLowerCase().includes(q)
      );
    });
  }, [orders, search, orderStatusFilter, paymentStatusFilter, dateFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / ORDERS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pagedOrders = filteredOrders.slice(
    (safePage - 1) * ORDERS_PER_PAGE,
    safePage * ORDERS_PER_PAGE
  );

  const selectedOrder =
    orders.find((o) => o.orderNumber === selectedOrderNumber) ?? null;

  useEffect(() => {
    if (!selectedOrder) return;
    setCourierInput(selectedOrder.courierName || "");
    setTrackingInput(selectedOrder.trackingNumber || "");
    setEtaInput(selectedOrder.estimatedDelivery || "");
    setTrackingNotice(null);
  }, [selectedOrder]);

  const saveTrackingOnly = async (orderNumber: string) => {
    setUpdatingOrder(orderNumber);
    setError(null);
    setTrackingNotice(null);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber,
          courierName: courierInput.trim(),
          trackingNumber: trackingInput.trim(),
          estimatedDelivery: etaInput.trim(),
        }),
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        order?: SafeOrderRecord;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.order) {
        setError(data.error || "Unable to save tracking details.");
        return;
      }
      setOrders((prev) =>
        prev.map((o) => (o.orderNumber === orderNumber ? data.order! : o))
      );
      setTrackingNotice("Tracking details saved to Neon PostgreSQL.");
    } catch {
      setError("Network error while saving tracking details.");
    } finally {
      setUpdatingOrder(null);
    }
  };

  const updateFulfillment = async (
    orderNumber: string,
    nextStatus: OrderLifecycleStatus
  ) => {
    setUpdatingOrder(orderNumber);
    setError(null);
    setTrackingNotice(null);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber,
          status: nextStatus,
          courierName: courierInput.trim(),
          trackingNumber: trackingInput.trim(),
          estimatedDelivery: etaInput.trim(),
        }),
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
    <div className="space-y-6">
      <SectionCard
        title="Orders"
        description="Search and filter Bayarcash orders, inspect customer/shipping/payment details, and manage fulfillment strictly for verified PAID orders."
        actions={
          <button
            type="button"
            onClick={() => void loadOrders()}
            disabled={loading}
            className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        }
      >
        {/* Filter Controls */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="search"
            aria-label="Search by order number or customer"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search order #, customer, or tx ID..."
            className="search-input-clean min-h-[42px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[13px] text-ink placeholder:text-slate"
          />

          <select
            aria-label="Filter by order status"
            value={orderStatusFilter}
            onChange={(e) => {
              setOrderStatusFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[42px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[13px] text-ink"
          >
            <option value="all">All Order Statuses</option>
            <option value="pending_payment">Pending Payment</option>
            <option value="paid">Paid</option>
            <option value="processing">Processing</option>
            <option value="shipped">Shipped</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
            <option value="expired">Expired</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select
            aria-label="Filter by payment status"
            value={paymentStatusFilter}
            onChange={(e) => {
              setPaymentStatusFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[42px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[13px] text-ink"
          >
            <option value="all">All Payment Statuses</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
            <option value="unpaid">Unpaid</option>
            <option value="failed">Failed</option>
            <option value="expired">Expired</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <input
            type="date"
            aria-label="Filter by order date"
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[42px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[13px] text-ink"
          />
        </div>

        {error && (
          <p role="alert" className="text-[13px] font-medium text-launch-orange">
            {error}
          </p>
        )}

        {loading ? (
          <p className="text-[13px] text-slate">Loading orders...</p>
        ) : pagedOrders.length === 0 ? (
          <div className="rounded-[18px] border border-hairline-silver bg-studio-mist p-6 text-center text-[13px] text-slate">
            No orders match the current filters.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto rounded-[16px] border border-hairline-silver">
              <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-hairline-silver bg-studio-mist text-[12px] font-semibold text-slate">
                    <th className="px-4 py-3">Order #</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Channel</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3">Order Status</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline-silver bg-gallery-white">
                  {pagedOrders.map((o) => (
                    <tr key={o.orderNumber} className="hover:bg-paper-frost">
                      <td className="px-4 py-3 font-semibold tabular-nums text-ink">
                        {o.orderNumber}
                      </td>
                      <td className="px-4 py-3 text-[12px] tabular-nums text-slate">
                        {new Date(o.createdAt).toLocaleString("en-MY")}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-ink">{o.customerName}</div>
                        <div className="text-[12px] text-slate">{o.customerEmail}</div>
                      </td>
                      <td className="px-4 py-3 text-slate">
                        {channelLabel(o.paymentChannel)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${paymentStatusClass(
                            o.paymentStatus
                          )}`}
                        >
                          {o.paymentStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 capitalize text-ink">
                        {o.status.replace("_", " ")}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                        {formatSenToMyr(o.totalSen)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedOrderNumber((prev) =>
                              prev === o.orderNumber ? null : o.orderNumber
                            )
                          }
                          className="min-h-[44px] rounded-full border border-hairline-silver px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist"
                        >
                          {selectedOrderNumber === o.orderNumber ? "Hide" : "Inspect"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[13px]">
                <span className="tabular-nums text-slate">
                  {`Page ${safePage} of ${totalPages} (${filteredOrders.length} orders)`}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="min-h-[44px] rounded-full border border-steel px-4 text-[12px] font-medium text-ink disabled:opacity-45"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="min-h-[44px] rounded-full border border-steel px-4 text-[12px] font-medium text-ink disabled:opacity-45"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </SectionCard>

      {/* Selected Order Inspector & Timeline */}
      {selectedOrder && (
        <SectionCard
          title={`Order ${selectedOrder.orderNumber}`}
          description={`Created ${new Date(selectedOrder.createdAt).toLocaleString("en-MY")} · ${channelLabel(selectedOrder.paymentChannel)}`}
          actions={
            <button
              type="button"
              onClick={() => setSelectedOrderNumber(null)}
              className="min-h-[40px] rounded-full border border-steel bg-gallery-white px-4 text-[12px] font-medium text-ink"
            >
              Close Inspector
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 text-[13px]">
            <div className="rounded-[18px] border border-hairline-silver bg-studio-mist p-4">
              <p className="text-[12px] font-semibold uppercase text-slate">
                Customer &amp; Shipping
              </p>
              <p className="mt-2 font-semibold text-ink">{selectedOrder.customerName}</p>
              <p className="text-slate">{selectedOrder.customerEmail}</p>
              <p className="tabular-nums text-slate">{selectedOrder.customerPhone}</p>
              <p className="mt-2 text-ink">
                {[
                  selectedOrder.shippingAddressLine1,
                  selectedOrder.shippingAddressLine2,
                  `${selectedOrder.shippingPostcode} ${selectedOrder.shippingCity}`,
                  selectedOrder.shippingState,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
              <p className="mt-1.5 text-[12px] text-slate">
                {`Method: ${selectedOrder.shippingMethodName || "Standard"}`}
              </p>
            </div>

            <div className="rounded-[18px] border border-hairline-silver bg-studio-mist p-4">
              <p className="text-[12px] font-semibold uppercase text-slate">
                Bayarcash Payment
              </p>
              <dl className="mt-2 space-y-1.5">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate">Status</dt>
                  <dd className="font-semibold capitalize text-ink">
                    {selectedOrder.paymentStatus}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate">Transaction ID</dt>
                  <dd className="font-mono text-[12px] text-ink">
                    {selectedOrder.paymentTransactionId || "-"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate">Subtotal</dt>
                  <dd className="tabular-nums text-ink">
                    {formatSenToMyr(selectedOrder.subtotalSen)}
                  </dd>
                </div>
                {selectedOrder.discountSen > 0 && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate">
                      {selectedOrder.couponCode
                        ? `Coupon (${selectedOrder.couponCode})`
                        : "Discount"}
                    </dt>
                    <dd className="tabular-nums text-launch-orange">
                      {`-${formatSenToMyr(selectedOrder.discountSen)}`}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <dt className="text-slate">Shipping</dt>
                  <dd className="tabular-nums text-ink">
                    {formatSenToMyr(selectedOrder.shippingSen)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-t border-hairline-silver pt-1.5 font-semibold">
                  <dt className="text-ink">Total</dt>
                  <dd className="tabular-nums text-ink">
                    {formatSenToMyr(selectedOrder.totalSen)}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-[18px] border border-hairline-silver bg-studio-mist p-4">
              <p className="text-[12px] font-semibold uppercase text-slate">
                Order Timeline
              </p>
              <ol className="mt-2 space-y-2 text-[12px]">
                <li className="text-ink">
                  <span className="font-semibold">Created:</span>{" "}
                  {new Date(selectedOrder.createdAt).toLocaleString("en-MY")}
                </li>
                {selectedOrder.paymentIntentId && (
                  <li className="text-ink">
                    <span className="font-semibold">Bayarcash Intent:</span>{" "}
                    <span className="font-mono">{selectedOrder.paymentIntentId}</span>
                  </li>
                )}
                {selectedOrder.paidAt && (
                  <li className="text-ink">
                    <span className="font-semibold">Verified Paid:</span>{" "}
                    {new Date(selectedOrder.paidAt).toLocaleString("en-MY")}
                  </li>
                )}
                {selectedOrder.paymentExpiresAt && !selectedOrder.paidAt && (
                  <li className="text-slate">
                    <span className="font-semibold">Payment Expiry:</span>{" "}
                    {new Date(selectedOrder.paymentExpiresAt).toLocaleString("en-MY")}
                  </li>
                )}
                <li className="text-slate">
                  <span className="font-semibold">Last Updated:</span>{" "}
                  {new Date(selectedOrder.updatedAt).toLocaleString("en-MY")}
                </li>
              </ol>
            </div>
          </div>

          <div className="rounded-[18px] border border-hairline-silver bg-gallery-white p-4">
            <p className="text-[12px] font-semibold uppercase text-slate">Line Items</p>
            <ul className="mt-2 divide-y divide-hairline-silver text-[13px]">
              {selectedOrder.items.map((item, idx) => {
                const customEntries = Object.entries(item.customOptions || {}).filter(
                  ([, val]) => typeof val === "string" && val.trim().length > 0
                );
                return (
                  <li
                    key={`${selectedOrder.orderNumber}-li-${idx}`}
                    className="flex justify-between gap-3 py-2.5"
                  >
                    <div>
                      <p className="font-medium text-ink">
                        {`${item.quantity}x ${item.nameEn}${
                          item.variantNameEn ? ` (${item.variantNameEn})` : ""
                        }`}
                      </p>
                      <p className="font-mono text-[11px] text-slate">{item.sku}</p>
                      {customEntries.length > 0 && (
                        <ul className="mt-1.5 space-y-0.5 rounded-[10px] border border-hairline-silver bg-studio-mist px-2.5 py-1.5 text-[12px] text-ink">
                          {customEntries.map(([k, val]) => (
                            <li key={k}>
                              <span className="font-semibold text-slate">{`${k}: `}</span>
                              <span>{val}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <span className="shrink-0 font-semibold tabular-nums text-ink">
                      {formatSenToMyr(item.lineTotalSen)}
                    </span>
                  </li>
                );
              })}
            </ul>
            {selectedOrder.customerNotes && selectedOrder.customerNotes.trim() && (
              <div className="mt-3 rounded-[12px] border border-hairline-silver bg-studio-mist p-3 text-[12px]">
                <p className="font-semibold uppercase text-slate">Customer Order Note</p>
                <p className="mt-1 whitespace-pre-wrap text-ink">
                  {selectedOrder.customerNotes}
                </p>
              </div>
            )}
          </div>

          {/* Courier & Tracking Number Editor (operations & super_admin only) */}
          {canWrite ? (
            <>
              <div className="rounded-[18px] border border-hairline-silver bg-studio-mist p-4 space-y-3">
                <p className="text-[12px] font-semibold uppercase text-slate">
                  Shipping Fulfillment &amp; Tracking
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label htmlFor="ord-courier" className="mb-1 block text-[12px] font-medium text-ink">
                      Courier Name
                    </label>
                    <input
                      id="ord-courier"
                      type="text"
                      value={courierInput}
                      onChange={(e) => setCourierInput(e.target.value)}
                      placeholder="J&T Express / PosLaju / Ninja Van"
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
                    />
                  </div>
                  <div>
                    <label htmlFor="ord-tracking" className="mb-1 block text-[12px] font-medium text-ink">
                      Tracking Number
                    </label>
                    <input
                      id="ord-tracking"
                      type="text"
                      value={trackingInput}
                      onChange={(e) => setTrackingInput(e.target.value)}
                      placeholder="MY1234567890"
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 font-mono text-[13px] text-ink"
                    />
                  </div>
                  <div>
                    <label htmlFor="ord-eta" className="mb-1 block text-[12px] font-medium text-ink">
                      Estimated Delivery
                    </label>
                    <input
                      id="ord-eta"
                      type="text"
                      value={etaInput}
                      onChange={(e) => setEtaInput(e.target.value)}
                      placeholder="2-4 working days"
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={updatingOrder === selectedOrder.orderNumber}
                    onClick={() => void saveTrackingOnly(selectedOrder.orderNumber)}
                    className="min-h-[44px] rounded-full border border-ink bg-gallery-white px-4 text-[12px] font-medium text-ink hover:bg-control-gray"
                  >
                    Save Tracking Info
                  </button>
                  {trackingNotice && (
                    <span role="status" className="text-[12px] font-medium text-ink">
                      {trackingNotice}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline-silver pt-4">
                <p className="text-[12px] text-slate">
                  {selectedOrder.paymentStatus === "paid"
                    ? "Payment verified by Bayarcash. Update fulfillment stage:"
                    : "Manual override to PAID is disabled. Order must be verified via Bayarcash."}
                </p>
                <div className="flex flex-wrap gap-2">
                  {selectedOrder.paymentStatus === "paid" &&
                    (["processing", "shipped", "completed", "refunded"] as OrderLifecycleStatus[]).map(
                      (nextSt) => (
                        <button
                          key={nextSt}
                          type="button"
                          disabled={
                            updatingOrder === selectedOrder.orderNumber ||
                            selectedOrder.status === nextSt
                          }
                          onClick={() =>
                            setPendingStatusAction({
                              orderNumber: selectedOrder.orderNumber,
                              nextStatus: nextSt,
                            })
                          }
                          className={`min-h-[44px] rounded-full px-4 text-[12px] font-medium capitalize ${
                            selectedOrder.status === nextSt
                              ? "bg-ink text-gallery-white"
                              : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist"
                          }`}
                        >
                          {nextSt}
                        </button>
                      )
                    )}
                  {selectedOrder.status !== "cancelled" &&
                    selectedOrder.status !== "completed" && (
                      <button
                        type="button"
                        disabled={updatingOrder === selectedOrder.orderNumber}
                        onClick={() =>
                          setPendingStatusAction({
                            orderNumber: selectedOrder.orderNumber,
                            nextStatus: "cancelled",
                          })
                        }
                        className="min-h-[44px] rounded-full border border-hairline-silver bg-gallery-white px-4 text-[12px] font-medium text-launch-orange hover:bg-studio-mist"
                      >
                        Cancel Order
                      </button>
                    )}
                </div>
              </div>
            </>
          ) : (
            <p className="border-t border-hairline-silver pt-4 text-[12px] text-slate">
              Read-only order access for your role. Fulfillment updates require Operations or Super Admin permission.
            </p>
          )}
        </SectionCard>
      )}

      <ConfirmDialog
        open={pendingStatusAction !== null}
        title={
          pendingStatusAction?.nextStatus === "cancelled"
            ? `Cancel order ${pendingStatusAction.orderNumber}?`
            : `Update order ${pendingStatusAction?.orderNumber ?? ""} to "${pendingStatusAction?.nextStatus ?? ""}"?`
        }
        description={
          pendingStatusAction?.nextStatus === "cancelled"
            ? "This marks the order as cancelled and records the change in the admin activity log."
            : pendingStatusAction?.nextStatus === "shipped"
              ? "This updates the order to shipped and triggers a shipping notification email if transactional email is configured."
              : "This updates the order fulfillment stage and records the action in the admin activity log."
        }
        confirmLabel={
          pendingStatusAction?.nextStatus === "cancelled"
            ? "Yes, Cancel Order"
            : "Confirm Status Update"
        }
        cancelLabel="Cancel"
        busy={updatingOrder !== null}
        onConfirm={() => {
          if (!pendingStatusAction) return;
          const action = pendingStatusAction;
          setPendingStatusAction(null);
          void updateFulfillment(action.orderNumber, action.nextStatus);
        }}
        onCancel={() => setPendingStatusAction(null)}
      />
    </div>
  );
}
