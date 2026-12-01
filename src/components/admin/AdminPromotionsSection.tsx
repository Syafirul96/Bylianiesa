"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { CmsContent } from "@/lib/cmsTypes";
import type { DiscountCodeRecord, DiscountType } from "@/lib/couponEngine";
import {
  computeDiscountPercentage,
  formatSenToDecimalInput,
  formatSenToMyr,
  parseMyrStringToSen,
  syncProductAliases,
} from "@/lib/productEngine";
import { ConfirmDialog, SectionCard } from "./AdminFieldPrimitives";

export function AdminPromotionsSection({
  draft,
  onChange,
}: {
  draft: CmsContent;
  onChange: (next: CmsContent) => void;
}) {
  const [tab, setTab] = useState<"coupons" | "pricing">("coupons");
  const [coupons, setCoupons] = useState<DiscountCodeRecord[]>([]);
  const [loadingCoupons, setLoadingCoupons] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  // Coupon form state
  const [code, setCode] = useState("");
  const [descriptionEn, setDescriptionEn] = useState("");
  const [discountType, setDiscountType] = useState<DiscountType>("percentage");
  const [valueInput, setValueInput] = useState("10");
  const [minOrderMyr, setMinOrderMyr] = useState("0");
  const [maxDiscountMyr, setMaxDiscountMyr] = useState("");
  const [usageLimit, setUsageLimit] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [active, setActive] = useState(true);

  const loadCoupons = useCallback(async () => {
    setLoadingCoupons(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/coupons", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        coupons?: DiscountCodeRecord[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to load coupons.");
        return;
      }
      setCoupons(Array.isArray(data.coupons) ? data.coupons : []);
    } catch {
      setError("Network error while loading coupons.");
    } finally {
      setLoadingCoupons(false);
    }
  }, []);

  useEffect(() => {
    void loadCoupons();
  }, [loadCoupons]);

  const handleSaveCoupon = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      let discountValue: number;
      if (discountType === "percentage") {
        discountValue = Number.parseInt(valueInput, 10);
      } else {
        const parsed = parseMyrStringToSen(valueInput);
        if (!parsed.ok || parsed.value === null) {
          setError("Enter a valid fixed MYR discount amount (e.g. 5.00).");
          setBusy(false);
          return;
        }
        discountValue = parsed.value;
      }

      const minParsed = parseMyrStringToSen(minOrderMyr || "0", { allowZero: true });
      if (!minParsed.ok || minParsed.value === null) {
        setError("Enter a valid minimum order amount in MYR.");
        setBusy(false);
        return;
      }

      let maxDiscountSen: number | null = null;
      if (maxDiscountMyr.trim()) {
        const maxParsed = parseMyrStringToSen(maxDiscountMyr);
        if (!maxParsed.ok) {
          setError("Enter a valid maximum discount cap in MYR.");
          setBusy(false);
          return;
        }
        maxDiscountSen = maxParsed.value;
      }

      const res = await fetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          descriptionEn: descriptionEn.trim(),
          descriptionMs: descriptionEn.trim(),
          discountType,
          discountValue,
          minOrderSen: minParsed.value,
          maxDiscountSen,
          usageLimit: usageLimit.trim() ? Number.parseInt(usageLimit, 10) : null,
          startsAt: startsAt || null,
          endsAt: endsAt || null,
          active,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to save discount code.");
        return;
      }

      setCode("");
      setDescriptionEn("");
      setMaxDiscountMyr("");
      setUsageLimit("");
      setStartsAt("");
      setEndsAt("");
      setNotice("Discount code saved to Neon PostgreSQL.");
      await loadCoupons();
    } catch {
      setError("Network error while saving discount code.");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCoupon = async (c: DiscountCodeRecord) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: c.code,
          descriptionMs: c.descriptionMs,
          descriptionEn: c.descriptionEn,
          discountType: c.discountType,
          discountValue: c.discountValue,
          minOrderSen: c.minOrderSen,
          maxDiscountSen: c.maxDiscountSen,
          usageLimit: c.usageLimit,
          startsAt: c.startsAt,
          endsAt: c.endsAt,
          active: !c.active,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to update discount code status.");
        return;
      }
      setNotice(`Discount code ${c.code} ${c.active ? "paused" : "activated"}.`);
      await loadCoupons();
    } catch {
      setError("Network error while updating discount code.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCoupon = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/admin/coupons?code=${encodeURIComponent(deleteTarget)}`,
        {
          method: "DELETE",
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to delete discount code.");
        return;
      }
      setDeleteTarget(null);
      setNotice("Discount code deleted.");
      await loadCoupons();
    } catch {
      setError("Network error while deleting discount code.");
    } finally {
      setBusy(false);
    }
  };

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
    <div className="space-y-5">
      <div role="tablist" aria-label="Promotions tabs" className="flex flex-wrap gap-2">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "coupons"}
          onClick={() => setTab("coupons")}
          className={`min-h-[42px] rounded-full px-4 text-[13px] font-medium ${
            tab === "coupons"
              ? "bg-ink text-gallery-white"
              : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist"
          }`}
        >
          {`Discount Codes / Coupons (${coupons.length})`}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "pricing"}
          onClick={() => setTab("pricing")}
          className={`min-h-[42px] rounded-full px-4 text-[13px] font-medium ${
            tab === "pricing"
              ? "bg-ink text-gallery-white"
              : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist"
          }`}
        >
          {`Product Sale Pricing (${activePromos})`}
        </button>
      </div>

      {tab === "coupons" ? (
        <div className="space-y-6">
          <SectionCard
            title="Create or Update Discount Code"
            description="All coupon discounts are validated and calculated authoritatively on the server during Cart and Bayarcash Checkout."
          >
            <form
              onSubmit={handleSaveCoupon}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div>
                <label htmlFor="cp-code" className="mb-1 block text-[12px] font-medium text-ink">
                  Code *
                </label>
                <input
                  id="cp-code"
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="RAYA10"
                  className="min-h-[42px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 font-mono text-[13px] uppercase text-ink"
                />
              </div>

              <div>
                <label htmlFor="cp-type" className="mb-1 block text-[12px] font-medium text-ink">
                  Discount Type
                </label>
                <select
                  id="cp-type"
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as DiscountType)}
                  className="min-h-[42px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed_sen">Fixed MYR Amount (RM)</option>
                </select>
              </div>

              <div>
                <label htmlFor="cp-val" className="mb-1 block text-[12px] font-medium text-ink">
                  {discountType === "percentage" ? "Percent (1-90%) *" : "Amount (RM) *"}
                </label>
                <input
                  id="cp-val"
                  type="text"
                  inputMode="decimal"
                  required
                  value={valueInput}
                  onChange={(e) => setValueInput(e.target.value)}
                  placeholder={discountType === "percentage" ? "10" : "5.00"}
                  className="min-h-[42px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] tabular-nums text-ink"
                />
              </div>

              <div>
                <label htmlFor="cp-min" className="mb-1 block text-[12px] font-medium text-ink">
                  Min Order (RM)
                </label>
                <input
                  id="cp-min"
                  type="text"
                  inputMode="decimal"
                  value={minOrderMyr}
                  onChange={(e) => setMinOrderMyr(e.target.value)}
                  placeholder="0.00"
                  className="min-h-[42px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] tabular-nums text-ink"
                />
              </div>

              <div>
                <label htmlFor="cp-cap" className="mb-1 block text-[12px] font-medium text-ink">
                  Max Discount Cap (RM)
                </label>
                <input
                  id="cp-cap"
                  type="text"
                  inputMode="decimal"
                  value={maxDiscountMyr}
                  onChange={(e) => setMaxDiscountMyr(e.target.value)}
                  placeholder="Optional"
                  className="min-h-[42px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] tabular-nums text-ink"
                />
              </div>

              <div>
                <label htmlFor="cp-limit" className="mb-1 block text-[12px] font-medium text-ink">
                  Usage Limit
                </label>
                <input
                  id="cp-limit"
                  type="number"
                  min={1}
                  value={usageLimit}
                  onChange={(e) => setUsageLimit(e.target.value)}
                  placeholder="Unlimited"
                  className="min-h-[42px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] tabular-nums text-ink"
                />
              </div>

              <div>
                <label htmlFor="cp-start" className="mb-1 block text-[12px] font-medium text-ink">
                  Starts At
                </label>
                <input
                  id="cp-start"
                  type="datetime-local"
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                  className="min-h-[42px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
                />
              </div>

              <div>
                <label htmlFor="cp-end" className="mb-1 block text-[12px] font-medium text-ink">
                  Ends At
                </label>
                <input
                  id="cp-end"
                  type="datetime-local"
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                  className="min-h-[42px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label htmlFor="cp-desc" className="mb-1 block text-[12px] font-medium text-ink">
                  Description
                </label>
                <input
                  id="cp-desc"
                  type="text"
                  value={descriptionEn}
                  onChange={(e) => setDescriptionEn(e.target.value)}
                  placeholder="10% off orders above RM30"
                  className="min-h-[42px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
                />
              </div>

              <label className="flex items-center gap-2 self-end pb-2 text-[13px] text-ink">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="h-4 w-4 accent-ink"
                />
                <span>Active immediately</span>
              </label>

              <div className="sm:col-span-2 lg:col-span-4">
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[44px] rounded-full bg-pricing-blue px-5 text-[13px] font-medium text-gallery-white hover:bg-apple-blue disabled:opacity-50"
                >
                  {busy ? "Saving..." : "Save Discount Code"}
                </button>
              </div>
            </form>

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
          </SectionCard>

          <SectionCard title="Saved Discount Codes">
            {loadingCoupons ? (
              <p className="text-[13px] text-slate">Loading coupons...</p>
            ) : coupons.length === 0 ? (
              <p className="text-[13px] text-slate">
                No discount codes created yet. Create one above to enable promo codes at checkout.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-[16px] border border-hairline-silver">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-hairline-silver bg-studio-mist text-[12px] font-semibold text-slate">
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Discount</th>
                      <th className="px-4 py-3">Min Order</th>
                      <th className="px-4 py-3">Uses</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline-silver bg-gallery-white">
                    {coupons.map((c) => (
                      <tr key={c.code}>
                        <td className="px-4 py-3">
                          <p className="font-mono font-semibold text-ink">{c.code}</p>
                          {c.descriptionEn && (
                            <p className="text-[12px] text-slate">{c.descriptionEn}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 font-medium tabular-nums text-ink">
                          {c.discountType === "percentage"
                            ? `${c.discountValue}%${c.maxDiscountSen ? ` (max ${formatSenToMyr(c.maxDiscountSen)})` : ""}`
                            : formatSenToMyr(c.discountValue)}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-slate">
                          {formatSenToMyr(c.minOrderSen)}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-slate">
                          {c.usageLimit ? `${c.usedCount} / ${c.usageLimit}` : `${c.usedCount} / ∞`}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`text-[12px] font-semibold ${
                              c.active ? "text-ink" : "text-launch-orange"
                            }`}
                          >
                            {c.active ? "Active" : "Paused"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleToggleCoupon(c)}
                              className="min-h-[36px] rounded-full border border-hairline-silver px-3 text-[12px] font-medium text-ink hover:bg-studio-mist"
                            >
                              {c.active ? "Pause" : "Activate"}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setDeleteTarget(c.code)}
                              className="min-h-[36px] rounded-full border border-hairline-silver px-3 text-[12px] font-medium text-launch-orange hover:bg-studio-mist"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>
      ) : (
        <SectionCard
          title="Product Promotional Pricing"
          description={`Manage compare-at (original) prices and promotional MYR prices across your catalog (${activePromos} active promotion(s)). Click Save Changes in the top bar after editing.`}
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
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete discount code "${deleteTarget ?? ""}"?`}
        description="Customers will no longer be able to apply this coupon code at checkout."
        confirmLabel="Yes, Delete Code"
        cancelLabel="Cancel"
        onConfirm={() => void handleDeleteCoupon()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
