"use client";

import { useCallback, useEffect, useState } from "react";
import { APPROVED_BAYARCASH_CHANNELS } from "@/lib/bayarcashChannels";
import type { PaymentTransactionAdminRecord } from "@/lib/orderStorage";
import { formatSenToMyr } from "@/lib/productEngine";
import { ConfirmDialog, SectionCard } from "./AdminFieldPrimitives";

type TxFilter = "all" | "successful" | "pending" | "failed" | "expired";

function channelName(channelId: number | null): string {
  if (channelId === 1) return APPROVED_BAYARCASH_CHANNELS[1].nameEn;
  if (channelId === 5) return APPROVED_BAYARCASH_CHANNELS[5].nameEn;
  if (channelId === 6) return APPROVED_BAYARCASH_CHANNELS[6].nameEn;
  return "Bayarcash";
}

export function AdminTransactionsSection({
  canReconcile = true,
}: {
  canReconcile?: boolean;
}) {
  const [statusFilter, setStatusFilter] = useState<TxFilter>("all");
  const [query, setQuery] = useState("");
  const [transactions, setTransactions] = useState<PaymentTransactionAdminRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reconcilingTx, setReconcilingTx] = useState<string | null>(null);
  const [pendingReconcileTx, setPendingReconcileTx] =
    useState<PaymentTransactionAdminRecord | null>(null);
  const [selectedTx, setSelectedTx] = useState<PaymentTransactionAdminRecord | null>(null);

  const loadTransactions = useCallback(
    async (st: TxFilter, q: string, signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const sp = new URLSearchParams({ status: st });
        if (q.trim()) sp.set("q", q.trim());
        const res = await fetch(`/api/admin/transactions?${sp.toString()}`, {
          cache: "no-store",
          signal,
        });
        const json = (await res.json()) as {
          ok?: boolean;
          transactions?: PaymentTransactionAdminRecord[];
          error?: string;
        };
        if (!res.ok || !json.ok) {
          setError(json.error || "Unable to load Bayarcash transactions.");
          return;
        }
        setTransactions(Array.isArray(json.transactions) ? json.transactions : []);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError("Network error while loading Bayarcash transactions.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadTransactions(statusFilter, query, controller.signal);
    }, query ? 220 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [statusFilter, query, loadTransactions]);

  const handleReconcile = async (tx: PaymentTransactionAdminRecord) => {
    setReconcilingTx(tx.transactionId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/transactions/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: tx.orderNumber,
          transactionId: tx.transactionId,
        }),
        cache: "no-store",
      });
      const json = (await res.json()) as {
        ok?: boolean;
        paymentStatus?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setError(json.error || "Bayarcash API reconciliation failed.");
        return;
      }
      setNotice(
        `Verified with Bayarcash API: ${tx.orderNumber} payment status is now "${json.paymentStatus}".`
      );
      await loadTransactions(statusFilter, query);
    } catch {
      setError("Network error while contacting Bayarcash reconciliation API.");
    } finally {
      setReconcilingTx(null);
    }
  };

  return (
    <SectionCard
      title="Bayarcash Transactions & Reconciliation"
      description="Inspect signed Bayarcash callbacks and server-verified transaction records. Unverified payments cannot be manually marked PAID; use server-side Bayarcash API verification to reconcile pending items."
      actions={
        <button
          type="button"
          onClick={() => void loadTransactions(statusFilter, query)}
          className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist"
        >
          Refresh
        </button>
      }
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div
          role="group"
          aria-label="Filter transactions by status"
          className="flex flex-wrap gap-1.5"
        >
          {(
            [
              { id: "all", label: "All" },
              { id: "successful", label: "Successful" },
              { id: "pending", label: "Pending" },
              { id: "failed", label: "Failed" },
              { id: "expired", label: "Expired" },
            ] as Array<{ id: TxFilter; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={statusFilter === f.id}
              onClick={() => setStatusFilter(f.id)}
              className={`min-h-[40px] rounded-full px-3.5 text-[13px] font-medium ${
                statusFilter === f.id
                  ? "bg-ink text-gallery-white"
                  : "border border-hairline-silver bg-studio-mist text-ink hover:bg-control-gray"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <input
          type="search"
          aria-label="Search transactions"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search tx ID, merchant ref, order, or customer..."
          className="search-input-clean min-h-[42px] w-full rounded-full border border-steel bg-gallery-white px-4 text-[13px] text-ink placeholder:text-slate md:w-72"
        />
      </div>

      {error && (
        <p role="alert" className="text-[13px] font-medium text-launch-orange">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-[13px] font-medium text-ink">
          {notice}
        </p>
      )}

      {loading ? (
        <p className="text-[13px] text-slate">Loading Bayarcash transactions...</p>
      ) : transactions.length === 0 ? (
        <div className="rounded-[18px] border border-hairline-silver bg-studio-mist p-6 text-center text-[13px] text-slate">
          No Bayarcash transactions match this filter.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[16px] border border-hairline-silver">
          <table className="w-full min-w-[920px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-hairline-silver bg-studio-mist text-[12px] font-semibold text-slate">
                <th className="px-3.5 py-3">Transaction ID</th>
                <th className="px-3.5 py-3">Merchant Ref</th>
                <th className="px-3.5 py-3">Order</th>
                <th className="px-3.5 py-3">Customer</th>
                <th className="px-3.5 py-3">Channel</th>
                <th className="px-3.5 py-3 text-right">Amount</th>
                <th className="px-3.5 py-3">Status</th>
                <th className="px-3.5 py-3">Verification</th>
                <th className="px-3.5 py-3">Timestamp</th>
                <th className="px-3.5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline-silver bg-gallery-white">
              {transactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-paper-frost">
                  <td className="px-3.5 py-3 font-mono text-[12px] text-ink">
                    {tx.transactionId}
                  </td>
                  <td className="px-3.5 py-3 font-mono text-[12px] text-slate">
                    {tx.merchantReference || "-"}
                  </td>
                  <td className="px-3.5 py-3 font-medium tabular-nums text-ink">
                    {tx.orderNumber}
                  </td>
                  <td className="px-3.5 py-3 text-slate">{tx.customerName}</td>
                  <td className="px-3.5 py-3 text-ink">{channelName(tx.paymentChannel)}</td>
                  <td className="px-3.5 py-3 text-right font-semibold tabular-nums text-ink">
                    {`${tx.currency} ${formatSenToMyr(tx.amountSen, { prefix: "" })}`}
                  </td>
                  <td className="px-3.5 py-3 capitalize font-medium text-ink">
                    {tx.mappedStatus}
                  </td>
                  <td className="px-3.5 py-3 text-[12px] text-slate">
                    {[
                      tx.verifiedChecksum ? "HMAC" : null,
                      tx.verifiedViaApi ? "API" : null,
                    ]
                      .filter(Boolean)
                      .join(" + ") || "Unverified"}
                  </td>
                  <td className="px-3.5 py-3 tabular-nums text-[12px] text-slate">
                    {new Date(tx.createdAt).toLocaleString("en-MY")}
                  </td>
                  <td className="px-3.5 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedTx((prev) => (prev?.id === tx.id ? null : tx))
                        }
                        className="min-h-[44px] rounded-full border border-hairline-silver px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist"
                      >
                        Inspect
                      </button>
                      {canReconcile && tx.mappedStatus !== "successful" && (
                        <button
                          type="button"
                          disabled={reconcilingTx === tx.transactionId}
                          onClick={() => setPendingReconcileTx(tx)}
                          className="min-h-[44px] rounded-full border border-ink px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist disabled:opacity-45"
                        >
                          {reconcilingTx === tx.transactionId
                            ? "Verifying..."
                            : "Verify API"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedTx && (
        <div className="rounded-[20px] border border-hairline-silver bg-studio-mist p-5 text-[13px]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold text-ink">
              {`Transaction Detail: ${selectedTx.transactionId}`}
            </h3>
            <button
              type="button"
              onClick={() => setSelectedTx(null)}
              className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-3.5 text-[12px] font-medium text-ink"
            >
              Close
            </button>
          </div>
          <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <dt className="text-[11px] font-semibold uppercase text-slate">Order Number</dt>
              <dd className="mt-0.5 font-medium tabular-nums text-ink">{selectedTx.orderNumber}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase text-slate">Merchant Reference</dt>
              <dd className="mt-0.5 font-mono text-ink">{selectedTx.merchantReference || "None"}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase text-slate">Gateway Code</dt>
              <dd className="mt-0.5 text-ink">{`${selectedTx.statusCode} (${selectedTx.statusDescription || selectedTx.mappedStatus})`}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase text-slate">Customer</dt>
              <dd className="mt-0.5 text-ink">{`${selectedTx.customerName} (${selectedTx.customerEmail})`}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase text-slate">Amount &amp; Currency</dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-ink">{`${selectedTx.currency} ${formatSenToMyr(selectedTx.amountSen, { prefix: "" })}`}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase text-slate">Verification Proof</dt>
              <dd className="mt-0.5 text-ink">
                {`Checksum: ${selectedTx.verifiedChecksum ? "Valid" : "No"} · API: ${selectedTx.verifiedViaApi ? "Valid" : "No"}`}
              </dd>
            </div>
          </dl>
        </div>
      )}

      <ConfirmDialog
        open={pendingReconcileTx !== null}
        title={`Verify transaction ${pendingReconcileTx?.transactionId ?? ""} via Bayarcash API?`}
        description={
          pendingReconcileTx
            ? `This queries Bayarcash server-to-server for order ${pendingReconcileTx.orderNumber}. If confirmed settled (status 3), the order transitions to PAID and deducts stock atomically.`
            : ""
        }
        confirmLabel="Verify with Bayarcash API"
        cancelLabel="Cancel"
        busy={reconcilingTx !== null}
        onConfirm={() => {
          if (!pendingReconcileTx) return;
          const target = pendingReconcileTx;
          setPendingReconcileTx(null);
          void handleReconcile(target);
        }}
        onCancel={() => setPendingReconcileTx(null)}
      />
    </SectionCard>
  );
}
