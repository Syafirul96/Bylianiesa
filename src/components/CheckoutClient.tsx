"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { useLanguage } from "@/context/LanguageContext";
import type { BayarcashChannelInfo } from "@/lib/bayarcashChannels";
import type { CouponEvaluationSuccess } from "@/lib/couponEngine";
import type { CustomerAddressRecord, CustomerProfile } from "@/lib/customerAuth";
import { formatSenToMyr } from "@/lib/productEngine";

interface CustomerCourierOption {
  rateId: string;
  serviceId: string;
  serviceName: string;
  courierId: string;
  courierName: string;
  courierLogo: string | null;
  deliveryEta: string;
  priceSen: number;
}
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

function PaymentChannelLogo({ code }: { code: BayarcashChannelInfo["code"] }) {
  if (code === "FPX") {
    return (
      <span
        aria-hidden="true"
        className="inline-flex h-10 w-14 shrink-0 items-center justify-center rounded-[10px] border border-hairline-silver bg-studio-mist text-[12px] font-semibold tracking-[0.04em] text-ink"
      >
        FPX
      </span>
    );
  }
  if (code === "DUITNOW_DOBW") {
    return (
      <span
        aria-hidden="true"
        className="inline-flex h-10 w-14 shrink-0 flex-col items-center justify-center rounded-[10px] border border-hairline-silver bg-studio-mist text-ink"
      >
        <svg width="16" height="16" viewBox="0 0 18 18" fill="none">
          <path d="M2.5 7.5L9 3.5L15.5 7.5H2.5Z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
          <path d="M4.5 7.5V13.5M9 7.5V13.5M13.5 7.5V13.5M2.5 14.5H15.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
        </svg>
        <span className="text-[8px] font-semibold uppercase tracking-[0.04em]">DuitNow</span>
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-10 w-14 shrink-0 flex-col items-center justify-center rounded-[10px] border border-hairline-silver bg-studio-mist text-ink"
    >
      <svg width="16" height="16" viewBox="0 0 18 18" fill="none">
        <rect x="2.5" y="2.5" width="4.5" height="4.5" stroke="currentColor" strokeWidth="1.35" />
        <rect x="11" y="2.5" width="4.5" height="4.5" stroke="currentColor" strokeWidth="1.35" />
        <rect x="2.5" y="11" width="4.5" height="4.5" stroke="currentColor" strokeWidth="1.35" />
        <path d="M11 11H13V13H11V11ZM13.5 13.5H15.5V15.5H13.5V13.5Z" fill="currentColor" />
      </svg>
      <span className="text-[8px] font-semibold uppercase tracking-[0.04em]">QR</span>
    </span>
  );
}

function generateClientIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `chk_${crypto.randomUUID().replace(/-/g, "")}`;
  }
  return `chk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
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

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [shippingAddressLine1, setShippingAddressLine1] = useState("");
  const [shippingAddressLine2, setShippingAddressLine2] = useState("");
  const [shippingCity, setShippingCity] = useState("");
  const [shippingState, setShippingState] = useState("");
  const [shippingPostcode, setShippingPostcode] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");

  const [couponInput, setCouponInput] = useState("");
  const [couponLoading, setCouponLoading] = useState(false);
  const [appliedCoupon, setAppliedCoupon] =
    useState<CouponEvaluationSuccess | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [accountAddresses, setAccountAddresses] = useState<CustomerAddressRecord[]>([]);
  const [accountCustomer, setAccountCustomer] = useState<CustomerProfile | null>(null);

  const [quotingShipping, setQuotingShipping] = useState(false);
  const [shippingQuote, setShippingQuote] = useState<ShippingQuoteResult | null>(
    null
  );
  const [shippingProvider, setShippingProvider] = useState<"zone" | "easyparcel">(
    "zone"
  );
  const [courierOptions, setCourierOptions] = useState<CustomerCourierOption[]>([]);
  const [selectedCourierServiceId, setSelectedCourierServiceId] = useState<
    string | null
  >(null);
  const [quotationId, setQuotationId] = useState<string | null>(null);
  const [parcelMetrics, setParcelMetrics] = useState<{
    actualWeightKg: number;
    volumetricWeightKg: number;
    chargeableWeightKg: number;
    widthCm: number;
    lengthCm: number;
    heightCm: number;
  } | null>(null);
  const [shippingNotice, setShippingNotice] = useState<string | null>(null);
  const [shippingError, setShippingError] = useState<string | null>(null);
  const [shippingRetryable, setShippingRetryable] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submitLockRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(generateClientIdempotencyKey());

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

  // Prefill from logged-in customer account & saved default address (guest checkout remains default)
  useEffect(() => {
    let active = true;
    fetch("/api/account/me", { cache: "no-store" })
      .then((r) => r.json())
      .then(
        (data: {
          authenticated?: boolean;
          customer?: CustomerProfile | null;
          addresses?: CustomerAddressRecord[];
        }) => {
          if (!active || !data.authenticated || !data.customer) return;
          setAccountCustomer(data.customer);
          setCustomerName((prev) => prev || data.customer!.fullName);
          setCustomerEmail((prev) => prev || data.customer!.email);
          setCustomerPhone((prev) => prev || data.customer!.phone);
          const list = Array.isArray(data.addresses) ? data.addresses : [];
          setAccountAddresses(list);
          const def = list.find((a) => a.isDefault) ?? list[0];
          if (def) {
            setShippingAddressLine1((prev) => prev || def.addressLine1);
            setShippingAddressLine2((prev) => prev || def.addressLine2);
            setShippingCity((prev) => prev || def.city);
            setShippingState((prev) => prev || def.state);
            setShippingPostcode((prev) => prev || def.postcode);
          }
        }
      )
      .catch(() => {});

    try {
      const qs = new URLSearchParams(window.location.search);
      const urlCoupon = qs.get("coupon");
      if (urlCoupon) {
        const cleaned = urlCoupon.trim().toUpperCase();
        if (cleaned) {
          setCouponInput(cleaned);
          pendingUrlCouponRef.current = cleaned;
        }
      }
    } catch {
      // ignore
    }
    return () => {
      active = false;
    };
  }, []);

  const pendingUrlCouponRef = useRef<string | null>(null);

  // Clear stale coupon if cart subtotal or item count changes
  useEffect(() => {
    setAppliedCoupon(null);
    setCouponError(null);
  }, [currentSubtotal, storedItems.length]);

  // Reset shipping quote and regenerate idempotency key when order payload meaningfully changes
  useEffect(() => {
    setShippingQuote(null);
    setCourierOptions([]);
    setSelectedCourierServiceId(null);
    setQuotationId(null);
    setParcelMetrics(null);
    setShippingNotice(null);
    setShippingError(null);
    setShippingRetryable(false);
    idempotencyKeyRef.current = generateClientIdempotencyKey();
  }, [
    currentSubtotal,
    storedItems.length,
    shippingState,
    shippingPostcode,
    selectedChannelId,
    appliedCoupon?.code,
  ]);

  const selectedCourier = useMemo(
    () =>
      courierOptions.find((opt) => opt.serviceId === selectedCourierServiceId) ??
      null,
    [courierOptions, selectedCourierServiceId]
  );

  const effectiveShippingSen =
    shippingProvider === "easyparcel" && selectedCourier
      ? selectedCourier.priceSen
      : shippingQuote?.shippingSen ?? 0;

  const hasAuthoritativeShipping =
    shippingProvider === "easyparcel"
      ? selectedCourier !== null
      : shippingQuote !== null;

  const handleApplyCoupon = async (overrideCode?: string) => {
    const code = (overrideCode ?? couponInput).trim().toUpperCase();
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
          ? "Ralat rangkaian semasa menyemak kupon."
          : "Network error while checking coupon."
      );
    } finally {
      setCouponLoading(false);
    }
  };

  const totalDiscountSen = useMemo(() => {
    let discount = 0;
    for (const item of validatedCart?.items ?? []) {
      if (
        item.valid &&
        item.unitPriceSen !== null &&
        item.compareAtUnitPriceSen !== null &&
        item.compareAtUnitPriceSen > item.unitPriceSen
      ) {
        discount += (item.compareAtUnitPriceSen - item.unitPriceSen) * item.quantity;
      }
    }
    return discount;
  }, [validatedCart]);

  const handleCalculateShipping = async (forceRefresh = false) => {
    setQuotingShipping(true);
    setShippingError(null);
    setShippingRetryable(false);
    setShippingNotice(null);
    setShippingQuote(null);
    setCourierOptions([]);
    setSelectedCourierServiceId(null);
    setQuotationId(null);
    setParcelMetrics(null);
    try {
      const res = await fetch("/api/shipping/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          state: shippingState || null,
          postcode: shippingPostcode.trim() || null,
          couponCode: appliedCoupon?.code ?? null,
          forceRefresh,
          items: storedItems,
        }),
        cache: "no-store",
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        shippingProvider?: "zone" | "easyparcel";
        quotationId?: string;
        quote?: ShippingQuoteResult;
        courierOptions?: CustomerCourierOption[];
        parcel?: {
          actualWeightKg: number;
          volumetricWeightKg: number;
          chargeableWeightKg: number;
          widthCm: number;
          lengthCm: number;
          heightCm: number;
        };
        retryable?: boolean;
        error?: string;
        messageMs?: string;
        messageEn?: string;
      };
      if (!res.ok || !payload.ok || !payload.quote) {
        setShippingRetryable(Boolean(payload.retryable || res.status >= 500));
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
      const provider =
        payload.shippingProvider === "easyparcel" &&
        Array.isArray(payload.courierOptions) &&
        payload.courierOptions.length > 0
          ? "easyparcel"
          : "zone";
      setShippingProvider(provider);
      if (provider === "easyparcel" && payload.courierOptions) {
        setCourierOptions(payload.courierOptions);
        setSelectedCourierServiceId(payload.courierOptions[0].serviceId);
        setQuotationId(payload.quotationId ?? null);
        setParcelMetrics(payload.parcel ?? null);
      } else {
        setCourierOptions([]);
        setSelectedCourierServiceId(null);
        setQuotationId(null);
        setParcelMetrics(null);
      }
    } catch {
      setShippingRetryable(true);
      setShippingError(
        lang === "ms"
          ? "Ralat rangkaian semasa mengira penghantaran. Sila cuba semula."
          : "Network error while calculating shipping. Please retry."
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

  // Auto-apply coupon carried over from /cart?coupon=... once cart is validated
  useEffect(() => {
    const code = pendingUrlCouponRef.current;
    if (!code || !hasValidCart) return;
    pendingUrlCouponRef.current = null;
    void handleApplyCoupon(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasValidCart]);

  const payDisabledReason = !hasValidCart
    ? lang === "ms"
      ? "Selesaikan semakan troli terlebih dahulu."
      : "Resolve bag items before paying."
    : !hasAuthoritativeShipping
      ? lang === "ms"
        ? "Sila masukkan poskod dan tekan Kira Kadar Penghantaran, kemudian pilih kurier."
        : "Enter your postcode, click Calculate Shipping, and select a courier first."
      : !bayarcashConfigured || selectedChannelId === null
        ? lang === "ms"
          ? "Pilih saluran pembayaran Bayarcash yang tersedia."
          : "Select an available Bayarcash payment channel."
        : null;

  const canPay =
    hasValidCart &&
    bayarcashConfigured &&
    selectedChannelId !== null &&
    hasAuthoritativeShipping &&
    !submitting;

  const activeStep = !hasValidCart
    ? 1
    : !hasAuthoritativeShipping || !customerName.trim() || !customerEmail.trim()
      ? 2
      : 3;

  const handleCheckoutSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError(null);
    if (!canPay || selectedChannelId === null || submitLockRef.current) return;

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout/bayarcash", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Idempotency-Key": idempotencyKeyRef.current,
        },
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
          couponCode: appliedCoupon?.code ?? null,
          ...(shippingProvider === "easyparcel" && selectedCourier
            ? {
                selectedCourierServiceId: selectedCourier.serviceId,
                expectedShippingSen: selectedCourier.priceSen,
                quotationId,
              }
            : {}),
          paymentChannel: selectedChannelId,
          idempotencyKey: idempotencyKeyRef.current,
        }),
        cache: "no-store",
      });

      const payload = (await res.json()) as {
        ok?: boolean;
        code?: string;
        paymentUrl?: string;
        quotationId?: string;
        courierOptions?: CustomerCourierOption[];
        error?: string;
        messageMs?: string;
        messageEn?: string;
      };

      if (!res.ok || !payload.ok || !payload.paymentUrl) {
        if (payload.code === "QUOTATION_EXPIRED") {
          setShippingQuote(null);
          setCourierOptions([]);
          setSelectedCourierServiceId(null);
          setQuotationId(null);
        } else if (
          Array.isArray(payload.courierOptions) &&
          payload.courierOptions.length > 0
        ) {
          setCourierOptions(payload.courierOptions);
          const matching = payload.courierOptions.find(
            (c) => c.serviceId === selectedCourierServiceId
          );
          setSelectedCourierServiceId(
            matching ? matching.serviceId : payload.courierOptions[0].serviceId
          );
          if (payload.quotationId) {
            setQuotationId(payload.quotationId);
          }
          idempotencyKeyRef.current = generateClientIdempotencyKey();
        }
        setSubmitError(
          (lang === "ms" ? payload.messageMs : payload.messageEn) ||
            payload.error ||
            (lang === "ms"
              ? "Gagal memulakan pembayaran Bayarcash."
              : "Failed to initiate Bayarcash payment.")
        );
        submitLockRef.current = false;
        setSubmitting(false);
        return;
      }

      window.location.assign(payload.paymentUrl);
    } catch {
      setSubmitError(
        lang === "ms"
          ? "Ralat rangkaian semasa menyambung ke Bayarcash."
          : "Network error while connecting to Bayarcash."
      );
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[1160px] px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="type-kicker text-ink">
              {lang === "ms" ? "Checkout Bayarcash" : "Bayarcash Checkout"}
            </p>
            <h1 className="type-section-heading mt-2 text-ink">
              {lang === "ms" ? "Lengkapkan Pesanan Anda" : "Complete Your Order"}
            </h1>
          </div>
          <Link
            href="/products"
            className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 hover:underline"
          >
            {lang === "ms" ? "Kembali ke katalog" : "Continue shopping"}
          </Link>
        </div>

        {/* 3-Step Checkout Progress Bar */}
        <ol
          aria-label={lang === "ms" ? "Langkah pembayaran" : "Checkout progress"}
          className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          {[
            { step: 1, ms: "1. Ringkasan Pesanan", en: "1. Order Summary" },
            { step: 2, ms: "2. Butiran Penghantaran", en: "2. Delivery Details" },
            { step: 3, ms: "3. Pembayaran Selamat", en: "3. Secure Payment" },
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

        {!hydrated ? (
          <div aria-busy="true" className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-4 rounded-[28px] border border-hairline-silver bg-studio-mist p-6 lg:col-span-7">
              <div className="h-5 w-1/3 rounded bg-control-gray" />
              <div className="h-11 w-full rounded bg-control-gray" />
              <div className="h-11 w-full rounded bg-control-gray" />
            </div>
            <div className="space-y-4 rounded-[28px] border border-hairline-silver bg-studio-mist p-6 lg:col-span-5">
              <div className="h-5 w-1/2 rounded bg-control-gray" />
              <div className="h-12 w-full rounded bg-control-gray" />
            </div>
          </div>
        ) : storedItems.length === 0 ? (
          <div className="mt-8 rounded-[28px] border border-hairline-silver bg-studio-mist px-6 py-14 text-center">
            <p className="text-[20px] font-semibold text-ink">
              {lang === "ms" ? "Troli beli-belah anda kosong" : "Your bag is empty"}
            </p>
            <p className="mx-auto mt-2 max-w-[44ch] text-[14px] text-slate">
              {lang === "ms"
                ? "Tambah produk yang tersedia untuk pembelian laman web sebelum meneruskan pembayaran melalui Bayarcash."
                : "Add website-purchasable items from the catalog before proceeding to Bayarcash payment."}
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
            {/* Left Column: Delivery Details + Secure Payment */}
            <div className="space-y-6 lg:col-span-7">
              {validationError && (
                <div
                  role="alert"
                  className="rounded-[20px] border border-launch-orange bg-gallery-white p-4 text-[13px] text-launch-orange"
                >
                  <p className="font-semibold">{validationError}</p>
                  <button
                    type="button"
                    onClick={() => void refreshValidation()}
                    className="mt-2 inline-flex min-h-[44px] items-center rounded-full border border-ink px-4 text-[12px] font-medium text-ink"
                  >
                    {lang === "ms" ? "Semak semula troli" : "Revalidate bag"}
                  </button>
                </div>
              )}

              {validatedCart?.hasInvalidItems && (
                <div
                  role="alert"
                  className="rounded-[20px] border border-launch-orange bg-gallery-white p-4 text-[13px] font-medium text-launch-orange"
                >
                  {lang === "ms"
                    ? "Terdapat item tidak sah atau melebihi stok dalam troli anda. Sila kemas kini troli terlebih dahulu."
                    : "Some items in your bag are unavailable or exceed stock. Please update your bag before paying."}
                </div>
              )}

              {/* Section B: Delivery Details */}
              <div className="rounded-[28px] border border-hairline-silver bg-studio-mist p-6 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-ink">
                      {lang === "ms" ? "Butiran Penghantaran" : "Delivery Details"}
                    </h2>
                    <p className="mt-1 text-[13px] text-slate">
                      {lang === "ms"
                        ? "Masukkan maklumat penerima dan alamat penghantaran di Malaysia."
                        : "Enter recipient contact information and your Malaysian delivery address."}
                    </p>
                  </div>
                  {accountCustomer ? (
                    <span className="rounded-full border border-hairline-silver bg-gallery-white px-3 py-1 text-[12px] font-medium text-ink">
                      {lang === "ms"
                        ? `Akaun: ${accountCustomer.email}`
                        : `Signed in: ${accountCustomer.email}`}
                    </span>
                  ) : (
                    <Link
                      href="/account"
                      className="inline-flex min-h-[44px] items-center text-[13px] font-medium text-apple-blue underline-offset-4 hover:underline"
                    >
                      {lang === "ms" ? "Log masuk akaun (pilihan)" : "Sign in (optional)"}
                    </Link>
                  )}
                </div>

                {accountAddresses.length > 0 && (
                  <div className="mt-4 rounded-[16px] border border-hairline-silver bg-gallery-white p-3.5">
                    <p className="text-[12px] font-semibold text-ink">
                      {lang === "ms" ? "Pilih Alamat Tersimpan" : "Use a Saved Address"}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {accountAddresses.map((addr) => (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => {
                            setCustomerName(addr.recipientName);
                            setCustomerPhone(addr.phone);
                            setShippingAddressLine1(addr.addressLine1);
                            setShippingAddressLine2(addr.addressLine2);
                            setShippingCity(addr.city);
                            setShippingState(addr.state);
                            setShippingPostcode(addr.postcode);
                          }}
                          className="min-h-[44px] rounded-full border border-hairline-silver bg-studio-mist px-3.5 text-[12px] font-medium text-ink hover:border-steel"
                        >
                          {`${addr.label} (${addr.postcode} ${addr.city})`}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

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
                      {lang === "ms" ? "Alamat Emel *" : "Email Address *"}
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
                        ? "Nombor Telefon *"
                        : "Contact Number *"}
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
                      className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-ink bg-gallery-white px-5 text-[14px] font-medium text-ink transition-colors hover:bg-control-gray/70 disabled:opacity-45"
                    >
                      {quotingShipping
                        ? lang === "ms"
                          ? "Mengira kaedah penghantaran..."
                          : "Calculating shipping method..."
                        : lang === "ms"
                          ? "Kira Kaedah & Kadar Penghantaran"
                          : "Calculate Shipping Method & Fee"}
                    </button>

                    {shippingError && (
                      <div
                        role="alert"
                        className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-launch-orange bg-gallery-white px-3.5 py-2.5 text-[13px] font-medium text-launch-orange"
                      >
                        <span>{shippingError}</span>
                        {shippingRetryable && (
                          <button
                            type="button"
                            disabled={quotingShipping}
                            onClick={() => void handleCalculateShipping(true)}
                            className="inline-flex min-h-[44px] shrink-0 items-center rounded-full border border-ink bg-gallery-white px-4 text-[12px] font-medium text-ink hover:bg-studio-mist"
                          >
                            {lang === "ms" ? "Cuba Semula" : "Retry"}
                          </button>
                        )}
                      </div>
                    )}

                    {shippingNotice && (
                      <p className="mt-2.5 text-[12px] text-slate">{shippingNotice}</p>
                    )}

                    {shippingProvider === "easyparcel" && courierOptions.length > 0 ? (
                      <div className="mt-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                          <p className="font-semibold text-ink">
                            {lang === "ms"
                              ? `Pilih Kurier (${courierOptions.length} pilihan tersedia)`
                              : `Select Courier (${courierOptions.length} available)`}
                          </p>
                          {parcelMetrics && (
                            <p className="tabular-nums text-slate">
                              {`${parcelMetrics.chargeableWeightKg.toFixed(2)} kg · ${parcelMetrics.lengthCm}x${parcelMetrics.widthCm}x${parcelMetrics.heightCm} cm`}
                            </p>
                          )}
                        </div>
                        <div
                          role="radiogroup"
                          aria-label={
                            lang === "ms"
                              ? "Pilihan kurier penghantaran"
                              : "Available courier options"
                          }
                          className="space-y-2.5"
                        >
                          {courierOptions.map((opt) => {
                            const isSelected =
                              selectedCourierServiceId === opt.serviceId;
                            return (
                              <label
                                key={opt.serviceId}
                                className={`flex min-h-[56px] cursor-pointer items-start gap-3 rounded-[16px] border p-3.5 transition-colors ${
                                  isSelected
                                    ? "border-ink bg-gallery-white"
                                    : "border-hairline-silver bg-gallery-white/75 hover:border-steel"
                                }`}
                              >
                                <input
                                  type="radio"
                                  name="easyparcel-courier"
                                  value={opt.serviceId}
                                  checked={isSelected}
                                  onChange={() => {
                                    setSelectedCourierServiceId(opt.serviceId);
                                    idempotencyKeyRef.current =
                                      generateClientIdempotencyKey();
                                  }}
                                  className="mt-1.5 h-4 w-4 accent-ink"
                                />
                                {opt.courierLogo ? (
                                  <img
                                    src={opt.courierLogo}
                                    alt={opt.courierName}
                                    width={44}
                                    height={26}
                                    loading="lazy"
                                    decoding="async"
                                    className="mt-0.5 h-[26px] w-[44px] shrink-0 rounded-[6px] border border-hairline-silver bg-gallery-white object-contain p-0.5"
                                  />
                                ) : (
                                  <span
                                    aria-hidden="true"
                                    className="mt-0.5 inline-flex h-[26px] w-[44px] shrink-0 items-center justify-center rounded-[6px] border border-hairline-silver bg-studio-mist text-[10px] font-semibold uppercase text-ink"
                                  >
                                    {opt.courierName.slice(0, 3)}
                                  </span>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                                    <p className="text-[14px] font-semibold text-ink">
                                      {opt.courierName}
                                    </p>
                                    <p className="text-[14px] font-semibold tabular-nums text-ink">
                                      {formatSenToMyr(opt.priceSen)}
                                    </p>
                                  </div>
                                  <p className="mt-0.5 text-[12px] text-slate">
                                    {opt.serviceName}
                                  </p>
                                  {opt.deliveryEta && (
                                    <p className="mt-0.5 text-[12px] text-slate">
                                      {lang === "ms"
                                        ? `Anggaran penghantaran: ${opt.deliveryEta}`
                                        : `Estimated delivery: ${opt.deliveryEta}`}
                                    </p>
                                  )}
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ) : shippingQuote ? (
                      <div className="mt-3 rounded-[16px] border border-hairline-silver bg-gallery-white p-4 text-[13px]">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="font-semibold text-ink">
                            {lang === "ms"
                              ? `${shippingQuote.zoneNameMs} · ${shippingQuote.rateNameMs}`
                              : `${shippingQuote.zoneNameEn} · ${shippingQuote.rateNameEn}`}
                          </p>
                          <p className="font-semibold tabular-nums text-ink">
                            {shippingQuote.freeShippingApplied
                              ? lang === "ms"
                                ? "Percuma"
                                : "Free"
                              : formatSenToMyr(shippingQuote.shippingSen)}
                          </p>
                        </div>
                        <p className="mt-1 text-slate">
                          {lang === "ms"
                            ? shippingQuote.explanationMs
                            : shippingQuote.explanationEn}
                        </p>
                      </div>
                    ) : null}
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

              {/* Section C: Secure Payment (Bayarcash only) */}
              <div className="rounded-[28px] border border-hairline-silver bg-studio-mist p-6 sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-ink">
                      {lang === "ms" ? "Pembayaran Selamat" : "Secure Payment"}
                    </h2>
                    <p className="mt-1 text-[13px] text-slate">
                      {lang === "ms"
                        ? "Lengkapkan pembayaran anda dengan selamat melalui Bayarcash."
                        : "Complete your payment securely through Bayarcash."}
                    </p>
                  </div>
                  {bayarcashConfigured && bayarcashSandbox && (
                    <span className="rounded-full border border-launch-orange bg-gallery-white px-3 py-1 text-[11px] font-semibold text-launch-orange">
                      Bayarcash Sandbox
                    </span>
                  )}
                </div>

                {channelsLoading ? (
                  <p className="mt-4 text-[14px] text-slate">
                    {lang === "ms"
                      ? "Memuatkan saluran Bayarcash yang disahkan..."
                      : "Loading merchant-approved Bayarcash channels..."}
                  </p>
                ) : !bayarcashConfigured || channels.length === 0 ? (
                  <div className="mt-4 rounded-[18px] border border-hairline-silver bg-gallery-white p-5 text-[14px]">
                    <p className="font-semibold text-ink">
                      {lang === "ms"
                        ? "Pembayaran dalam talian Bayarcash belum diaktifkan"
                        : "Bayarcash online payment is not activated yet"}
                    </p>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-slate">
                      {lang === "ms"
                        ? "Pilihan pembayaran FPX dan DuitNow akan tersedia sebaik sahaja pembayaran dalam talian diaktifkan oleh studio."
                        : "FPX and DuitNow payment options become available as soon as online payment settlement is activated by the studio."}
                    </p>
                  </div>
                ) : (
                  <div
                    role="radiogroup"
                    aria-label={lang === "ms" ? "Saluran Bayarcash" : "Bayarcash channels"}
                    className="mt-5 space-y-3"
                  >
                    {channels.map((ch) => {
                      const isSelected = selectedChannelId === ch.id;
                      return (
                        <label
                          key={ch.id}
                          className={`flex cursor-pointer items-start gap-3.5 rounded-[18px] border p-4 transition-colors ${
                            isSelected
                              ? "border-ink bg-gallery-white"
                              : "border-hairline-silver bg-gallery-white/75 hover:border-steel"
                          }`}
                        >
                          <input
                            type="radio"
                            name="bayarcash-channel"
                            value={ch.id}
                            checked={isSelected}
                            onChange={() => setSelectedChannelId(ch.id)}
                            className="mt-3 h-4 w-4 accent-ink"
                          />
                          <PaymentChannelLogo code={ch.code} />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-[15px] font-semibold text-ink">
                                {lang === "ms" ? ch.nameMs : ch.nameEn}
                              </p>
                              {isSelected && (
                                <span className="text-[11px] font-semibold text-apple-blue">
                                  {lang === "ms" ? "Dipilih" : "Selected"}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[13px] leading-snug text-slate">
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

            {/* Section A: Order Summary */}
            <aside className="rounded-[28px] border border-hairline-silver bg-studio-mist p-6 sm:p-7 lg:sticky lg:top-20 lg:col-span-5">
              <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-ink">
                {lang === "ms" ? "Ringkasan Pesanan" : "Order Summary"}
              </h2>

              <ul className="mt-4 divide-y divide-hairline-silver">
                {(validatedCart?.items ?? []).map((item) => (
                  <li key={item.itemKey} className="flex items-start gap-3 py-3.5 text-[14px]">
                    {item.image && (
                      <img
                        src={item.image}
                        alt={lang === "ms" ? item.imageAlt.ms : item.imageAlt.en}
                        width={64}
                        height={48}
                        loading="lazy"
                        decoding="async"
                        className="h-12 w-16 shrink-0 rounded-[10px] border border-hairline-silver bg-gallery-white object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold leading-snug text-ink">
                        {lang === "ms" ? item.nameMs : item.nameEn}
                      </p>
                      {item.variantNameEn && (
                        <p className="mt-0.5 text-[12px] text-slate">
                          {lang === "ms" ? item.variantNameMs : item.variantNameEn}
                        </p>
                      )}
                      <p className="mt-0.5 text-[12px] tabular-nums text-slate">
                        {`${lang === "ms" ? "Kuantiti" : "Qty"}: ${item.quantity}`}
                      </p>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p className="font-semibold text-ink">
                        {item.unitPriceSen !== null
                          ? formatSenToMyr(item.lineSubtotalSen)
                          : "-"}
                      </p>
                      {item.compareAtUnitPriceSen !== null &&
                        item.unitPriceSen !== null &&
                        item.compareAtUnitPriceSen > item.unitPriceSen && (
                          <p className="text-[12px] text-slate line-through">
                            {formatSenToMyr(
                              item.compareAtUnitPriceSen * item.quantity
                            )}
                          </p>
                        )}
                    </div>
                  </li>
                ))}
              </ul>

              {/* Discount / Coupon Code Input */}
              <div className="mt-4 space-y-2 border-t border-hairline-silver pt-4">
                <label
                  htmlFor="co-coupon"
                  className="block text-[12px] font-semibold text-ink"
                >
                  {lang === "ms" ? "Kod Kupon / Diskaun" : "Promo / Coupon Code"}
                </label>
                <div className="flex gap-2">
                  <input
                    id="co-coupon"
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder={lang === "ms" ? "Masukkan kod" : "Enter code"}
                    className="min-h-[46px] flex-1 rounded-[10px] border border-steel bg-gallery-white px-3.5 font-mono text-[13px] uppercase text-ink placeholder:text-slate"
                  />
                  <button
                    type="button"
                    disabled={couponLoading || !couponInput.trim() || !hasValidCart}
                    onClick={() => void handleApplyCoupon()}
                    className="min-h-[46px] shrink-0 rounded-full border border-ink bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-control-gray disabled:opacity-45"
                  >
                    {couponLoading ? "..." : lang === "ms" ? "Guna" : "Apply"}
                  </button>
                </div>
                {couponError && (
                  <p role="alert" className="text-[12px] font-medium text-launch-orange">
                    {couponError}
                  </p>
                )}
                {appliedCoupon && (
                  <div className="flex items-center justify-between gap-2 rounded-[10px] border border-hairline-silver bg-gallery-white px-3 py-1 text-[12px]">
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

              <div className="mt-4 space-y-2 border-t border-hairline-silver pt-4 text-[14px]">
                <div className="flex justify-between">
                  <span className="text-slate">
                    {lang === "ms" ? "Subjumlah" : "Subtotal"}
                  </span>
                  <span className="font-semibold tabular-nums text-ink">
                    {formatSenToMyr(validatedCart?.subtotalSen ?? 0)}
                  </span>
                </div>

                {totalDiscountSen > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate">
                      {lang === "ms" ? "Penjimatan Harga Jualan" : "Catalog Sale Savings"}
                    </span>
                    <span className="font-semibold tabular-nums text-launch-orange">
                      {`-${formatSenToMyr(totalDiscountSen)}`}
                    </span>
                  </div>
                )}

                {appliedCoupon && appliedCoupon.discountSen > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate">
                      {lang === "ms"
                        ? `Diskaun Kupon (${appliedCoupon.code})`
                        : `Coupon (${appliedCoupon.code})`}
                    </span>
                    <span className="font-semibold tabular-nums text-launch-orange">
                      {`-${formatSenToMyr(appliedCoupon.discountSen)}`}
                    </span>
                  </div>
                )}

                <div className="flex justify-between gap-3">
                  <span className="text-slate">
                    {shippingProvider === "easyparcel" && selectedCourier
                      ? lang === "ms"
                        ? `Penghantaran (${selectedCourier.courierName})`
                        : `Shipping (${selectedCourier.courierName})`
                      : shippingQuote
                        ? lang === "ms"
                          ? `Penghantaran (${shippingQuote.rateNameMs})`
                          : `Shipping (${shippingQuote.rateNameEn})`
                        : lang === "ms"
                          ? "Penghantaran"
                          : "Shipping"}
                  </span>
                  <span className="shrink-0 font-medium tabular-nums text-ink">
                    {hasAuthoritativeShipping
                      ? shippingProvider === "zone" &&
                        shippingQuote?.freeShippingApplied
                        ? lang === "ms"
                          ? "Percuma"
                          : "Free"
                        : formatSenToMyr(effectiveShippingSen)
                      : lang === "ms"
                        ? "Kira dahulu"
                        : "Calculate first"}
                  </span>
                </div>

                <div className="flex justify-between border-t border-hairline-silver pt-3 text-[18px]">
                  <span className="font-semibold text-ink">
                    {lang === "ms" ? "Jumlah Akhir (MYR)" : "Final Total (MYR)"}
                  </span>
                  <span className="font-semibold tabular-nums text-ink">
                    {formatSenToMyr(
                      Math.max(
                        0,
                        (validatedCart?.subtotalSen ?? 0) -
                          (appliedCoupon?.discountSen ?? 0)
                      ) + (hasAuthoritativeShipping ? effectiveShippingSen : 0)
                    )}
                  </span>
                </div>
              </div>

              {submitError && (
                <p
                  role="alert"
                  className="mt-4 rounded-[14px] border border-launch-orange bg-gallery-white p-3.5 text-[13px] font-medium text-launch-orange"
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
                    ? "Memproses permintaan pembayaran..."
                    : "Processing payment request..."
                  : lang === "ms"
                    ? "Bayar Sekarang melalui Bayarcash"
                    : "Pay Now with Bayarcash"}
              </button>

              {!canPay && !submitting && payDisabledReason && (
                <p className="mt-3 text-[12px] font-medium text-slate">
                  {payDisabledReason}
                </p>
              )}

              <p className="mt-3 text-[12px] leading-relaxed text-slate">
                {lang === "ms"
                  ? "Pembayaran disahkan secara automatik melalui Bayarcash. Tempoh pautan bayaran sah selama 30 minit."
                  : "Payments are verified automatically through Bayarcash. Checkout payment links remain valid for 30 minutes."}
              </p>
            </aside>
          </form>
        )}
      </section>
    </div>
  );
}
