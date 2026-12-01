"use client";

import { useCallback, useEffect, useState } from "react";
import type { AdminRole } from "@/lib/adminRbac";
import { roleHasPermission } from "@/lib/adminRbac";
import type { CmsContent, CmsStorageStatus } from "@/lib/cmsTypes";
import type { AdminAnalyticsOverview } from "@/lib/orderStorage";
import {
  formatSenToMyr,
  isProductLowStockForAdmin,
  isProductOutOfStockForAdmin,
} from "@/lib/productEngine";
import type { AdminSectionId } from "./adminLabels";

type DateRangeKey = "today" | "7d" | "30d" | "month" | "custom";

export function AdminOverviewSection({
  role,
  draft,
  storage,
  initialAnalytics,
  onNavigate,
}: {
  role: AdminRole;
  draft: CmsContent;
  storage: CmsStorageStatus;
  initialAnalytics?: AdminAnalyticsOverview;
  onNavigate: (section: AdminSectionId) => void;
}) {
  const canReadAnalytics = roleHasPermission(role, "analytics:read");
  const canInventory = roleHasPermission(role, "inventory:write");
  const canOrders = roleHasPermission(role, "orders:read");
  const canProducts = roleHasPermission(role, "products:write");
  const canTransactions = roleHasPermission(role, "transactions:read");
  const [range, setRange] = useState<DateRangeKey>("30d");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [analytics, setAnalytics] = useState<AdminAnalyticsOverview | null>(
    initialAnalytics ?? null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAnalytics = useCallback(
    async (nextRange: DateRangeKey, from?: string, to?: string) => {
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
        const data = (await res.json()) as {
          ok?: boolean;
          analytics?: AdminAnalyticsOverview;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.analytics) {
          setError(data.error || "Unable to load overview data.");
          return;
        }
        setAnalytics(data.analytics);
      } catch {
        setError("Network error while loading overview metrics.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (canReadAnalytics && !initialAnalytics) {
      void fetchAnalytics("30d");
    }
  }, [canReadAnalytics, initialAnalytics, fetchAnalytics]);

  const handleRangeSelect = (next: DateRangeKey) => {
    if (!canReadAnalytics) return;
    setRange(next);
    if (next !== "custom") {
      void fetchAnalytics(next);
    }
  };

  const activeProducts = draft.products.filter(
    (p) => p.status === "active" && !p.archivedAt
  ).length;
  const lowStockCount = draft.products.filter((p) =>
    isProductLowStockForAdmin(p)
  ).length;
  const outOfStockCount = draft.products.filter((p) =>
    isProductOutOfStockForAdmin(p)
  ).length;

  const kpis = analytics?.kpis ?? {
    totalRevenueSen: 0,
    totalOrders: 0,
    pendingOrders: 0,
    paidOrders: 0,
    failedPayments: 0,
    expiredPayments: 0,
    totalCustomers: 0,
    averageOrderValueSen: 0,
    paymentSuccessRatePct: 0,
  };

  return (
    <div className="space-y-6">
      {/* Date Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-hairline-silver bg-gallery-white p-4">
        <div
          role="group"
          aria-label="Dashboard date range"
          className="flex flex-wrap gap-1.5"
        >
          {(
            [
              { id: "today", label: "Today" },
              { id: "7d", label: "Last 7 Days" },
              { id: "30d", label: "Last 30 Days" },
              { id: "month", label: "This Month" },
              { id: "custom", label: "Custom Range" },
            ] as Array<{ id: DateRangeKey; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={range === item.id}
              onClick={() => handleRangeSelect(item.id)}
              className={`min-h-[40px] rounded-full px-3.5 text-[13px] font-medium transition-colors ${
                range === item.id
                  ? "bg-ink text-gallery-white"
                  : "border border-hairline-silver bg-studio-mist text-ink hover:bg-control-gray"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {range === "custom" && (
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="dash-from" className="sr-only">
              Start date
            </label>
            <input
              id="dash-from"
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="min-h-[40px] rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
            />
            <span className="text-[12px] text-slate">to</span>
            <label htmlFor="dash-to" className="sr-only">
              End date
            </label>
            <input
              id="dash-to"
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="min-h-[40px] rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
            />
            <button
              type="button"
              onClick={() => void fetchAnalytics("custom", customFrom, customTo)}
              className="min-h-[40px] rounded-full bg-pricing-blue px-4 text-[13px] font-medium text-gallery-white hover:bg-apple-blue"
            >
              Apply
            </button>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[16px] border border-launch-orange bg-gallery-white px-4 py-3 text-[13px] font-medium text-launch-orange"
        >
          {error}
        </div>
      )}

      {/* Compact, Restrained Real-Data KPI Row (DESIGN.md flat hairline grid) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <div className="rounded-[20px] border border-hairline-silver bg-gallery-white p-4">
          <p className="text-[12px] font-medium text-slate">Total Revenue</p>
          <p className="mt-1.5 text-[22px] font-semibold tracking-[-0.02em] tabular-nums text-ink">
            {loading ? "..." : formatSenToMyr(kpis.totalRevenueSen)}
          </p>
        </div>

        <div className="rounded-[20px] border border-hairline-silver bg-gallery-white p-4">
          <p className="text-[12px] font-medium text-slate">Total Orders</p>
          <p className="mt-1.5 text-[22px] font-semibold tracking-[-0.02em] tabular-nums text-ink">
            {loading ? "..." : kpis.totalOrders}
          </p>
        </div>

        <div className="rounded-[20px] border border-hairline-silver bg-gallery-white p-4">
          <p className="text-[12px] font-medium text-slate">Paid Orders</p>
          <p className="mt-1.5 text-[22px] font-semibold tracking-[-0.02em] tabular-nums text-ink">
            {loading ? "..." : kpis.paidOrders}
          </p>
        </div>

        <div className="rounded-[20px] border border-hairline-silver bg-gallery-white p-4">
          <p className="text-[12px] font-medium text-slate">Pending Orders</p>
          <p className="mt-1.5 text-[22px] font-semibold tracking-[-0.02em] tabular-nums text-ink">
            {loading ? "..." : kpis.pendingOrders}
          </p>
        </div>

        <div className="rounded-[20px] border border-hairline-silver bg-gallery-white p-4">
          <p className="text-[12px] font-medium text-slate">Failed / Expired</p>
          <p className="mt-1.5 text-[22px] font-semibold tracking-[-0.02em] tabular-nums text-launch-orange">
            {loading ? "..." : kpis.failedPayments + kpis.expiredPayments}
          </p>
        </div>

        <div className="rounded-[20px] border border-hairline-silver bg-gallery-white p-4">
          <p className="text-[12px] font-medium text-slate">Total Customers</p>
          <p className="mt-1.5 text-[22px] font-semibold tracking-[-0.02em] tabular-nums text-ink">
            {loading ? "..." : kpis.totalCustomers}
          </p>
        </div>
      </div>

      {/* Catalog & Cloud Health Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-hairline-silver bg-studio-mist px-5 py-3.5 text-[13px]">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <span className="text-ink">
            <strong className="font-semibold tabular-nums">{activeProducts}</strong> active products
          </span>
          <span className={lowStockCount > 0 ? "font-medium text-launch-orange" : "text-slate"}>
            <strong className="tabular-nums">{lowStockCount}</strong> low stock
          </span>
          <span className={outOfStockCount > 0 ? "font-medium text-launch-orange" : "text-slate"}>
            <strong className="tabular-nums">{outOfStockCount}</strong> out of stock
          </span>
          <span className="text-slate">
            {`Storage: ${storage.neon.connected ? "Neon OK" : "Neon Check"} · ${
              storage.upstash.connected ? "Upstash OK" : "Upstash Fallback"
            }`}
          </span>
        </div>
        <div className="flex flex-wrap gap-3">
          {canInventory && (
            <button
              type="button"
              onClick={() => onNavigate("inventory")}
              className="inline-flex min-h-[44px] items-center text-[13px] font-medium text-apple-blue hover:underline"
            >
              Manage Inventory
            </button>
          )}
          {canReadAnalytics && (
            <button
              type="button"
              onClick={() => onNavigate("analytics")}
              className="inline-flex min-h-[44px] items-center text-[13px] font-medium text-apple-blue hover:underline"
            >
              View Analytics
            </button>
          )}
        </div>
      </div>

      {/* Recent Orders & Best-Selling Products */}
      {canReadAnalytics && (
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-[24px] border border-hairline-silver bg-gallery-white p-5 xl:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[17px] font-semibold text-ink">Recent Orders</h2>
            {canOrders && (
              <button
                type="button"
                onClick={() => onNavigate("orders")}
                className="inline-flex min-h-[44px] items-center text-[13px] font-medium text-apple-blue hover:underline"
              >
                All orders
              </button>
            )}
          </div>

          {!analytics || analytics.recentOrders.length === 0 ? (
            <p className="mt-4 text-[13px] text-slate">
              No orders recorded in this date range yet.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-hairline-silver text-[12px] font-semibold text-slate">
                    <th className="pb-2.5 pr-3">Order</th>
                    <th className="pb-2.5 pr-3">Customer</th>
                    <th className="pb-2.5 pr-3">Payment</th>
                    <th className="pb-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline-silver">
                  {analytics.recentOrders.map((ord) => (
                    <tr key={ord.orderNumber}>
                      <td className="py-2.5 pr-3 font-medium tabular-nums text-ink">
                        {ord.orderNumber}
                      </td>
                      <td className="py-2.5 pr-3 text-slate">{ord.customerName}</td>
                      <td className="py-2.5 pr-3 capitalize text-ink">
                        {ord.paymentStatus}
                      </td>
                      <td className="py-2.5 text-right font-semibold tabular-nums text-ink">
                        {formatSenToMyr(ord.totalSen)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-[24px] border border-hairline-silver bg-gallery-white p-5 xl:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[17px] font-semibold text-ink">Best-Selling Products</h2>
            {canProducts && (
              <button
                type="button"
                onClick={() => onNavigate("products")}
                className="inline-flex min-h-[44px] items-center text-[13px] font-medium text-apple-blue hover:underline"
              >
                Manage products
              </button>
            )}
          </div>

          {!analytics || analytics.bestSellingProducts.length === 0 ? (
            <p className="mt-4 text-[13px] text-slate">
              Best-selling rankings populate automatically from verified PAID orders.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-hairline-silver text-[13px]">
              {analytics.bestSellingProducts.map((prod) => (
                <li
                  key={prod.productId}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{prod.nameEn}</p>
                    <p className="text-[12px] tabular-nums text-slate">
                      {`${prod.sku} · ${prod.unitsSold} sold`}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums text-ink">
                    {formatSenToMyr(prod.revenueSen)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      )}

      {/* Recent Bayarcash Transactions */}
      {canTransactions && (
      <section className="rounded-[24px] border border-hairline-silver bg-gallery-white p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[17px] font-semibold text-ink">
            Recent Bayarcash Transactions
          </h2>
          <button
            type="button"
            onClick={() => onNavigate("transactions")}
            className="inline-flex min-h-[44px] items-center text-[13px] font-medium text-apple-blue hover:underline"
          >
            All transactions
          </button>
        </div>

        {!analytics || analytics.recentTransactions.length === 0 ? (
          <p className="mt-4 text-[13px] text-slate">
            No Bayarcash transactions recorded in this date range yet.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-hairline-silver text-[12px] font-semibold text-slate">
                  <th className="pb-2.5 pr-3">Transaction ID</th>
                  <th className="pb-2.5 pr-3">Order</th>
                  <th className="pb-2.5 pr-3">Customer</th>
                  <th className="pb-2.5 pr-3">Status</th>
                  <th className="pb-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-silver">
                {analytics.recentTransactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2.5 pr-3 font-mono text-[12px] text-ink">
                      {tx.transactionId}
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums text-ink">
                      {tx.orderNumber}
                    </td>
                    <td className="py-2.5 pr-3 text-slate">{tx.customerName}</td>
                    <td className="py-2.5 pr-3 capitalize text-ink">
                      {tx.mappedStatus}
                    </td>
                    <td className="py-2.5 text-right font-semibold tabular-nums text-ink">
                      {formatSenToMyr(tx.amountSen)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}
    </div>
  );
}
