"use client";

import { useCallback, useEffect, useState } from "react";
import type { AdminCustomerSummary } from "@/lib/orderStorage";
import { formatSenToMyr } from "@/lib/productEngine";
import { SectionCard } from "./AdminFieldPrimitives";

export function AdminCustomersSection() {
  const [query, setQuery] = useState("");
  const [customers, setCustomers] = useState<AdminCustomerSummary[]>([]);
  const [canEditNotes, setCanEditNotes] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEmail, setSelectedEmail] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState("");
  const [statusInput, setStatusInput] = useState<"active" | "vip" | "suspended">("active");
  const [savingNote, setSavingNote] = useState(false);
  const [noteStatus, setNoteStatus] = useState<string | null>(null);

  const loadCustomers = useCallback(async (q: string, signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const sp = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
      const res = await fetch(`/api/admin/customers${sp}`, {
        cache: "no-store",
        signal,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        customers?: AdminCustomerSummary[];
        canEditNotes?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to load customers.");
        return;
      }
      setCustomers(Array.isArray(data.customers) ? data.customers : []);
      setCanEditNotes(Boolean(data.canEditNotes));
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError("Network error while loading customers.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadCustomers(query, controller.signal);
    }, query ? 220 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, loadCustomers]);

  const selected =
    customers.find((c) => c.customerEmail === selectedEmail) ?? null;

  useEffect(() => {
    if (selected) {
      setNoteInput(selected.note || "");
      setStatusInput(selected.accountStatus ?? "active");
      setNoteStatus(null);
    }
  }, [selected]);

  const handleSaveNote = async () => {
    if (!selected) return;
    setSavingNote(true);
    setNoteStatus(null);
    try {
      const payload: Record<string, unknown> = {
        customerEmail: selected.customerEmail,
        note: noteInput.trim(),
      };
      if (selected.hasAccount && statusInput !== selected.accountStatus) {
        payload.status = statusInput;
      }
      const res = await fetch("/api/admin/customers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setNoteStatus(data.error || "Unable to save customer update.");
        return;
      }
      setNoteStatus("Customer profile updated.");
      await loadCustomers(query);
    } catch {
      setNoteStatus("Network error while saving customer update.");
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionCard
        title="Customer Directory"
        description="Role-protected customer profiles combining registered customer accounts and verified Neon PostgreSQL order records."
        actions={
          <input
            type="search"
            aria-label="Search customers"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, email, phone, or state..."
            className="search-input-clean min-h-[44px] w-full rounded-full border border-steel bg-gallery-white px-4 text-[13px] text-ink placeholder:text-slate sm:w-72"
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
            No customer records found yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-[16px] border border-hairline-silver">
            <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-hairline-silver bg-studio-mist text-[12px] font-semibold text-slate">
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3 text-right">Orders (Paid)</th>
                  <th className="px-4 py-3 text-right">Total Spent</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-silver bg-gallery-white">
                {customers.map((c) => (
                  <tr key={c.customerEmail} className="hover:bg-paper-frost">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">{c.customerName}</p>
                      <p className="text-[11px] text-slate">
                        {c.hasAccount
                          ? `Registered (${(c.accountStatus ?? "active").toUpperCase()})`
                          : "Guest Checkout"}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate">
                      <div>{c.customerEmail}</div>
                      <div className="text-[12px] tabular-nums">{c.customerPhone || "-"}</div>
                    </td>
                    <td className="px-4 py-3 text-slate">
                      {c.shippingCity || c.shippingState
                        ? `${c.shippingCity}${c.shippingState ? `, ${c.shippingState}` : ""}`
                        : "-"}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink">
                      {`${c.orderCount} (${c.paidOrderCount})`}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                      {formatSenToMyr(c.totalSpentSen)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedEmail((prev) =>
                            prev === c.customerEmail ? null : c.customerEmail
                          )
                        }
                        className="min-h-[44px] rounded-full border border-hairline-silver px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist"
                      >
                        {selectedEmail === c.customerEmail ? "Hide" : "Notes"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {selected && (
        <SectionCard
          title={`Customer Profile: ${selected.customerName}`}
          description={selected.customerEmail}
          actions={
            <button
              type="button"
              onClick={() => setSelectedEmail(null)}
              className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[12px] font-medium text-ink"
            >
              Close
            </button>
          }
        >
          <div className="space-y-4 text-[13px]">
            <div>
              <p className="font-semibold text-ink">Recent Order Numbers</p>
              <p className="mt-1 font-mono text-slate">
                {selected.recentOrderNumbers.length > 0
                  ? selected.recentOrderNumbers.join(", ")
                  : "No orders placed yet"}
              </p>
            </div>

            {canEditNotes ? (
              <div className="space-y-3">
                {selected.hasAccount && (
                  <div className="max-w-xs">
                    <label htmlFor="cust-status-select" className="mb-1 block font-semibold text-ink">
                      Account Status
                    </label>
                    <select
                      id="cust-status-select"
                      value={statusInput}
                      onChange={(e) =>
                        setStatusInput(e.target.value as "active" | "vip" | "suspended")
                      }
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
                    >
                      <option value="active">Active</option>
                      <option value="vip">VIP</option>
                      <option value="suspended">Suspended (revokes sessions)</option>
                    </select>
                  </div>
                )}
                <label htmlFor="cust-note-input" className="block font-semibold text-ink">
                  Internal Admin Note
                </label>
                <textarea
                  id="cust-note-input"
                  rows={3}
                  maxLength={600}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Optional internal fulfillment or support note..."
                  className="w-full rounded-[10px] border border-steel bg-gallery-white p-3 text-[13px] text-ink"
                />
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={savingNote}
                    onClick={() => void handleSaveNote()}
                    className="min-h-[44px] rounded-full bg-ink px-4 text-[12px] font-medium text-gallery-white hover:opacity-85 disabled:bg-control-gray disabled:text-disabled-ink"
                  >
                    {savingNote ? "Saving..." : "Save Profile Changes"}
                  </button>
                  {noteStatus && (
                    <span role="status" className="text-[12px] text-ink">
                      {noteStatus}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-[12px] text-slate">
                Your current role has read-only access to customer summaries.
              </p>
            )}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
