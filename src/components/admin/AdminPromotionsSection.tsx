"use client";

import type { CmsContent } from "@/lib/cmsTypes";
import {
  computeDiscountPercentage,
  formatSenToDecimalInput,
  formatSenToMyr,
  parseMyrStringToSen,
  syncProductAliases,
} from "@/lib/productEngine";
import { SectionCard } from "./AdminFieldPrimitives";

export function AdminPromotionsSection({
  draft,
  onChange,
}: {
  draft: CmsContent;
  onChange: (next: CmsContent) => void;
}) {
  const updatePricing = (
    productId: string,
    field: "priceSen" | "compareAtPriceSen",
    raw: string
  ) => {
    const parsed = parseMyrStringToSen(raw);
    if (!parsed.ok) return;
    onChange({
      ...draft,
      products: draft.products.map((p) =>
        p.id === productId
          ? syncProductAliases({
              ...p,
              [field]: parsed.value,
              updatedAt: new Date().toISOString(),
            })
          : p
      ),
    });
  };

  const activePromos = draft.products.filter(
    (p) => computeDiscountPercentage(p.priceSen, p.compareAtPriceSen) !== null
  ).length;

  return (
    <SectionCard
      title="Promotions & Promotional Pricing"
      description={`Manage compare-at (original) prices and promotional MYR prices across your catalog (${activePromos} active promotion(s)). Discounts automatically show percentage badges on /products and checkout savings summaries.`}
    >
      <div className="overflow-x-auto rounded-[16px] border border-hairline-silver">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-hairline-silver bg-studio-mist text-[12px] font-semibold text-slate">
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Mode</th>
              <th className="px-4 py-3">Selling Price (RM)</th>
              <th className="px-4 py-3">Original / Compare-At (RM)</th>
              <th className="px-4 py-3 text-right">Active Discount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline-silver bg-gallery-white">
            {draft.products.map((p) => {
              const discountPct = computeDiscountPercentage(
                p.priceSen,
                p.compareAtPriceSen
              );
              const savingsSen =
                discountPct !== null &&
                p.compareAtPriceSen !== null &&
                p.priceSen !== null
                  ? p.compareAtPriceSen - p.priceSen
                  : null;

              return (
                <tr key={p.id} className="hover:bg-paper-frost">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-ink">{p.nameEn}</p>
                    <p className="font-mono text-[12px] text-slate">{p.sku}</p>
                  </td>
                  <td className="px-4 py-3 text-slate">{p.purchaseMode}</td>
                  <td className="px-4 py-3">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`Selling price for ${p.nameEn}`}
                      defaultValue={formatSenToDecimalInput(p.priceSen)}
                      onBlur={(e) => updatePricing(p.id, "priceSen", e.target.value)}
                      placeholder="Unset"
                      className="min-h-[40px] w-28 rounded-[8px] border border-steel bg-gallery-white px-3 text-[13px] tabular-nums text-ink placeholder:text-slate"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`Compare-at price for ${p.nameEn}`}
                      defaultValue={formatSenToDecimalInput(p.compareAtPriceSen)}
                      onBlur={(e) =>
                        updatePricing(p.id, "compareAtPriceSen", e.target.value)
                      }
                      placeholder="None"
                      className="min-h-[40px] w-28 rounded-[8px] border border-steel bg-gallery-white px-3 text-[13px] tabular-nums text-ink placeholder:text-slate"
                    />
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {discountPct !== null && savingsSen !== null ? (
                      <span className="font-semibold text-launch-orange">
                        {`-${discountPct}% (Save ${formatSenToMyr(savingsSen)})`}
                      </span>
                    ) : (
                      <span className="text-slate">None</span>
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
