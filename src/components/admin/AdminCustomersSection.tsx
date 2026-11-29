"use client";

import { useCallback, useEffect, useState } from "react";
import type { AdminCustomerSummary } from "@/lib/orderStorage";
import { formatSenToMyr } from "@/lib/productEngine";
import { SectionCard } from "./AdminFieldPrimitives";

export function AdminCustomersSection() {
  const [query, setQuery] = useState("");
  const [customers, setCustomers] = useState<AdminCustomerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCustomers = useCallback(async (q: string) => {
    setLoading(true);
    setError(null);
    try {
      const sp = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
      const res = await fetch(`/api/admin/customers${sp}`, { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        customers?: AdminCustomerSummary[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to load customers.");
        return;
      }
      setCustomers(Array.isArray(data.customers) ? data.customers : []);
    } catch {
      setError("Network error while loading customers.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCustomers(query);
  }, [query, loadCustomers]);

  return (
    <SectionCard
      title="Customer Directory"
      description="Role-protected customer profiles aggregated strictly from verified Neon PostgreSQL order records."
      actions={
        <input
          type="search"
          aria-label="Search customers"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, email, phone, or state..."
          className="search-input-clean min-h-[42px] w-full rounded-full border border-steel bg-gallery-white px-4 text-[13px] text-ink placeholder:text-slate sm:w-72"
        />
      }
    >
      {error && (
        <p role="alert" className="text-[13px] font-medium text-launch-orange">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-[13px] text-slate">Loading customer records...</p>
      ) : customers.length === 0 ? (
        <div className="rounded-[18px] border border-hairline-silver bg-studio-mist p-6 text-center text-[13px] text-slate">
          No customer order records found.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[16px] border border-hairline-silver">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-hairline-silver bg-studio-mist text-[12px] font-semibold text-slate">
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3 text-right">Orders (Paid)</th>
                <th className="px-4 py-3 text-right">Total Spent</th>
                <th className="px-4 py-3">Recent Orders</th>
                <th className="px-4 py-3">Last Activity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline-silver bg-gallery-white">
              {customers.map((c) => (
                <tr key={c.customerEmail} className="hover:bg-paper-frost">
                  <td className="px-4 py-3 font-semibold text-ink">{c.customerName}</td>
                  <td className="px-4 py-3 text-slate">
                    <div>{c.customerEmail}</div>
                    <div className="text-[12px] tabular-nums">{c.customerPhone}</div>
                  </td>
                  <td className="px-4 py-3 text-slate">
                    {`${c.shippingCity}, ${c.shippingState}`}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-ink">
                    {`${c.orderCount} (${c.paidOrderCount})`}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                    {formatSenToMyr(c.totalSpentSen)}
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px] text-slate">
                    {c.recentOrderNumbers.join(", ")}
                  </td>
                  <td className="px-4 py-3 text-[12px] tabular-nums text-slate">
                    {new Date(c.lastOrderAt).toLocaleDateString("en-MY")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}
