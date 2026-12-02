"use client";

import { useCallback, useEffect, useState } from "react";
import { formatSenToMyr } from "@/lib/productEngine";
import { SectionCard } from "./AdminFieldPrimitives";

export type AdminReportType =
  | "sales"
  | "orders"
  | "inventory"
  | "payments"
  | "shipping";

interface ReportPayload {
  ok?: boolean;
  reportType?: AdminReportType;
  bounds?: { fromDate: string; toDate: string };
  summary?: {
    totalOrders: number;
    paidOrders: number;
    grossSubtotalSen: number;
    discountSen: number;
    shippingSen: number;
    netRevenueSen: number;
  };
  count?: number;
  rows?: Array<Record<string, unknown>>;
  error?: string;
}

const REPORT_TABS: Array<{ id: AdminReportType; label: string }> = [
  { id: "sales", label: "Sales" },
  { id: "orders", label: "Orders" },
  { id: "inventory", label: "Inventory" },
  { id: "payments", label: "Payments" },
  { id: "shipping", label: "Shipping" },
];

export function AdminReportsSection({
  initialType = "sales",
}: {
  initialType?: AdminReportType;
}) {
  const [reportType, setReportType] = useState<AdminReportType>(initialType);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [data, setData] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setReportType(initialType);
  }, [initialType]);

  const loadReport = useCallback(
    async (type: AdminReportType, from: string, to: string) => {
      setLoading(true);
      setError(null);
      try {
        const sp = new URLSearchParams({ type });
        if (from) sp.set("from", from);
        if (to) sp.set("to", to);
        const res = await fetch(`/api/admin/reports?${sp.toString()}`, {
          cache: "no-store",
        });
        const json = (await res.json()) as ReportPayload;
        if (!res.ok || !json.ok) {
          setError(json.error || "Unable to load report.");
          return;
        }
        setData(json);
        if (!from && json.bounds?.fromDate) setFromDate(json.bounds.fromDate);
        if (!to && json.bounds?.toDate) setToDate(json.bounds.toDate);
      } catch {
        setError("Network error while generating report.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadReport(reportType, fromDate, toDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportType]);

  const csvUrl = (() => {
    const sp = new URLSearchParams({ type: reportType, format: "csv" });
    if (fromDate) sp.set("from", fromDate);
    if (toDate) sp.set("to", toDate);
    return `/api/admin/reports?${sp.toString()}`;
  })();

  const rows = data?.rows ?? [];

  return (
    <div className="space-y-6">
      <SectionCard
        title="Business Reports & CSV Export"
        description="Server-aggregated Neon PostgreSQL reports calculated in Malaysia Time (UTC+8). Export sanitized CSV files for accounting and operations."
        actions={
          <a
            href={csvUrl}
            download
            className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-4 text-[13px] font-medium text-gallery-white hover:bg-apple-blue transition-colors"
          >
            Export CSV
          </a>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Report type"
            className="flex flex-wrap gap-1.5"
          >
            {REPORT_TABS.map((tab, idx) => (
              <button
                key={tab.id}
                id={`report-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={reportType === tab.id}
                tabIndex={reportType === tab.id ? 0 : -1}
                onKeyDown={(e) => {
                  let next = idx;
                  if (e.key === "ArrowRight") next = (idx + 1) % REPORT_TABS.length;
                  else if (e.key === "ArrowLeft")
                    next = (idx - 1 + REPORT_TABS.length) % REPORT_TABS.length;
                  else return;
                  e.preventDefault();
                  const nextId = REPORT_TABS[next].id;
                  setReportType(nextId);
                  document.getElementById(`report-tab-${nextId}`)?.focus();
                }}
                onClick={() => setReportType(tab.id)}
                className={`min-h-[44px] rounded-full px-4 text-[13px] font-medium transition-colors ${
                  reportType === tab.id
                    ? "bg-ink text-gallery-white"
                    : "border border-hairline-silver bg-studio-mist text-ink hover:bg-control-gray"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {reportType !== "inventory" && (
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="rep-from" className="text-[12px] text-slate">
                From
              </label>
              <input
                id="rep-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="min-h-[44px] rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
              />
              <label htmlFor="rep-to" className="text-[12px] text-slate">
                To
              </label>
              <input
                id="rep-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="min-h-[44px] rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
              />
              <button
                type="button"
                disabled={loading}
                onClick={() => void loadReport(reportType, fromDate, toDate)}
                className="min-h-[44px] rounded-full border border-ink bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist"
              >
                Apply Filter
              </button>
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="text-[13px] font-medium text-launch-orange">
            {error}
          </p>
        )}

        {reportType === "sales" && data?.summary && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {[
              { label: "Verified Net Revenue", value: formatSenToMyr(data.summary.netRevenueSen) },
              { label: "Gross Subtotal", value: formatSenToMyr(data.summary.grossSubtotalSen) },
              { label: "Discounts Given", value: formatSenToMyr(data.summary.discountSen) },
              { label: "Shipping Collected", value: formatSenToMyr(data.summary.shippingSen) },
              {
                label: "Paid / Total Orders",
                value: `${data.summary.paidOrders} / ${data.summary.totalOrders}`,
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-[18px] border border-hairline-silver bg-studio-mist p-3.5"
              >
                <p className="text-[11px] font-medium text-slate">{card.label}</p>
                <p className="mt-1 text-[18px] font-semibold tabular-nums text-ink">
                  {card.value}
                </p>
              </div>
            ))}
          </div>
        )}

        {loading ? (
          <div role="status" aria-busy="true" className="space-y-2.5">
            <span className="sr-only">Loading report data...</span>
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-11 rounded-[12px] bg-studio-mist animate-pulse"
              />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-[18px] border border-hairline-silver bg-studio-mist p-8 text-center">
            <p className="text-[14px] font-semibold text-ink">
              No records found for this report range
            </p>
            <p className="mt-1 text-[13px] text-slate">
              Adjust the start or end date above to inspect a wider period.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-[18px] border border-hairline-silver">
            <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
              <thead className="bg-studio-mist text-[12px] font-semibold text-slate">
                {reportType === "sales" && (
                  <tr className="border-b border-hairline-silver">
                    <th className="px-4 py-3">Date (MYT)</th>
                    <th className="px-4 py-3 text-right">Orders</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3 text-right">Discount</th>
                    <th className="px-4 py-3 text-right">Shipping</th>
                    <th className="px-4 py-3 text-right">Net Revenue</th>
                  </tr>
                )}
                {reportType === "orders" && (
                  <tr className="border-b border-hairline-silver">
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3">State</th>
                    <th className="px-4 py-3">Courier / Tracking</th>
                    <th className="px-4 py-3 text-right">Total</th>
                  </tr>
                )}
                {reportType === "inventory" && (
                  <tr className="border-b border-hairline-silver">
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Stock</th>
                    <th className="px-4 py-3 text-right">Threshold</th>
                    <th className="px-4 py-3">Stock State</th>
                  </tr>
                )}
                {reportType === "payments" && (
                  <tr className="border-b border-hairline-silver">
                    <th className="px-4 py-3">Transaction ID</th>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Verification</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Timestamp</th>
                  </tr>
                )}
                {reportType === "shipping" && (
                  <tr className="border-b border-hairline-silver">
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Courier / Service</th>
                    <th className="px-4 py-3">AWB</th>
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Cost</th>
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-hairline-silver bg-gallery-white">
                {rows.map((r, idx) => {
                  if (reportType === "sales") {
                    return (
                      <tr key={String(r.day ?? idx)}>
                        <td className="px-4 py-3 font-mono text-[12px] text-ink">{String(r.day || "")}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-ink">{Number(r.totalOrders || 0)}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-ink">{Number(r.paidOrders || 0)}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate">
                          {formatSenToMyr(Number(r.discountSen || 0))}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate">
                          {formatSenToMyr(Number(r.shippingSen || 0))}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                          {formatSenToMyr(Number(r.netRevenueSen || 0))}
                        </td>
                      </tr>
                    );
                  }
                  if (reportType === "orders") {
                    return (
                      <tr key={String(r.orderNumber ?? idx)}>
                        <td className="px-4 py-3 font-mono text-[12px] font-medium text-ink">{String(r.orderNumber || "")}</td>
                        <td className="px-4 py-3 capitalize text-ink">{String(r.status || "").replace(/_/g, " ")}</td>
                        <td className="px-4 py-3 capitalize text-slate">{String(r.paymentStatus || "")}</td>
                        <td className="px-4 py-3 text-slate">{String(r.shippingState || "")}</td>
                        <td className="px-4 py-3 font-mono text-[12px] text-slate">
                          {[r.courierName, r.trackingNumber].filter(Boolean).join(" / ") || "-"}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                          {formatSenToMyr(Number(r.totalSen || 0))}
                        </td>
                      </tr>
                    );
                  }
                  if (reportType === "inventory") {
                    const state = String(r.stockState || "healthy");
                    return (
                      <tr key={String(r.productId ?? idx)}>
                        <td className="px-4 py-3 font-mono text-[12px] text-slate">{String(r.sku || "")}</td>
                        <td className="px-4 py-3 font-medium text-ink">{String(r.nameEn || "")}</td>
                        <td className="px-4 py-3 capitalize text-slate">{String(r.status || "")}</td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                          {Number(r.effectiveStock || 0)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate">
                          {Number(r.lowStockThreshold || 0)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`text-[12px] font-semibold ${
                              state === "healthy" ? "text-ink" : "text-launch-orange"
                            }`}
                          >
                            {state.replace(/_/g, " ")}
                          </span>
                        </td>
                      </tr>
                    );
                  }
                  if (reportType === "payments") {
                    return (
                      <tr key={`${String(r.transactionId ?? idx)}-${idx}`}>
                        <td className="px-4 py-3 font-mono text-[12px] text-ink">{String(r.transactionId || "")}</td>
                        <td className="px-4 py-3 font-mono text-[12px] text-slate">{String(r.orderNumber || "")}</td>
                        <td className="px-4 py-3 text-ink">
                          {`${String(r.statusCode ?? "")} (${String(r.statusDescription || "-")})`}
                        </td>
                        <td className="px-4 py-3 text-[12px] text-slate">
                          {[
                            r.verifiedChecksum ? "HMAC" : null,
                            r.verifiedViaApi ? "API" : null,
                          ]
                            .filter(Boolean)
                            .join(" + ") || "Unverified"}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                          {formatSenToMyr(Number(r.amountSen || 0))}
                        </td>
                        <td className="px-4 py-3 text-[12px] tabular-nums text-slate">
                          {r.createdAt ? new Date(String(r.createdAt)).toLocaleString("en-MY") : "-"}
                        </td>
                      </tr>
                    );
                  }
                  return (
                    <tr key={`${String(r.orderNumber ?? idx)}-${idx}`}>
                      <td className="px-4 py-3 font-mono text-[12px] text-ink">{String(r.orderNumber || "")}</td>
                      <td className="px-4 py-3 text-ink">
                        {[r.courierName, r.serviceName].filter(Boolean).join(" / ") || "-"}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-slate">
                        {String(r.awbNumber || "-")}
                      </td>
                      <td className="px-4 py-3 capitalize text-slate">{String(r.fulfilmentMode || "-")}</td>
                      <td className="px-4 py-3 capitalize text-ink">
                        {String(r.shipmentStatus || "-").replace(/_/g, " ")}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                        {formatSenToMyr(Number(r.shipmentPriceSen || 0))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
