"use client";

import { useCallback, useEffect, useState } from "react";
import type { AdminAnalyticsOverview } from "@/lib/orderStorage";
import { formatSenToMyr } from "@/lib/productEngine";
import { SectionCard } from "./AdminFieldPrimitives";

type DateRangeKey = "today" | "7d" | "30d" | "month" | "custom";

export function AdminAnalyticsSection({
  initialAnalytics,
}: {
  initialAnalytics?: AdminAnalyticsOverview;
}) {
  const [range, setRange] = useState<DateRangeKey>("30d");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [data, setData] = useState<AdminAnalyticsOverview | null>(
    initialAnalytics ?? null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (nextRange: DateRangeKey, from?: string, to?: string) => {
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams({ range: nextRange });
      if (nextRange === "custom") {
        if (from) sp.set("from", from);
        if (to) sp.set("to", to);
      }
      const res = await fetch(`/api/admin/analytics?${sp.toString()}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        ok?: boolean;
        analytics?: AdminAnalyticsOverview;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.analytics) {
        setError(json.error || "Unable to load analytics.");
        return;
      }
      setData(json.analytics);
    } catch {
      setError("Network error while loading analytics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!initialAnalytics) {
      void load("30d");
    }
  }, [initialAnalytics, load]);

  const kpis = data?.kpis;
  const maxTrendRev = Math.max(
    1,
    ...(data?.dailyTrends.map((d) => d.revenueSen) ?? [1])
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-hairline-silver bg-gallery-white p-4">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "today", label: "Today" },
              { id: "7d", label: "Last 7 Days" },
              { id: "30d", label: "Last 30 Days" },
              { id: "month", label: "This Month" },
              { id: "custom", label: "Custom" },
            ] as Array<{ id: DateRangeKey; label: string }>
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={range === r.id}
              onClick={() => {
                setRange(r.id);
                if (r.id !== "custom") void load(r.id);
              }}
              className={`min-h-[40px] rounded-full px-3.5 text-[13px] font-medium ${
                range === r.id
                  ? "bg-ink text-gallery-white"
                  : "border border-hairline-silver bg-studio-mist text-ink hover:bg-control-gray"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        {range === "custom" && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Start date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="min-h-[40px] rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px]"
            />
            <input
              type="date"
              aria-label="End date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="min-h-[40px] rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px]"
            />
            <button
              type="button"
              onClick={() => void load("custom", customFrom, customTo)}
              className="min-h-[40px] rounded-full bg-pricing-blue px-4 text-[13px] font-medium text-gallery-white"
            >
              Apply
            </button>
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="text-[13px] font-medium text-launch-orange">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[20px] border border-hairline-silver bg-gallery-white p-5">
          <p className="text-[12px] font-medium text-slate">Verified Revenue</p>
          <p className="mt-1.5 text-[24px] font-semibold tabular-nums text-ink">
            {loading || !kpis ? "..." : formatSenToMyr(kpis.totalRevenueSen)}
          </p>
        </div>
        <div className="rounded-[20px] border border-hairline-silver bg-gallery-white p-5">
          <p className="text-[12px] font-medium text-slate">Average Order Value</p>
          <p className="mt-1.5 text-[24px] font-semibold tabular-nums text-ink">
            {loading || !kpis ? "..." : formatSenToMyr(kpis.averageOrderValueSen)}
          </p>
        </div>
        <div className="rounded-[20px] border border-hairline-silver bg-gallery-white p-5">
          <p className="text-[12px] font-medium text-slate">Payment Success Rate</p>
          <p className="mt-1.5 text-[24px] font-semibold tabular-nums text-ink">
            {loading || !kpis ? "..." : `${kpis.paymentSuccessRatePct.toFixed(1)}%`}
          </p>
        </div>
        <div className="rounded-[20px] border border-hairline-silver bg-gallery-white p-5">
          <p className="text-[12px] font-medium text-slate">Orders (Paid / Total)</p>
          <p className="mt-1.5 text-[24px] font-semibold tabular-nums text-ink">
            {loading || !kpis ? "..." : `${kpis.paidOrders} / ${kpis.totalOrders}`}
          </p>
        </div>
      </div>

      <SectionCard
        title="Sales Trends"
        description="Daily order volume and verified Bayarcash revenue calculated strictly from Neon PostgreSQL records."
      >
        {!data || data.dailyTrends.length === 0 ? (
          <p className="text-[13px] text-slate">
            No order activity recorded in the selected date window.
          </p>
        ) : (
          <div className="space-y-3">
            {data.dailyTrends.map((row) => {
              const widthPct = Math.max(
                4,
                Math.round((row.revenueSen / maxTrendRev) * 100)
              );
              return (
                <div
                  key={row.day}
                  className="flex flex-col gap-1.5 text-[13px] sm:grid sm:grid-cols-[100px_1fr_auto] sm:items-center sm:gap-3"
                >
                  <span className="font-mono text-[12px] text-slate">{row.day}</span>
                  <div className="h-3 overflow-hidden rounded-full bg-studio-mist">
                    <div
                      style={{ width: `${row.revenueSen > 0 ? widthPct : 0}%` }}
                      className="h-full rounded-full bg-ink"
                    />
                  </div>
                  <span className="tabular-nums text-ink">
                    {`${formatSenToMyr(row.revenueSen)} (${row.paidOrders}/${row.orders})`}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Product Performance"
        description="Units sold and verified revenue per product across paid orders."
      >
        {!data || data.bestSellingProducts.length === 0 ? (
          <p className="text-[13px] text-slate">
            Product performance rows appear once verified paid orders exist in this range.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-hairline-silver text-[12px] font-semibold text-slate">
                  <th className="pb-2.5 pr-4">Product</th>
                  <th className="pb-2.5 pr-4">SKU</th>
                  <th className="pb-2.5 pr-4 text-right">Units Sold</th>
                  <th className="pb-2.5 text-right">Verified Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-silver">
                {data.bestSellingProducts.map((p) => (
                  <tr key={p.productId}>
                    <td className="py-3 pr-4 font-medium text-ink">{p.nameEn}</td>
                    <td className="py-3 pr-4 font-mono text-[12px] text-slate">{p.sku}</td>
                    <td className="py-3 pr-4 text-right tabular-nums text-ink">{p.unitsSold}</td>
                    <td className="py-3 text-right font-semibold tabular-nums text-ink">
                      {formatSenToMyr(p.revenueSen)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
