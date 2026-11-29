"use client";

import { useMemo, useState } from "react";
import type { CmsContent } from "@/lib/cmsTypes";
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

  const updateProductStock = (productId: string, nextStock: number) => {
    const safeStock = Math.max(0, Math.min(1_000_000, Math.trunc(nextStock)));
    onChange({
      ...draft,
      products: draft.products.map((p) =>
        p.id === productId
          ? syncProductAliases({
              ...p,
              stockQuantity: safeStock,
              updatedAt: new Date().toISOString(),
            })
          : p
      ),
    });
  };

  const updateVariantStock = (
    productId: string,
    variantId: string,
    nextStock: number
  ) => {
    const safeStock = Math.max(0, Math.min(1_000_000, Math.trunc(nextStock)));
    onChange({
      ...draft,
      products: draft.products.map((p) =>
        p.id === productId
          ? syncProductAliases({
              ...p,
              variants: p.variants.map((v) =>
                v.variantId === variantId ? { ...v, stockQuantity: safeStock } : v
              ),
              updatedAt: new Date().toISOString(),
            })
          : p
      ),
    });
  };

  return (
    <SectionCard
      title="Inventory Management"
      description="Monitor product and variant stock levels, identify low-stock or out-of-stock SKUs, and adjust quantities. Click Save Changes in the top bar to persist updates to Neon PostgreSQL."
    >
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

      <div className="overflow-x-auto rounded-[16px] border border-hairline-silver">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-hairline-silver bg-studio-mist text-[12px] font-semibold text-slate">
              <th className="px-4 py-3">Product / Variant</th>
              <th className="px-4 py-3">SKU</th>
              <th className="px-4 py-3">Channel</th>
              <th className="px-4 py-3">Threshold</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Stock Qty</th>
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
                      <ul className="mt-2 space-y-1.5 border-t border-hairline-silver pt-2">
                        {p.variants.map((v) => (
                          <li
                            key={v.variantId}
                            className="flex items-center justify-between gap-3 text-[12px]"
                          >
                            <span className="text-slate">
                              {`${v.variantNameEn} (${v.sku})`}
                            </span>
                            <input
                              type="number"
                              min={0}
                              step={1}
                              aria-label={`Stock for ${v.variantNameEn}`}
                              value={v.stockQuantity}
                              onChange={(e) =>
                                updateVariantStock(
                                  p.id,
                                  v.variantId,
                                  Number.parseInt(e.target.value, 10) || 0
                                )
                              }
                              className="min-h-[36px] w-24 rounded-[8px] border border-steel bg-gallery-white px-2.5 text-right tabular-nums text-ink"
                            />
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px] text-slate">{p.sku}</td>
                  <td className="px-4 py-3 text-slate">{p.purchaseMode}</td>
                  <td className="px-4 py-3 tabular-nums text-slate">{p.lowStockThreshold}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`text-[12px] font-semibold ${
                        isOos || isLow ? "text-launch-orange" : "text-ink"
                      }`}
                    >
                      {p.purchaseMode === "live_only"
                        ? "TikTok Live"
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
                        value={p.stockQuantity}
                        onChange={(e) =>
                          updateProductStock(
                            p.id,
                            Number.parseInt(e.target.value, 10) || 0
                          )
                        }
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
  );
}
