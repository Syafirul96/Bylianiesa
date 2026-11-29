"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { useLanguage } from "@/context/LanguageContext";
import type { BayarcashChannelInfo } from "@/lib/bayarcashChannels";
import { formatSenToMyr } from "@/lib/productEngine";
import {
  MALAYSIA_STATES,
  type ShippingQuoteResult,
} from "@/lib/shippingEngine";

interface ChannelsResponse {
  ok?: boolean;
  configured?: boolean;
  sandbox?: boolean;
  channels?: BayarcashChannelInfo[];
}

export function CheckoutClient() {
  const { lang } = useLanguage();
  const {
    hydrated,
    storedItems,
    validatedCart,
    validating,
    validationError,
    refreshValidation,
  } = useCart();

  const [channelsLoading, setChannelsLoading] = useState(true);
  const [bayarcashConfigured, setBayarcashConfigured] = useState(false);
  const [bayarcashSandbox, setBayarcashSandbox] = useState(false);
  const [channels, setChannels] = useState<BayarcashChannelInfo[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState<number | null>(null);

  // Customer & shipping fields
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [shippingAddressLine1, setShippingAddressLine1] = useState("");
  const [shippingAddressLine2, setShippingAddressLine2] = useState("");
  const [shippingCity, setShippingCity] = useState("");
  const [shippingState, setShippingState] = useState("");
  const [shippingPostcode, setShippingPostcode] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");

  // Shipping quote state
  const [quotingShipping, setQuotingShipping] = useState(false);
  const [shippingQuote, setShippingQuote] = useState<ShippingQuoteResult | null>(
    null
  );
  const [shippingError, setShippingError] = useState<string | null>(null);

  // Checkout submit state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setChannelsLoading(true);
    fetch("/api/payments/bayarcash/channels", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: ChannelsResponse) => {
        if (!active) return;
        const list = Array.isArray(data.channels) ? data.channels : [];
        setBayarcashConfigured(Boolean(data.configured));
        setBayarcashSandbox(Boolean(data.sandbox));
        setChannels(list);
        if (list.length > 0) {
          setSelectedChannelId((prev) =>
            prev && list.some((c) => c.id === prev) ? prev : list[0].id
          );
        }
      })
      .catch(() => {
        if (!active) return;
        setBayarcashConfigured(false);
        setChannels([]);
      })
      .finally(() => {
        if (active) setChannelsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const currentSubtotal = validatedCart?.subtotalSen ?? 0;

  useEffect(() => {
    setShippingQuote(null);
    setShippingError(null);
  }, [currentSubtotal, storedItems.length, shippingState, shippingPostcode]);

  const handleCalculateShipping = async () => {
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

  const hasValidCart =
    hydrated &&
    !validating &&
    !validationError &&
    storedItems.length > 0 &&
    Boolean(validatedCart?.valid) &&
    (validatedCart?.validItemCount ?? 0) > 0;

  const canPay =
    hasValidCart &&
    bayarcashConfigured &&
    selectedChannelId !== null &&
    shippingQuote !== null &&
    !submitting;

  const activeStep = !hasValidCart
    ? 1
    : !shippingQuote || !customerName.trim() || !customerEmail.trim()
      ? 2
      : 3;

  const handleCheckoutSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError(null);
    if (!canPay || selectedChannelId === null) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout/bayarcash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: storedItems,
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          customerPhone: customerPhone.trim(),
          shippingAddressLine1: shippingAddressLine1.trim(),
          shippingAddressLine2: shippingAddressLine2.trim(),
          shippingCity: shippingCity.trim(),
          shippingState: shippingState || shippingQuote?.stateCode || "",
          shippingPostcode: shippingPostcode.trim(),
          customerNotes: customerNotes.trim(),
          paymentChannel: selectedChannelId,
        }),
        cache: "no-store",
      });

      const payload = (await res.json()) as {
        ok?: boolean;
        paymentUrl?: string;
        error?: string;
        messageMs?: string;
        messageEn?: string;
      };

      if (!res.ok || !payload.ok || !payload.paymentUrl) {
        setSubmitError(
          (lang === "ms" ? payload.messageMs : payload.messageEn) ||
            payload.error ||
            (lang === "ms"
              ? "Gagal memulakan pembayaran Bayarcash."
              : "Failed to initiate Bayarcash payment.")
        );
        return;
      }

      window.location.assign(payload.paymentUrl);
    } catch {
      setSubmitError(
        lang === "ms"
          ? "Ralat rangkaian semasa menyambung ke Bayarcash."
          : "Network error while connecting to Bayarcash."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[1160px] px-4 pb-16 pt-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="type-kicker text-ink">
              {lang === "ms" ? "Pembayaran Dalam Talian" : "Online Checkout"}
            </p>
            <h1 className="type-section-heading mt-2 text-ink">
              {lang === "ms"
                ? "Lengkapkan Pesanan Anda"
                : "Complete Your Order"}
            </h1>
          </div>
          <Link
            href="/products"
            className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 hover:underline"
          >
            {lang === "ms" ? "Teruskan membeli-belah" : "Continue shopping"}
          </Link>
        </div>

        {/* Clear 3-Step Checkout Progress */}
        <ol
          aria-label={lang === "ms" ? "Langkah pembayaran" : "Checkout progress"}
          className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          {[
            {
              step: 1,
              ms: "1. Semakan Troli",
              en: "1. Bag Review",
            },
            {
              step: 2,
              ms: "2. Alamat & Penghantaran",
              en: "2. Customer & Shipping",
            },
            {
              step: 3,
              ms: "3. Pembayaran Bayarcash",
              en: "3. Bayarcash Payment",
            },
          ].map((item) => {
            const reached = activeStep >= item.step;
            return (
              <li
                key={item.step}
                aria-current={activeStep === item.step ? "step" : undefined}
                className={`rounded-[14px] border px-4 py-3 text-[13px] font-semibold ${
                  reached
                    ? "border-ink bg-ink text-gallery-white"
                    : "border-hairline-silver bg-studio-mist text-slate"
                }`}
              >
                {lang === "ms" ? item.ms : item.en}
              </li>
            );
          })}
        </ol>

        {/* Empty Cart State */}
        {hydrated && storedItems.length === 0 ? (
          <div className="mt-8 rounded-[24px] border border-hairline-silver bg-studio-mist px-6 py-14 text-center">
            <p className="text-[20px] font-semibold text-ink">
              {lang === "ms" ? "Troli beli-belah anda kosong" : "Your bag is empty"}
            </p>
            <p className="mx-auto mt-2 max-w-[44ch] text-[14px] text-slate">
              {lang === "ms"
                ? "Pilih produk yang menyokong pembelian laman web daripada katalog untuk memulakan checkout Bayarcash."
                : "Add website-purchasable items from the catalog before proceeding to Bayarcash checkout."}
            </p>
            <div className="mt-6">
              <Link
                href="/products"
                className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-ink px-6 text-[14px] font-medium text-gallery-white"
              >
                {lang === "ms" ? "Lihat Katalog Produk" : "Browse Catalog"}
              </Link>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleCheckoutSubmit}
            className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start"
          >
            {/* Left Column: Customer, Shipping & Bayarcash Channel */}
            <div className="space-y-6 lg:col-span-7">
              {validationError && (
                <div
                  role="alert"
                  className="rounded-[18px] border border-[#FECACA] bg-[#FEF2F2] p-4 text-[13px] text-[#991B1B]"
                >
                  <p className="font-semibold">{validationError}</p>
                  <button
                    type="button"
                    onClick={() => void refreshValidation()}
                    className="mt-2 inline-flex min-h-[44px] items-center rounded-full border border-[#991B1B] px-4 text-[12px] font-medium text-[#991B1B]"
                  >
                    {lang === "ms" ? "Semak semula troli" : "Revalidate bag"}
                  </button>
                </div>
              )}

              {validatedCart?.hasInvalidItems && (
                <div
                  role="alert"
                  className="rounded-[18px] border border-[#FDE68A] bg-[#FFFBEB] p-4 text-[13px] text-[#92400E]"
                >
                  {lang === "ms"
                    ? "Terdapat item tidak sah atau melebihi stok dalam troli anda. Sila kemas kini troli terlebih dahulu."
                    : "Some items in your bag are unavailable or exceed stock. Please update your bag before paying."}
                </div>
              )}

              {/* Step 2: Customer & Shipping Form */}
              <div className="rounded-[24px] border border-hairline-silver bg-studio-mist p-5 sm:p-6">
                <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-ink">
                  {lang === "ms"
                    ? "Maklumat Pelanggan & Alamat Penghantaran"
                    : "Customer & Delivery Details"}
                </h2>

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="co-name"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      {lang === "ms" ? "Nama Penuh *" : "Full Name *"}
                    </label>
                    <input
                      id="co-name"
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      autoComplete="name"
                      className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="co-email"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      {lang === "ms" ? "Emel *" : "Email Address *"}
                    </label>
                    <input
                      id="co-email"
                      type="email"
                      required
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      autoComplete="email"
                      className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="co-phone"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      {lang === "ms"
                        ? "Nombor Telefon Malaysia *"
                        : "Malaysian Phone Number *"}
                    </label>
                    <input
                      id="co-phone"
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="0123456789"
                      autoComplete="tel"
                      className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] tabular-nums text-ink placeholder:text-slate"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="co-addr1"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      {lang === "ms" ? "Alamat Baris 1 *" : "Address Line 1 *"}
                    </label>
                    <input
                      id="co-addr1"
                      type="text"
                      required
                      value={shippingAddressLine1}
                      onChange={(e) => setShippingAddressLine1(e.target.value)}
                      autoComplete="address-line1"
                      className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="co-addr2"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      {lang === "ms"
                        ? "Alamat Baris 2 (Pilihan)"
                        : "Address Line 2 (Optional)"}
                    </label>
                    <input
                      id="co-addr2"
                      type="text"
                      value={shippingAddressLine2}
                      onChange={(e) => setShippingAddressLine2(e.target.value)}
                      autoComplete="address-line2"
                      className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="co-city"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      {lang === "ms" ? "Bandar *" : "City *"}
                    </label>
                    <input
                      id="co-city"
                      type="text"
                      required
                      value={shippingCity}
                      onChange={(e) => setShippingCity(e.target.value)}
                      autoComplete="address-level2"
                      className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="co-postcode"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      {lang === "ms" ? "Poskod (5 Digit) *" : "Postcode (5 Digits) *"}
                    </label>
                    <input
                      id="co-postcode"
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      required
                      value={shippingPostcode}
                      onChange={(e) =>
                        setShippingPostcode(e.target.value.replace(/[^0-9]/g, ""))
                      }
                      placeholder="50000"
                      autoComplete="postal-code"
                      className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] tabular-nums text-ink placeholder:text-slate"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="co-state"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      {lang === "ms" ? "Negeri (Malaysia) *" : "State (Malaysia) *"}
                    </label>
                    <select
                      id="co-state"
                      required
                      value={shippingState}
                      onChange={(e) => setShippingState(e.target.value)}
                      className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink"
                    >
                      <option value="">
                        {lang === "ms" ? "Pilih negeri..." : "Select state..."}
                      </option>
                      {MALAYSIA_STATES.map((st) => (
                        <option key={st.code} value={st.code}>
                          {lang === "ms" ? st.nameMs : st.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      disabled={
                        quotingShipping ||
                        !hasValidCart ||
                        (!shippingState && shippingPostcode.length !== 5)
                      }
                      onClick={() => void handleCalculateShipping()}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-ink bg-gallery-white px-5 text-[14px] font-medium text-ink transition-colors hover:bg-control-gray/70 disabled:opacity-50"
                    >
                      {quotingShipping
                        ? lang === "ms"
                          ? "Mengira kadar penghantaran..."
                          : "Calculating shipping..."
                        : lang === "ms"
                          ? "Kira Kadar Penghantaran"
                          : "Calculate Shipping Rate"}
                    </button>

                    {shippingError && (
                      <p
                        role="alert"
                        className="mt-2.5 text-[13px] font-medium text-launch-orange"
                      >
                        {shippingError}
                      </p>
                    )}

                    {shippingQuote && (
                      <div className="mt-3 rounded-[14px] border border-[#BBF7D0] bg-[#F0FDF4] p-3.5 text-[13px] text-[#166534]">
                        <p className="font-semibold">
                          {lang === "ms"
                            ? `${shippingQuote.zoneNameMs}: ${
                                shippingQuote.freeShippingApplied
                                  ? "Penghantaran Percuma"
                                  : formatSenToMyr(shippingQuote.shippingSen)
                              }`
                            : `${shippingQuote.zoneNameEn}: ${
                                shippingQuote.freeShippingApplied
                                  ? "Free Shipping"
                                  : formatSenToMyr(shippingQuote.shippingSen)
                              }`}
                        </p>
                        <p className="mt-0.5">
                          {lang === "ms"
                            ? shippingQuote.explanationMs
                            : shippingQuote.explanationEn}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="co-notes"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      {lang === "ms"
                        ? "Nota Pesanan (Pilihan)"
                        : "Order Notes (Optional)"}
                    </label>
                    <textarea
                      id="co-notes"
                      rows={2}
                      maxLength={400}
                      value={customerNotes}
                      onChange={(e) => setCustomerNotes(e.target.value)}
                      className="w-full rounded-[10px] border border-steel bg-gallery-white px-4 py-2.5 text-[14px] text-ink"
                    />
                  </div>
                </div>
              </div>

              {/* Step 3: Bayarcash Merchant-Enabled Channels */}
              <div className="rounded-[24px] border border-hairline-silver bg-studio-mist p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-ink">
                    {lang === "ms"
                      ? "Pilih Saluran Pembayaran Bayarcash"
                      : "Select Bayarcash Payment Channel"}
                  </h2>
                  {bayarcashConfigured && bayarcashSandbox && (
                    <span className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-3 py-1 text-[11px] font-semibold text-[#92400E]">
                      Sandbox Mode
                    </span>
                  )}
                </div>

                {channelsLoading ? (
                  <p className="mt-4 text-[14px] text-slate">
                    {lang === "ms"
                      ? "Memuatkan saluran Bayarcash yang aktif..."
                      : "Loading enabled Bayarcash channels..."}
                  </p>
                ) : !bayarcashConfigured || channels.length === 0 ? (
                  <div className="mt-4 rounded-[16px] border border-hairline-silver bg-gallery-white p-4 text-[14px] text-slate">
                    <p className="font-semibold text-ink">
                      {lang === "ms"
                        ? "Pembayaran dalam talian Bayarcash belum diaktifkan"
                        : "Bayarcash online payment is not configured yet"}
                    </p>
                    <p className="mt-1">
                      {lang === "ms"
                        ? "Sila hubungi admin atau tetapkan kelayakan Bayarcash (BAYARCASH_API_TOKEN, BAYARCASH_API_SECRET_KEY, BAYARCASH_PORTAL_KEY) pada pelayan."
                        : "Configure server-side Bayarcash credentials (BAYARCASH_API_TOKEN, BAYARCASH_API_SECRET_KEY, BAYARCASH_PORTAL_KEY) to enable live checkout."}
                    </p>
                  </div>
                ) : (
                  <div
                    role="radiogroup"
                    aria-label={
                      lang === "ms" ? "Saluran Bayarcash" : "Bayarcash channels"
                    }
                    className="mt-4 space-y-3"
                  >
                    {channels.map((ch) => {
                      const isSelected = selectedChannelId === ch.id;
                      return (
                        <label
                          key={ch.id}
                          className={`flex cursor-pointer items-start gap-3.5 rounded-[16px] border p-4 transition-colors ${
                            isSelected
                              ? "border-ink bg-gallery-white"
                              : "border-hairline-silver bg-gallery-white/70 hover:border-steel"
                          }`}
                        >
                          <input
                            type="radio"
                            name="bayarcash-channel"
                            value={ch.id}
                            checked={isSelected}
                            onChange={() => setSelectedChannelId(ch.id)}
                            className="mt-1 h-4 w-4 accent-[#1D1D1F]"
                          />
                          <div>
                            <p className="text-[15px] font-semibold text-ink">
                              {lang === "ms" ? ch.nameMs : ch.nameEn}
                            </p>
                            <p className="mt-0.5 text-[13px] text-slate">
                              {lang === "ms" ? ch.descriptionMs : ch.descriptionEn}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Order Summary */}
            <aside className="rounded-[24px] border border-hairline-silver bg-studio-mist p-5 sm:p-6 lg:sticky lg:top-20 lg:col-span-5">
              <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-ink">
                {lang === "ms" ? "Ringkasan Pesanan" : "Order Summary"}
              </h2>

              <ul className="mt-4 divide-y divide-hairline-silver">
                {(validatedCart?.items ?? []).map((item) => (
                  <li key={item.itemKey} className="flex justify-between gap-3 py-3 text-[14px]">
                    <div className="min-w-0">
                      <p className="font-medium text-ink">
                        {lang === "ms" ? item.nameMs : item.nameEn}
                      </p>
                      {item.variantNameEn && (
                        <p className="text-[12px] text-slate">
                          {lang === "ms" ? item.variantNameMs : item.variantNameEn}
                        </p>
                      )}
                      <p className="text-[12px] tabular-nums text-slate">
                        {`Qty: ${item.quantity}`}
                      </p>
                    </div>
                    <p className="shrink-0 font-semibold tabular-nums text-ink">
                      {item.unitPriceSen !== null
                        ? formatSenToMyr(item.lineSubtotalSen)
                        : "-"}
                    </p>
                  </li>
                ))}
              </ul>

              <div className="mt-4 space-y-2 border-t border-hairline-silver pt-4 text-[14px]">
                <div className="flex justify-between">
                  <span className="text-slate">
                    {lang === "ms" ? "Subjumlah" : "Subtotal"}
                  </span>
                  <span className="font-semibold tabular-nums text-ink">
                    {formatSenToMyr(validatedCart?.subtotalSen ?? 0)}
                  </span>
                </div>

                <div className="flex justify-between">
                  <span className="text-slate">
                    {lang === "ms" ? "Penghantaran" : "Shipping"}
                  </span>
                  <span className="font-medium tabular-nums text-ink">
                    {shippingQuote
                      ? shippingQuote.freeShippingApplied
                        ? lang === "ms"
                          ? "Percuma"
                          : "Free"
                        : formatSenToMyr(shippingQuote.shippingSen)
                      : lang === "ms"
                        ? "Kira dahulu"
                        : "Calculate first"}
                  </span>
                </div>

                <div className="flex justify-between border-t border-hairline-silver pt-3 text-[17px]">
                  <span className="font-semibold text-ink">
                    {lang === "ms" ? "Jumlah Keseluruhan" : "Total (MYR)"}
                  </span>
                  <span className="font-semibold tabular-nums text-ink">
                    {formatSenToMyr(
                      (validatedCart?.subtotalSen ?? 0) +
                        (shippingQuote?.shippingSen ?? 0)
                    )}
                  </span>
                </div>
              </div>

              {submitError && (
                <p
                  role="alert"
                  className="mt-4 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] p-3 text-[13px] font-medium text-[#991B1B]"
                >
                  {submitError}
                </p>
              )}

              <button
                type="submit"
                disabled={!canPay}
                className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-pricing-blue px-6 text-[15px] font-medium text-gallery-white transition-colors hover:bg-apple-blue disabled:cursor-not-allowed disabled:bg-control-gray disabled:text-disabled-ink"
              >
                {submitting
                  ? lang === "ms"
                    ? "Menyambung ke Bayarcash..."
                    : "Redirecting to Bayarcash..."
                  : lang === "ms"
                    ? "Bayar dengan Bayarcash"
                    : "Pay with Bayarcash"}
              </button>

              <p className="mt-3 text-[12px] leading-relaxed text-slate">
                {lang === "ms"
                  ? "Status pesanan hanya dikemas kini kepada DIBAYAR selepas pengesahan transaksi sah diterima daripada pelayan Bayarcash."
                  : "Order status is marked PAID only after cryptographic callback and server-to-server transaction verification from Bayarcash."}
              </p>
            </aside>
          </form>
        )}
      </section>
    </div>
  );
}
