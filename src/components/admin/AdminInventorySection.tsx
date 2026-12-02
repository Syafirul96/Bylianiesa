"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { CmsContent } from "@/lib/cmsTypes";
import type {
  InventoryMovementReason,
  InventoryMovementRecord,
} from "@/lib/inventoryStorage";
import {
  getProductTotalStock,
  isProductLowStockForAdmin,
  isProductOutOfStockForAdmin,
  syncProductAliases,
} from "@/lib/productEngine";
import { SectionCard } from "./AdminFieldPrimitives";

type StockFilter = "all" | "low" | "out";

export function AdminInventorySection({
  draft,
  onChange,
  onStockCommitted,
}: {
  draft: CmsContent;
  onChange: (next: CmsContent) => void;
  onStockCommitted?: (next: CmsContent) => void;
}) {
  const [filter, setFilter] = useState<StockFilter>("all");
  const [query, setQuery] = useState("");
  const [movements, setMovements] = useState<InventoryMovementRecord[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [reason, setReason] = useState<InventoryMovementReason>("restock");
  const [note, setNote] = useState("");
  const [pendingQty, setPendingQty] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadMovements = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await fetch("/api/admin/inventory", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        movements?: InventoryMovementRecord[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to load stock movement history.");
        return;
      }
      if (Array.isArray(data.movements)) {
        setMovements(data.movements);
      }
    } catch {
      setError("Network error while loading stock movement history.");
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    void loadMovements();
  }, [loadMovements]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return draft.products.filter((p) => {
      if (filter === "low" && !isProductLowStockForAdmin(p)) return false;
      if (filter === "out" && !isProductOutOfStockForAdmin(p)) return false;
      if (!q) return true;
      return (
        p.nameEn.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.variants.some((v) => v.sku.toLowerCase().includes(q))
      );
    });
  }, [draft.products, filter, query]);

  const commitStockTransactional = async (
    productId: string,
    variantId: string | null,
    newStock: number
  ) => {
    if (!Number.isInteger(newStock) || newStock < 0) {
      setError("Stock quantity must be a whole number of 0 or greater.");
      return;
    }
    const key = `${productId}:${variantId ?? "_"}`;
    setSavingKey(key);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          variantId,
          newStock,
          reason,
          note: note.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        adjustment?: { sku: string; previousStock: number; newStock: number };
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to update stock.");
        return;
      }

      const nextContent: CmsContent = {
        ...draft,
        products: draft.products.map((p) => {
          if (p.id !== productId) return p;
          if (variantId) {
            return syncProductAliases({
              ...p,
              variants: p.variants.map((v) =>
                v.variantId === variantId ? { ...v, stockQuantity: newStock } : v
              ),
              updatedAt: new Date().toISOString(),
            });
          }
          return syncProductAliases({
            ...p,
            stockQuantity: newStock,
            updatedAt: new Date().toISOString(),
          });
        }),
      };

      if (onStockCommitted) {
        onStockCommitted(nextContent);
      } else {
        onChange(nextContent);
      }

      setPendingQty((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
      setFeedback(
        `Committed stock update for ${data.adjustment?.sku ?? productId}: ${data.adjustment?.previousStock} -> ${data.adjustment?.newStock}.`
      );
      setNote("");
      await loadMovements();
    } catch {
      setError("Network error while committing stock update.");
    } finally {
      setSavingKey(null);
    }
  };

  const renderStockControl = (
    productId: string,
    variantId: string | null,
    currentStock: number,
    label: string
  ) => {
    const key = `${productId}:${variantId ?? "_"}`;
    const draftVal = pendingQty[key] ?? String(currentStock);
    const parsedVal = Number.parseInt(draftVal, 10);
    const changed = !Number.isNaN(parsedVal) && parsedVal >= 0 && parsedVal !== currentStock;
    const busy = savingKey === key;

    return (
      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
        <button
          type="button"
          disabled={busy || currentStock <= 0}
          aria-label={`Decrease stock by 1 for ${label}`}
          onClick={() =>
            void commitStockTransactional(productId, variantId, Math.max(0, currentStock - 1))
          }
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-hairline-silver bg-studio-mist text-[14px] font-semibold text-ink hover:bg-control-gray disabled:bg-control-gray disabled:text-disabled-ink"
        >
          -1
        </button>
        <input
          type="number"
          min={0}
          step={1}
          aria-label={`Stock quantity for ${label}`}
          value={draftVal}
          disabled={busy}
          onChange={(e) =>
            setPendingQty((prev) => ({ ...prev, [key]: e.target.value }))
          }
          onKeyDown={(e) => {
            if (e.key === "Enter" && changed) {
              e.preventDefault();
              void commitStockTransactional(productId, variantId, parsedVal);
            }
          }}
          className="min-h-[44px] w-20 rounded-[10px] border border-steel bg-gallery-white px-2.5 text-right tabular-nums text-[13px] text-ink"
        />
        <button
          type="button"
          disabled={busy}
          aria-label={`Increase stock by 1 for ${label}`}
          onClick={() =>
            void commitStockTransactional(productId, variantId, currentStock + 1)
          }
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-hairline-silver bg-studio-mist text-[14px] font-semibold text-ink hover:bg-control-gray disabled:bg-control-gray disabled:text-disabled-ink"
        >
          +1
        </button>
        <button
          type="button"
          disabled={busy || !changed}
          onClick={() => {
            if (changed) {
              void commitStockTransactional(productId, variantId, parsedVal);
            }
          }}
          className="inline-flex min-h-[44px] items-center rounded-full bg-pricing-blue px-3.5 text-[12px] font-medium text-gallery-white hover:bg-apple-blue disabled:bg-control-gray disabled:text-disabled-ink"
        >
          {busy ? "Saving..." : "Apply"}
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <SectionCard
        title="Inventory Management"
        description="Adjust product or variant stock transactionally in Neon PostgreSQL. Every adjustment commits directly to the database with an immutable audit entry."
      >
        <div className="grid grid-cols-1 gap-3 rounded-[16px] border border-hairline-silver bg-studio-mist p-4 sm:grid-cols-2">
          <div>
            <label htmlFor="inv-reason" className="mb-1 block text-[12px] font-medium text-ink">
              Adjustment Reason
            </label>
            <select
              id="inv-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value as InventoryMovementReason)}
              className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
            >
              <option value="restock">Stock In (Restock / New Batch)</option>
              <option value="admin_adjustment">Manual Stock Count Adjustment</option>
              <option value="return_restock">Customer Return Restock</option>
              <option value="damage">Stock Out (Damaged / Write-Off)</option>
            </select>
          </div>
          <div>
            <label htmlFor="inv-note" className="mb-1 block text-[12px] font-medium text-ink">
              Optional Note (recorded in movement log)
            </label>
            <input
              id="inv-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Supplier batch Dec #1"
              className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
            />
          </div>
        </div>

        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div role="group" aria-label="Stock filter" className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: `All (${draft.products.length})` },
                {
                  id: "low",
                  label: `Low Stock (${draft.products.filter((p) => isProductLowStockForAdmin(p)).length})`,
                },
                {
                  id: "out",
                  label: `Out of Stock (${draft.products.filter((p) => isProductOutOfStockForAdmin(p)).length})`,
                },
              ] as Array<{ id: StockFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`min-h-[44px] rounded-full px-3.5 text-[13px] font-medium ${
                  filter === tab.id
                    ? "bg-ink text-gallery-white"
                    : "border border-hairline-silver bg-studio-mist text-ink hover:bg-control-gray"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <input
            type="search"
            aria-label="Search inventory by name or SKU"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search product or SKU..."
            className="search-input-clean min-h-[44px] w-full rounded-full border border-steel bg-gallery-white px-4 text-[13px] text-ink placeholder:text-slate md:w-72"
          />
        </div>

        {error && (
          <p role="alert" className="text-[13px] font-medium text-launch-orange">
            {error}
          </p>
        )}
        {feedback && (
          <p role="status" className="text-[13px] font-medium text-ink">
            {feedback}
          </p>
        )}

        <div className="overflow-x-auto rounded-[16px] border border-hairline-silver">
          <table className="w-full min-w-[720px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-hairline-silver bg-studio-mist text-[12px] font-semibold text-slate">
                <th className="px-4 py-3">Product / Variant</th>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Stock Adjustment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline-silver bg-gallery-white">
              {rows.map((p) => {
                const totalStock = getProductTotalStock(p);
                const isOos = isProductOutOfStockForAdmin(p);
                const isLow = isProductLowStockForAdmin(p);
                const hasVariants = p.variants.length > 0;

                return (
                  <tr key={p.id} className="align-top hover:bg-paper-frost">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">{p.nameEn}</p>
                      {hasVariants && (
                        <ul className="mt-2 space-y-2 border-t border-hairline-silver pt-2">
                          {p.variants.map((v) => (
                            <li
                              key={v.variantId}
                              className="flex flex-wrap items-center justify-between gap-2 text-[12px]"
                            >
                              <span className="text-slate">
                                {`${v.variantNameEn} (${v.sku})`}
                              </span>
                              {renderStockControl(
                                p.id,
                                v.variantId,
                                v.stockQuantity,
                                `${p.nameEn} ${v.variantNameEn}`
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[12px] text-slate">{p.sku}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-[12px] font-semibold ${
                          isOos || isLow ? "text-launch-orange" : "text-ink"
                        }`}
                      >
                        {isOos
                          ? "Out of Stock"
                          : isLow
                            ? "Low Stock"
                            : "In Stock"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {hasVariants ? (
                        <span className="font-semibold tabular-nums text-ink">
                          {`${totalStock} total`}
                        </span>
                      ) : (
                        renderStockControl(p.id, null, p.stockQuantity, p.nameEn)
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard
        title="Stock Movement History"
        description="Immutable ledger of Bayarcash order deductions and manual inventory adjustments."
        actions={
          <button
            type="button"
            onClick={() => void loadMovements()}
            className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[12px] font-medium text-ink hover:bg-studio-mist"
          >
            Refresh Log
          </button>
        }
      >
        {loadingLogs ? (
          <div role="status" aria-busy="true" className="space-y-2">
            <div className="h-10 rounded-[10px] bg-studio-mist animate-pulse" />
            <div className="h-10 rounded-[10px] bg-studio-mist animate-pulse" />
          </div>
        ) : movements.length === 0 ? (
          <p className="text-[13px] text-slate">
            No stock movements recorded yet. Stock changes from paid orders or adjustments above appear here automatically.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-[16px] border border-hairline-silver">
            <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-hairline-silver bg-studio-mist text-[12px] font-semibold text-slate">
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Change</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Actor / Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-silver bg-gallery-white">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 text-[12px] tabular-nums text-slate">
                      {new Date(m.createdAt).toLocaleString("en-MY")}
                    </td>
                    <td className="px-4 py-3 font-mono text-[12px] text-ink">{m.sku}</td>
                    <td className="px-4 py-3 font-semibold tabular-nums text-ink">
                      {`${m.previousStock} -> ${m.newStock} (${m.delta >= 0 ? `+${m.delta}` : m.delta})`}
                    </td>
                    <td className="px-4 py-3 text-slate">
                      <span className="capitalize">{m.reason.replace(/_/g, " ")}</span>
                      {m.note ? ` / ${m.note}` : ""}
                    </td>
                    <td className="px-4 py-3 text-[12px] text-slate">
                      {`${m.actor}${m.referenceId ? ` (${m.referenceId})` : ""}`}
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
