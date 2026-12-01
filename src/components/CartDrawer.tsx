"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { useLanguage } from "@/context/LanguageContext";
import { formatSenToMyr } from "@/lib/productEngine";
import {
  MALAYSIA_STATES,
  type ShippingQuoteResult,
} from "@/lib/shippingEngine";

export function CartDrawer() {
  const { lang } = useLanguage();
  const {
    storedItems,
    validatedCart,
    validating,
    validationError,
    drawerOpen,
    openDrawer: _openDrawer,
    closeDrawer,
    updateQuantity,
    removeItem,
    clearCart,
    refreshValidation,
  } = useCart();

  void _openDrawer;

  const drawerRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const [shippingState, setShippingState] = useState("");
  const [shippingPostcode, setShippingPostcode] = useState("");
  const [quotingShipping, setQuotingShipping] = useState(false);
  const [shippingQuote, setShippingQuote] = useState<ShippingQuoteResult | null>(
    null
  );
  const [shippingError, setShippingError] = useState<string | null>(null);

  // Reset stale shipping quote whenever cart subtotal or items change
  const currentSubtotal = validatedCart?.subtotalSen ?? 0;
  useEffect(() => {
    setShippingQuote(null);
    setShippingError(null);
  }, [currentSubtotal, storedItems.length]);

  // Accessible Escape + Tab focus trap + scroll lock (R-26, R-32)
  useEffect(() => {
    if (!drawerOpen) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const rafId = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus({ preventScroll: true });
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDrawer();
        return;
      }
      if (event.key !== "Tab" || !drawerRef.current) return;
      const focusables = drawerRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
  }, [drawerOpen, closeDrawer]);

  const handleEstimateShipping = async () => {
    setQuotingShipping(true);
    setShippingError(null);
    setShippingQuote(null);
    try {
      const response = await fetch("/api/shipping/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          state: shippingState || null,
          postcode: shippingPostcode.trim() || null,
          items: storedItems,
        }),
        cache: "no-store",
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        quote?: ShippingQuoteResult;
        error?: string;
        messageMs?: string;
        messageEn?: string;
      };

      if (!response.ok || !payload.ok || !payload.quote) {
        setShippingError(
          (lang === "ms" ? payload.messageMs : payload.messageEn) ||
            payload.error ||
            (lang === "ms"
              ? "Tidak dapat mengira kadar penghantaran buat masa ini."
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

  if (!drawerOpen) return null;

  const lineItems = validatedCart?.items ?? [];
  const hasItems = storedItems.length > 0;
  const hasInvalidItems = Boolean(validatedCart?.hasInvalidItems);
  const canEstimateShipping =
    hasItems &&
    !validating &&
    !validationError &&
    !hasInvalidItems &&
    (validatedCart?.validItemCount ?? 0) > 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        tabIndex={-1}
        aria-label={lang === "ms" ? "Tutup troli beli-belah" : "Close shopping bag"}
        onClick={closeDrawer}
        className="fixed inset-0 border-0 bg-ink/40 p-0"
      />

      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-drawer-title"
        data-lenis-prevent
        className="relative z-10 flex h-full w-full max-w-[440px] flex-col border-l border-hairline-silver bg-gallery-white text-ink"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-3 border-b border-hairline-silver px-5 py-4">
          <div>
            <h2
              id="cart-drawer-title"
              className="text-[19px] font-semibold tracking-[-0.015em] text-ink"
            >
              {lang === "ms" ? "Troli Beli-Belah" : "Shopping Bag"}
            </h2>
            <p className="text-[12px] text-slate tabular-nums">
              {validating
                ? lang === "ms"
                  ? "Menyemak stok & harga terkini..."
                  : "Verifying live stock & prices..."
                : `${validatedCart?.totalQuantity ?? 0} ${
                    lang === "ms" ? "item sah" : "valid item(s)"
                  }`}
            </p>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={closeDrawer}
            aria-label={lang === "ms" ? "Tutup troli" : "Close bag"}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-steel bg-gallery-white text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M4 4L12 12M12 4L4 12"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {validationError && (
            <div
              role="alert"
              className="mb-4 rounded-[20px] border border-launch-orange bg-studio-mist p-4"
            >
              <p className="text-[13px] font-medium text-launch-orange">
                {validationError}
              </p>
              <button
                type="button"
                onClick={() => void refreshValidation()}
                className="mt-3 min-h-[44px] rounded-full bg-ink px-4 text-[13px] font-medium text-gallery-white transition-colors hover:bg-ink/85"
              >
                {lang === "ms" ? "Cuba semak semula" : "Retry verification"}
              </button>
            </div>
          )}

          {!hasItems ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <p className="text-[18px] font-semibold tracking-[-0.015em] text-ink">
                {lang === "ms"
                  ? "Troli beli-belah anda masih kosong."
                  : "Your shopping bag is empty."}
              </p>
              <p className="type-body-small mt-2 max-w-[32ch] text-slate">
                {lang === "ms"
                  ? "Lihat koleksi charm, manik DIY, dan keychain yang tersedia untuk pembelian laman web."
                  : "Browse charms, DIY beads, and keychains available for direct website purchase."}
              </p>
              <Link
                href="/products"
                onClick={closeDrawer}
                className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-6 py-2.5 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
              >
                {lang === "ms" ? "Lihat Katalog Produk" : "Browse Product Catalog"}
              </Link>
            </div>
          ) : validating && lineItems.length === 0 ? (
            <div aria-busy="true" className="space-y-4">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="rounded-[20px] border border-hairline-silver bg-studio-mist p-4"
                >
                  <div className="h-4 w-2/3 rounded bg-control-gray" />
                  <div className="mt-2 h-3 w-1/3 rounded bg-control-gray" />
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {lineItems.map((item) => {
                const name = lang === "ms" ? item.nameMs : item.nameEn;
                const variantName =
                  lang === "ms" ? item.variantNameMs : item.variantNameEn;
                const insufficientIssue = item.issues.find(
                  (iss) => iss.code === "INSUFFICIENT_STOCK"
                );
                const maxStockForStepper =
                  item.availableStock > 0 ? item.availableStock : undefined;

                return (
                  <article
                    key={item.itemKey}
                    className={`rounded-[20px] border p-4 ${
                      item.valid
                        ? "border-hairline-silver bg-gallery-white"
                        : "border-launch-orange bg-studio-mist"
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      {item.image ? (
                        <img
                          src={item.image}
                          alt={lang === "ms" ? item.imageAlt.ms : item.imageAlt.en}
                          width={80}
                          height={60}
                          className="h-[60px] w-[80px] shrink-0 rounded-[10px] bg-studio-mist object-cover"
                        />
                      ) : (
                        <div className="flex h-[60px] w-[80px] shrink-0 items-center justify-center rounded-[10px] bg-control-gray text-[11px] font-medium text-disabled-ink">
                          N/A
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        {item.slug ? (
                          <Link
                            href={`/products/${item.slug}`}
                            onClick={closeDrawer}
                            className="block text-[15px] font-semibold leading-snug text-ink transition-colors hover:text-apple-blue"
                          >
                            {name}
                          </Link>
                        ) : (
                          <p className="text-[15px] font-semibold leading-snug text-ink">
                            {name}
                          </p>
                        )}

                        {variantName && (
                          <p className="mt-0.5 text-[13px] text-slate">
                            {variantName}
                          </p>
                        )}

                        {item.customOptionLabels.length > 0 && (
                          <ul className="mt-1.5 space-y-0.5 text-[12px] text-slate">
                            {item.customOptionLabels.map((opt) => (
                              <li key={opt.optionId} className="break-words">
                                {`${lang === "ms" ? opt.labelMs : opt.labelEn}: ${opt.value}`}
                              </li>
                            ))}
                          </ul>
                        )}

                        {item.unitPriceSen !== null && (
                          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                            <span className="text-[13px] text-slate tabular-nums">
                              {`${formatSenToMyr(item.unitPriceSen)} × ${item.quantity}`}
                            </span>
                            <span className="text-[15px] font-semibold text-ink tabular-nums">
                              {formatSenToMyr(item.lineSubtotalSen)}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {item.issues.length > 0 && (
                      <div role="alert" className="mt-3 space-y-1.5 border-t border-hairline-silver pt-3">
                        {item.issues.map((issue, idx) => (
                          <p
                            key={`${issue.code}-${idx}`}
                            className="text-[12px] font-medium text-launch-orange"
                          >
                            {lang === "ms" ? issue.messageMs : issue.messageEn}
                          </p>
                        ))}
                        {insufficientIssue &&
                          typeof insufficientIssue.maxAvailableStock === "number" &&
                          insufficientIssue.maxAvailableStock > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateQuantity(
                                  item.itemKey,
                                  insufficientIssue.maxAvailableStock!,
                                  insufficientIssue.maxAvailableStock!
                                )
                              }
                              className="mt-1 inline-flex min-h-[44px] items-center text-[13px] font-medium text-apple-blue underline-offset-4 hover:underline"
                            >
                              {lang === "ms"
                                ? `Laraskan kuantiti kepada ${insufficientIssue.maxAvailableStock}`
                                : `Adjust quantity to ${insufficientIssue.maxAvailableStock}`}
                            </button>
                          )}
                      </div>
                    )}

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-hairline-silver pt-3">
                      <div
                        role="group"
                        aria-label={
                          lang === "ms"
                            ? `Kuantiti untuk ${name}`
                            : `Quantity for ${name}`
                        }
                        className="inline-flex items-center gap-1"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(
                              item.itemKey,
                              item.quantity - 1,
                              maxStockForStepper
                            )
                          }
                          aria-label={
                            lang === "ms"
                              ? `Kurangkan kuantiti ${name}`
                              : `Decrease quantity of ${name}`
                          }
                          className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full border border-steel bg-gallery-white text-[16px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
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
                              maxStockForStepper
                            )
                          }
                          aria-label={
                            lang === "ms"
                              ? `Tambah kuantiti ${name}`
                              : `Increase quantity of ${name}`
                          }
                          className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full border border-steel bg-gallery-white text-[16px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray disabled:border-hairline-silver disabled:bg-control-gray disabled:text-disabled-ink"
                        >
                          +
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeItem(item.itemKey)}
                        className="inline-flex min-h-[44px] items-center rounded-full px-3 text-[13px] font-medium text-slate transition-colors hover:bg-studio-mist hover:text-launch-orange"
                      >
                        {lang === "ms" ? "Buang" : "Remove"}
                      </button>
                    </div>
                  </article>
                );
              })}

              {hasItems && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={clearCart}
                    className="inline-flex min-h-[44px] items-center text-[13px] font-medium text-slate underline-offset-4 transition-colors hover:text-launch-orange hover:underline"
                  >
                    {lang === "ms" ? "Kosongkan troli" : "Clear bag"}
                  </button>
                </div>
              )}

              {/* Authoritative Shipping Quote Estimator */}
              {canEstimateShipping && (
                <div className="rounded-[20px] border border-hairline-silver bg-studio-mist p-4 space-y-3">
                  <p className="text-[13px] font-semibold text-ink">
                    {lang === "ms"
                      ? "Anggaran Penghantaran (Malaysia)"
                      : "Shipping Estimate (Malaysia)"}
                  </p>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="cart-shipping-state"
                        className="mb-1 block text-[12px] font-medium text-ink"
                      >
                        {lang === "ms" ? "Negeri" : "State"}
                      </label>
                      <select
                        id="cart-shipping-state"
                        value={shippingState}
                        onChange={(e) => {
                          setShippingState(e.target.value);
                          setShippingQuote(null);
                          setShippingError(null);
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
                        htmlFor="cart-shipping-postcode"
                        className="mb-1 block text-[12px] font-medium text-ink"
                      >
                        {lang === "ms" ? "Poskod (5 digit)" : "Postcode (5 digits)"}
                      </label>
                      <input
                        id="cart-shipping-postcode"
                        type="text"
                        inputMode="numeric"
                        maxLength={5}
                        value={shippingPostcode}
                        onChange={(e) => {
                          setShippingPostcode(
                            e.target.value.replace(/\D/g, "").slice(0, 5)
                          );
                          setShippingQuote(null);
                          setShippingError(null);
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
                      (!shippingState && shippingPostcode.trim().length === 0)
                    }
                    onClick={() => void handleEstimateShipping()}
                    className="min-h-[44px] w-full rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-paper-frost active:bg-control-gray disabled:border-hairline-silver disabled:bg-control-gray disabled:text-disabled-ink"
                  >
                    {quotingShipping
                      ? lang === "ms"
                        ? "Mengira penghantaran..."
                        : "Calculating shipping..."
                      : lang === "ms"
                        ? "Kira Penghantaran"
                        : "Calculate Shipping"}
                  </button>

                  {shippingError && (
                    <p
                      role="alert"
                      className="text-[12px] font-medium text-launch-orange"
                    >
                      {shippingError}
                    </p>
                  )}

                  {shippingQuote && (
                    <div
                      aria-live="polite"
                      className="rounded-[10px] border border-hairline-silver bg-gallery-white p-3 space-y-1"
                    >
                      <div className="flex items-baseline justify-between gap-2 text-[13px]">
                        <span className="font-medium text-ink">
                          {lang === "ms"
                            ? shippingQuote.zoneNameMs
                            : shippingQuote.zoneNameEn}
                        </span>
                        <span className="font-semibold text-ink tabular-nums">
                          {shippingQuote.freeShippingApplied
                            ? lang === "ms"
                              ? "Percuma"
                              : "Free"
                            : formatSenToMyr(shippingQuote.shippingSen)}
                        </span>
                      </div>
                      <p className="text-[12px] leading-relaxed text-slate">
                        {lang === "ms"
                          ? shippingQuote.explanationMs
                          : shippingQuote.explanationEn}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        {hasItems && (
          <div className="border-t border-hairline-silver bg-paper-frost px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3">
            <div className="space-y-1.5 text-[14px]">
              <div className="flex items-baseline justify-between">
                <span className="text-slate">
                  {lang === "ms" ? "Subjumlah (MYR)" : "Subtotal (MYR)"}
                </span>
                <span className="font-semibold text-ink tabular-nums">
                  {formatSenToMyr(validatedCart?.subtotalSen ?? 0)}
                </span>
              </div>

              {shippingQuote && (
                <>
                  <div className="flex items-baseline justify-between">
                    <span className="text-slate">
                      {lang === "ms" ? "Penghantaran" : "Shipping"}
                    </span>
                    <span className="font-medium text-ink tabular-nums">
                      {shippingQuote.freeShippingApplied
                        ? lang === "ms"
                          ? "Percuma"
                          : "Free"
                        : formatSenToMyr(shippingQuote.shippingSen)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-hairline-silver pt-2 text-[16px]">
                    <span className="font-semibold text-ink">
                      {lang === "ms" ? "Anggaran Jumlah" : "Estimated Total"}
                    </span>
                    <span className="font-semibold text-ink tabular-nums">
                      {formatSenToMyr(shippingQuote.totalWithShippingSen)}
                    </span>
                  </div>
                </>
              )}
            </div>

            {hasInvalidItems && (
              <p role="alert" className="text-[12px] font-medium text-launch-orange">
                {lang === "ms"
                  ? "Sila selesaikan atau buang item bertanda di atas."
                  : "Please resolve or remove flagged items above."}
              </p>
            )}

            {canEstimateShipping ? (
              <div className="space-y-2">
                <Link
                  href="/checkout"
                  onClick={closeDrawer}
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-pricing-blue px-5 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue"
                >
                  {lang === "ms"
                    ? "Teruskan ke Pembayaran Bayarcash"
                    : "Proceed to Bayarcash Checkout"}
                </Link>
                <Link
                  href="/cart"
                  onClick={closeDrawer}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full border border-steel bg-gallery-white px-5 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist"
                >
                  {lang === "ms" ? "Lihat Halaman Troli Penuh" : "View Full Shopping Bag"}
                </Link>
              </div>
            ) : (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-control-gray px-5 text-[14px] font-medium text-disabled-ink"
                >
                  {lang === "ms"
                    ? "Selesaikan Troli untuk Pembayaran"
                    : "Resolve Bag to Checkout"}
                </button>
                <Link
                  href="/cart"
                  onClick={closeDrawer}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full border border-steel bg-gallery-white px-5 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist"
                >
                  {lang === "ms" ? "Buka Halaman Troli" : "Open Full Bag"}
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
