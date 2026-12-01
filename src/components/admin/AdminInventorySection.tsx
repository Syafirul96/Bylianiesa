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
}: {
  draft: CmsContent;
  onChange: (next: CmsContent) => void;
}) {
  const [filter, setFilter] = useState<StockFilter>("all");
  const [query, setQuery] = useState("");
  const [movements, setMovements] = useState<InventoryMovementRecord[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [reason, setReason] = useState<InventoryMovementReason>("restock");
  const [note, setNote] = useState("");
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

      onChange({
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
      });

      setFeedback(
        `Committed transactional stock update for ${data.adjustment?.sku ?? productId}: ${data.adjustment?.previousStock} -> ${data.adjustment?.newStock}.`
      );
      setNote("");
      await loadMovements();
    } catch {
      setError("Network error while committing stock update.");
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <SectionCard
        title="Inventory Management"
        description="Adjust product or variant stock transactionally in Neon PostgreSQL with automatic stock movement audit logs."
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
              className="min-h-[40px] w-full rounded-[8px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
            >
              <option value="restock">Restock / New Batch</option>
              <option value="admin_adjustment">Manual Stock Count Adjustment</option>
              <option value="return_restock">Customer Return Restock</option>
              <option value="damage">Damaged / Write-Off</option>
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
              placeholder="e.g. Supplier batch Nov #2"
              className="min-h-[40px] w-full rounded-[8px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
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
                className={`min-h-[40px] rounded-full px-3.5 text-[13px] font-medium ${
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
            className="search-input-clean min-h-[42px] w-full rounded-full border border-steel bg-gallery-white px-4 text-[13px] text-ink placeholder:text-slate md:w-72"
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
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-hairline-silver bg-studio-mist text-[12px] font-semibold text-slate">
                <th className="px-4 py-3">Product / Variant</th>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Channel</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Stock Qty (Commit to DB)</th>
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
                          {p.variants.map((v) => {
                            const k = `${p.id}:${v.variantId}`;
                            return (
                              <li
                                key={v.variantId}
                                className="flex items-center justify-between gap-2 text-[12px]"
                              >
                                <span className="text-slate">
                                  {`${v.variantNameEn} (${v.sku})`}
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  step={1}
                                  aria-label={`Stock for ${v.variantNameEn}`}
                                  defaultValue={v.stockQuantity}
                                  disabled={savingKey === k}
                                  onBlur={(e) => {
                                    const next = Number.parseInt(e.target.value, 10);
                                    if (!Number.isNaN(next) && next !== v.stockQuantity) {
                                      void commitStockTransactional(p.id, v.variantId, next);
                                    }
                                  }}
                                  className="min-h-[36px] w-24 rounded-[8px] border border-steel bg-gallery-white px-2.5 text-right tabular-nums text-ink"
                                />
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[12px] text-slate">{p.sku}</td>
                    <td className="px-4 py-3 text-slate">{p.purchaseMode}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-[12px] font-semibold ${
                          isOos || isLow ? "text-launch-orange" : "text-ink"
                        }`}
                      >
                        {p.purchaseMode === "live_only"
                          ? "Studio Inquiry"
                          : isOos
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
                        <input
                          type="number"
                          min={0}
                          step={1}
                          aria-label={`Stock for ${p.nameEn}`}
                          defaultValue={p.stockQuantity}
                          disabled={savingKey === `${p.id}:_`}
                          onBlur={(e) => {
                            const next = Number.parseInt(e.target.value, 10);
                            if (!Number.isNaN(next) && next !== p.stockQuantity) {
                              void commitStockTransactional(p.id, null, next);
                            }
                          }}
                          className="min-h-[40px] w-24 rounded-[8px] border border-steel bg-gallery-white px-2.5 text-right tabular-nums text-ink"
                        />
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
            className="min-h-[40px] rounded-full border border-steel bg-gallery-white px-4 text-[12px] font-medium text-ink hover:bg-studio-mist"
          >
            Refresh Log
          </button>
        }
      >
        {loadingLogs ? (
          <p className="text-[13px] text-slate">Loading movement history...</p>
        ) : movements.length === 0 ? (
          <p className="text-[13px] text-slate">
            No stock movements recorded yet. Stock changes from paid orders or adjustments above appear here automatically.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-[16px] border border-hairline-silver">
            <table className="w-full border-collapse text-left text-[13px]">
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
                      <span className="capitalize">{m.reason.replace("_", " ")}</span>
                      {m.note ? ` · ${m.note}` : ""}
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
