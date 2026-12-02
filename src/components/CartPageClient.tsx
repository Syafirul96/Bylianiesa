"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { useLanguage } from "@/context/LanguageContext";
import type { CouponEvaluationSuccess } from "@/lib/couponEngine";
import { formatSenToMyr } from "@/lib/productEngine";
import {
  MALAYSIA_STATES,
  type ShippingQuoteResult,
} from "@/lib/shippingEngine";

export function CartPageClient() {
  const { lang } = useLanguage();
  const {
    hydrated,
    storedItems,
    validatedCart,
    validating,
    validationError,
    updateQuantity,
    removeItem,
    clearCart,
    refreshValidation,
  } = useCart();

  const [couponInput, setCouponInput] = useState("");
  const [couponLoading, setCouponLoading] = useState(false);
  const [appliedCoupon, setAppliedCoupon] =
    useState<CouponEvaluationSuccess | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);

  const [shippingState, setShippingState] = useState("");
  const [shippingPostcode, setShippingPostcode] = useState("");
  const [quotingShipping, setQuotingShipping] = useState(false);
  const [shippingQuote, setShippingQuote] = useState<ShippingQuoteResult | null>(
    null
  );
  const [shippingError, setShippingError] = useState<string | null>(null);

  const currentSubtotal = validatedCart?.subtotalSen ?? 0;

  useEffect(() => {
    setShippingQuote(null);
    setShippingError(null);
    setAppliedCoupon(null);
  }, [currentSubtotal, storedItems.length]);

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setCouponLoading(true);
    setCouponError(null);
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, items: storedItems }),
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        coupon?: CouponEvaluationSuccess;
        messageMs?: string;
        messageEn?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.coupon) {
        setAppliedCoupon(null);
        setCouponError(
          (lang === "ms" ? data.messageMs : data.messageEn) ||
            data.error ||
            (lang === "ms" ? "Kod diskaun tidak sah." : "Invalid discount code.")
        );
        return;
      }
      setAppliedCoupon(data.coupon);
      setShippingQuote(null);
    } catch {
      setCouponError(
        lang === "ms"
          ? "Ralat rangkaian semasa menyemak kod diskaun."
          : "Network error while validating discount code."
      );
    } finally {
      setCouponLoading(false);
    }
  };

  const handleEstimateShipping = async () => {
    setQuotingShipping(true);
    setShippingError(null);
    setShippingQuote(null);
    try {
      const res = await fetch("/api/shipping/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          state: shippingState || null,
          postcode: shippingPostcode.trim() || null,
          couponCode: appliedCoupon?.code ?? null,
          items: storedItems,
        }),
        cache: "no-store",
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        quote?: ShippingQuoteResult;
        error?: string;
        messageMs?: string;
        messageEn?: string;
      };
      if (!res.ok || !payload.ok || !payload.quote) {
        setShippingError(
          (lang === "ms" ? payload.messageMs : payload.messageEn) ||
            payload.error ||
            (lang === "ms"
              ? "Tidak dapat mengira penghantaran buat masa ini."
              : "Unable to calculate shipping right now.")
        );
        return;
      }
      setShippingQuote(payload.quote);
    } catch {
      setShippingError(
        lang === "ms"
          ? "Ralat rangkaian semasa mengira penghantaran."
          : "Network error while calculating shipping."
      );
    } finally {
      setQuotingShipping(false);
    }
  };

  const items = validatedCart?.items ?? [];
  const hasInvalidItems = Boolean(validatedCart?.hasInvalidItems);
  const canCheckout =
    hydrated &&
    !validating &&
    !validationError &&
    storedItems.length > 0 &&
    !hasInvalidItems &&
    (validatedCart?.validItemCount ?? 0) > 0;

  const discountSen = appliedCoupon?.discountSen ?? 0;
  const discountedSubtotalSen = Math.max(0, currentSubtotal - discountSen);
  const grandTotalSen =
    discountedSubtotalSen + (shippingQuote ? shippingQuote.shippingSen : 0);

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[1160px] px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="type-kicker text-ink">
              {lang === "ms" ? "Troli Beli-Belah" : "Shopping Bag"}
            </p>
            <h1 className="type-section-heading mt-2 text-ink">
              {lang === "ms" ? "Semak Item Anda" : "Review Your Bag"}
            </h1>
          </div>
          <Link
            href="/products"
            className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 hover:underline"
          >
            {lang === "ms" ? "Teruskan membeli-belah" : "Continue shopping"}
          </Link>
        </div>

        {validationError && (
          <div
            role="alert"
            className="mt-6 rounded-[20px] border border-launch-orange bg-studio-mist p-4 text-[13px] text-launch-orange"
          >
            <p className="font-semibold">{validationError}</p>
            <button
              type="button"
              onClick={() => void refreshValidation()}
              className="mt-3 inline-flex min-h-[44px] items-center rounded-full bg-ink px-4 text-[13px] font-medium text-gallery-white"
            >
              {lang === "ms" ? "Semak semula troli" : "Retry verification"}
            </button>
          </div>
        )}

        {!hydrated ? (
          <div aria-busy="true" className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="rounded-[24px] border border-hairline-silver bg-studio-mist p-6"
                >
                  <div className="h-4 w-1/2 rounded bg-control-gray" />
                  <div className="mt-3 h-3 w-1/3 rounded bg-control-gray" />
                </div>
              ))}
            </div>
            <div className="rounded-[28px] border border-hairline-silver bg-studio-mist p-6 lg:col-span-5">
              <div className="h-5 w-1/3 rounded bg-control-gray" />
              <div className="mt-4 h-10 w-full rounded bg-control-gray" />
            </div>
          </div>
        ) : storedItems.length === 0 ? (
          <div className="mt-8 rounded-[28px] border border-hairline-silver bg-studio-mist px-6 py-16 text-center">
            <p className="text-[20px] font-semibold text-ink">
              {lang === "ms"
                ? "Troli beli-belah anda kosong"
                : "Your shopping bag is empty"}
            </p>
            <p className="mx-auto mt-2 max-w-[44ch] text-[14px] text-slate">
              {lang === "ms"
                ? "Teroka katalog produk Bylianiesa untuk menambah charm, manik DIY, atau keychain."
                : "Browse the Bylianiesa catalog to add charms, DIY beads, or keychains."}
            </p>
            <div className="mt-6">
              <Link
                href="/products"
                className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-pricing-blue px-6 text-[14px] font-medium text-gallery-white hover:bg-apple-blue"
              >
                {lang === "ms" ? "Lihat Katalog Produk" : "Browse Catalog"}
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
            <div className="space-y-4 lg:col-span-7">
              {validating && items.length === 0 ? (
                <div aria-busy="true" className="space-y-4">
                  {[0, 1].map((idx) => (
                    <div
                      key={idx}
                      className="rounded-[24px] border border-hairline-silver bg-studio-mist p-5"
                    >
                      <div className="h-4 w-1/2 rounded bg-control-gray" />
                      <div className="mt-2 h-3 w-1/3 rounded bg-control-gray" />
                    </div>
                  ))}
                </div>
              ) : (
                items.map((item) => {
                  const name = lang === "ms" ? item.nameMs : item.nameEn;
                  const variantName =
                    lang === "ms" ? item.variantNameMs : item.variantNameEn;
                  const maxStock =
                    item.availableStock > 0 ? item.availableStock : undefined;

                  return (
                    <article
                      key={item.itemKey}
                      className={`rounded-[24px] border p-5 ${
                        item.valid
                          ? "border-hairline-silver bg-gallery-white"
                          : "border-launch-orange bg-studio-mist"
                      }`}
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                        {item.image && (
                          <img
                            src={item.image}
                            alt={lang === "ms" ? item.imageAlt.ms : item.imageAlt.en}
                            width={112}
                            height={84}
                            className="h-[84px] w-[112px] shrink-0 rounded-[14px] border border-hairline-silver bg-studio-mist object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              {item.slug ? (
                                <Link
                                  href={`/products/${item.slug}`}
                                  className="text-[16px] font-semibold text-ink hover:text-apple-blue"
                                >
                                  {name}
                                </Link>
                              ) : (
                                <p className="text-[16px] font-semibold text-ink">{name}</p>
                              )}
                              {variantName && (
                                <p className="mt-0.5 text-[13px] text-slate">
                                  {variantName}
                                </p>
                              )}
                            </div>
                            <p className="text-[16px] font-semibold tabular-nums text-ink">
                              {item.unitPriceSen !== null
                                ? formatSenToMyr(item.lineSubtotalSen)
                                : "-"}
                            </p>
                          </div>

                          {item.customOptionLabels.length > 0 && (
                            <ul className="mt-2 space-y-0.5 text-[12px] text-slate">
                              {item.customOptionLabels.map((opt) => (
                                <li key={opt.optionId}>
                                  {`${lang === "ms" ? opt.labelMs : opt.labelEn}: ${opt.value}`}
                                </li>
                              ))}
                            </ul>
                          )}

                          {item.issues.length > 0 && (
                            <div role="alert" className="mt-2 space-y-1.5">
                              {item.issues.map((iss, idx) => (
                                <p
                                  key={`${iss.code}-${idx}`}
                                  className="text-[12px] font-medium text-launch-orange"
                                >
                                  {lang === "ms" ? iss.messageMs : iss.messageEn}
                                </p>
                              ))}
                              {item.availableStock > 0 &&
                                item.quantity > item.availableStock && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateQuantity(
                                        item.itemKey,
                                        item.availableStock,
                                        item.availableStock
                                      )
                                    }
                                    className="inline-flex min-h-[44px] items-center rounded-full border border-launch-orange bg-gallery-white px-3.5 text-[12px] font-semibold text-launch-orange hover:bg-studio-mist"
                                  >
                                    {lang === "ms"
                                      ? `Laraskan kuantiti kepada ${item.availableStock}`
                                      : `Adjust quantity to ${item.availableStock}`}
                                  </button>
                                )}
                            </div>
                          )}

                          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-hairline-silver pt-3">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuantity(
                                    item.itemKey,
                                    item.quantity - 1,
                                    maxStock
                                  )
                                }
                                aria-label={
                                  lang === "ms"
                                    ? `Kurangkan kuantiti ${name}`
                                    : `Decrease quantity of ${name}`
                                }
                                className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full border border-steel bg-gallery-white text-[16px] text-ink hover:bg-studio-mist"
                              >
                                -
                              </button>
                              <span className="min-w-[32px] text-center text-[14px] font-semibold tabular-nums text-ink">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={
                                  !item.valid ||
                                  (item.availableStock > 0 &&
                                    item.quantity >= item.availableStock)
                                }
                                onClick={() =>
                                  updateQuantity(
                                    item.itemKey,
                                    item.quantity + 1,
                                    maxStock
                                  )
                                }
                                aria-label={
                                  lang === "ms"
                                    ? `Tambah kuantiti ${name}`
                                    : `Increase quantity of ${name}`
                                }
                                className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full border border-steel bg-gallery-white text-[16px] text-ink hover:bg-studio-mist disabled:opacity-45"
                              >
                                +
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => removeItem(item.itemKey)}
                              className="inline-flex min-h-[44px] items-center rounded-full px-3 text-[13px] font-medium text-slate hover:bg-studio-mist hover:text-launch-orange"
                            >
                              {lang === "ms" ? "Buang" : "Remove"}
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}

              {items.length > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={clearCart}
                    className="inline-flex min-h-[44px] items-center text-[13px] font-medium text-slate underline-offset-4 hover:text-launch-orange hover:underline"
                  >
                    {lang === "ms" ? "Kosongkan troli" : "Clear bag"}
                  </button>
                </div>
              )}
            </div>

            <aside className="space-y-5 rounded-[28px] border border-hairline-silver bg-studio-mist p-6 sm:p-7 lg:sticky lg:top-20 lg:col-span-5">
              <h2 className="text-[20px] font-semibold text-ink">
                {lang === "ms" ? "Ringkasan Troli" : "Bag Summary"}
              </h2>

              {/* Coupon Code Estimator */}
              <div className="space-y-2 border-t border-hairline-silver pt-4">
                <label
                  htmlFor="cart-coupon-input"
                  className="block text-[13px] font-medium text-ink"
                >
                  {lang === "ms" ? "Kod Diskaun / Kupon" : "Discount / Coupon Code"}
                </label>
                <div className="flex gap-2">
                  <input
                    id="cart-coupon-input"
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder={lang === "ms" ? "Masukkan kod" : "Enter code"}
                    className="min-h-[46px] flex-1 rounded-[10px] border border-steel bg-gallery-white px-3.5 font-mono text-[14px] uppercase text-ink placeholder:text-slate"
                  />
                  <button
                    type="button"
                    disabled={couponLoading || !couponInput.trim() || !canCheckout}
                    onClick={() => void handleApplyCoupon()}
                    className="min-h-[46px] shrink-0 rounded-full border border-ink bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-control-gray disabled:opacity-45"
                  >
                    {couponLoading
                      ? "..."
                      : lang === "ms"
                        ? "Guna"
                        : "Apply"}
                  </button>
                </div>
                {couponError && (
                  <p role="alert" className="text-[12px] font-medium text-launch-orange">
                    {couponError}
                  </p>
                )}
                {appliedCoupon && (
                  <div className="flex items-center justify-between gap-2 rounded-[12px] border border-hairline-silver bg-gallery-white px-3 py-1 text-[12px]">
                    <span className="font-semibold text-ink">
                      {`${appliedCoupon.code} (-${formatSenToMyr(appliedCoupon.discountSen)})`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCoupon(null);
                        setCouponInput("");
                      }}
                      className="inline-flex min-h-[44px] items-center px-2 text-slate hover:text-launch-orange"
                    >
                      {lang === "ms" ? "Buang" : "Remove"}
                    </button>
                  </div>
                )}
              </div>

              {/* Malaysia Shipping Estimator */}
              <div className="space-y-3 border-t border-hairline-silver pt-4">
                <p className="text-[13px] font-semibold text-ink">
                  {lang === "ms"
                    ? "Anggaran Penghantaran Malaysia"
                    : "Malaysia Shipping Estimate"}
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="cart-page-state"
                      className="mb-1 block text-[12px] font-medium text-ink"
                    >
                      {lang === "ms" ? "Negeri" : "State"}
                    </label>
                    <select
                      id="cart-page-state"
                      value={shippingState}
                      onChange={(e) => {
                        setShippingState(e.target.value);
                        setShippingQuote(null);
                      }}
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
                    >
                      <option value="">
                        {lang === "ms" ? "Pilih negeri" : "Select state"}
                      </option>
                      {MALAYSIA_STATES.map((st) => (
                        <option key={st.code} value={st.code}>
                          {lang === "ms" ? st.nameMs : st.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="cart-page-postcode"
                      className="mb-1 block text-[12px] font-medium text-ink"
                    >
                      {lang === "ms" ? "Poskod" : "Postcode"}
                    </label>
                    <input
                      id="cart-page-postcode"
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      value={shippingPostcode}
                      onChange={(e) => {
                        setShippingPostcode(e.target.value.replace(/\D/g, "").slice(0, 5));
                        setShippingQuote(null);
                      }}
                      placeholder="43000"
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] tabular-nums text-ink placeholder:text-slate"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={
                    quotingShipping ||
                    !canCheckout ||
                    (!shippingState && shippingPostcode.length !== 5)
                  }
                  onClick={() => void handleEstimateShipping()}
                  className="min-h-[44px] w-full rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-paper-frost disabled:opacity-45"
                >
                  {quotingShipping
                    ? lang === "ms"
                      ? "Mengira..."
                      : "Calculating..."
                    : lang === "ms"
                      ? "Kira Anggaran Pos"
                      : "Calculate Shipping"}
                </button>
                {shippingError && (
                  <p role="alert" className="text-[12px] font-medium text-launch-orange">
                    {shippingError}
                  </p>
                )}
              </div>

              {/* Totals */}
              <div className="space-y-2 border-t border-hairline-silver pt-4 text-[14px]">
                <div className="flex justify-between">
                  <span className="text-slate">
                    {lang === "ms" ? "Subjumlah" : "Subtotal"}
                  </span>
                  <span className="font-semibold tabular-nums text-ink">
                    {formatSenToMyr(currentSubtotal)}
                  </span>
                </div>
                {discountSen > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate">
                      {lang === "ms"
                        ? `Kupon (${appliedCoupon?.code})`
                        : `Coupon (${appliedCoupon?.code})`}
                    </span>
                    <span className="font-semibold tabular-nums text-launch-orange">
                      {`-${formatSenToMyr(discountSen)}`}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate">
                    {lang === "ms" ? "Penghantaran" : "Shipping"}
                  </span>
                  <span className="tabular-nums text-ink">
                    {shippingQuote
                      ? shippingQuote.freeShippingApplied
                        ? lang === "ms"
                          ? "Percuma"
                          : "Free"
                        : formatSenToMyr(shippingQuote.shippingSen)
                      : lang === "ms"
                        ? "Dikira di checkout"
                        : "Calculated at checkout"}
                  </span>
                </div>
                <div className="flex justify-between border-t border-hairline-silver pt-3 text-[17px] font-semibold">
                  <span className="text-ink">
                    {lang === "ms" ? "Anggaran Jumlah" : "Estimated Total"}
                  </span>
                  <span className="tabular-nums text-ink">
                    {formatSenToMyr(grandTotalSen)}
                  </span>
                </div>
              </div>

              {canCheckout ? (
                <Link
                  href={
                    appliedCoupon
                      ? `/checkout?coupon=${encodeURIComponent(appliedCoupon.code)}`
                      : "/checkout"
                  }
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-pricing-blue px-6 text-[15px] font-medium text-gallery-white hover:bg-apple-blue"
                >
                  {lang === "ms"
                    ? "Teruskan ke Checkout Bayarcash"
                    : "Proceed to Bayarcash Checkout"}
                </Link>
              ) : (
                <button
                  type="button"
                  disabled
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-control-gray px-6 text-[14px] font-medium text-disabled-ink"
                >
                  {lang === "ms"
                    ? "Selesaikan item troli dahulu"
                    : "Resolve bag items first"}
                </button>
              )}
            </aside>
          </div>
        )}
      </section>
    </div>
  );
}
