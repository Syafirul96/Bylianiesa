"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { useCmsContent } from "@/context/CmsContext";
import { pickText } from "@/data/content";
import type { ProductItem } from "@/data/products";
import {
  evaluateProductAvailability,
  formatSenToMyr,
  getActiveVariants,
  validateCustomOptionValues,
} from "@/lib/productEngine";

export function ProductDetailClient({
  product,
  relatedProducts,
}: {
  product: ProductItem;
  relatedProducts: ProductItem[];
}) {
  const { lang } = useLanguage();
  const cms = useCmsContent();
  const productsCopy = cms.siteCopy.productsPage;
  const tiktokUrl = cms.links.tiktokUrl;

  const activeVariants = useMemo(() => getActiveVariants(product), [product]);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    activeVariants[0]?.variantId ?? null
  );
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [touchedOptions, setTouchedOptions] = useState<Record<string, boolean>>({});

  const selectedVariant = useMemo(
    () =>
      activeVariants.find((v) => v.variantId === selectedVariantId) ??
      activeVariants[0] ??
      null,
    [activeVariants, selectedVariantId]
  );

  const availability = useMemo(
    () => evaluateProductAvailability(product, selectedVariant),
    [product, selectedVariant]
  );

  const customValidation = useMemo(
    () => validateCustomOptionValues(product.customOptions, customValues),
    [product.customOptions, customValues]
  );

  const safeImageIdx =
    selectedImageIdx < product.images.length ? selectedImageIdx : 0;
  const activeImage = product.images[safeImageIdx] ?? product.images[0];

  const productName = lang === "ms" ? product.nameMs : product.nameEn;
  const productDescription =
    lang === "ms" ? product.descriptionMs : product.descriptionEn;
  const categoryLabel = pickText(
    productsCopy.categories[product.categoryId],
    lang
  );

  const contactTopic =
    product.categoryId === "custom"
      ? "custom"
      : product.categoryId === "charms"
        ? "bulk"
        : product.categoryId === "diy-hardware"
          ? "diy"
          : "other";

  const contactHref = `/contact?product=${encodeURIComponent(
    selectedVariant
      ? `${productName} (${lang === "ms" ? selectedVariant.variantNameMs : selectedVariant.variantNameEn})`
      : productName
  )}&topic=${contactTopic}`;

  const purchaseChannelText =
    product.purchaseMode === "direct_buy"
      ? lang === "ms"
        ? "Pembelian Laman Web"
        : "Website Direct Buy"
      : product.purchaseMode === "both"
        ? lang === "ms"
          ? "Laman Web & TikTok Live"
          : "Website & TikTok Live"
        : "TikTok Live";

  const stockStatusCopy = (() => {
    switch (availability.state) {
      case "live_only":
        return {
          tone: "text-slate",
          text:
            lang === "ms"
              ? "Tersedia semasa sesi TikTok Live Bylianiesa."
              : "Available during Bylianiesa TikTok Live sessions.",
        };
      case "in_stock":
        return {
          tone: "text-ink",
          text:
            lang === "ms"
              ? `Stok tersedia (${availability.effectiveStockQuantity} unit)`
              : `In stock (${availability.effectiveStockQuantity} available)`,
        };
      case "low_stock":
        return {
          tone: "text-launch-orange",
          text:
            lang === "ms"
              ? `Stok terhad (${availability.effectiveStockQuantity} unit tinggal)`
              : `Low stock (${availability.effectiveStockQuantity} left)`,
        };
      case "out_of_stock":
        return {
          tone: "text-launch-orange",
          text:
            lang === "ms"
              ? "Stok habis buat sementara waktu"
              : "Currently out of stock",
        };
      case "price_unset":
        return {
          tone: "text-launch-orange",
          text:
            lang === "ms"
              ? "Harga MYR belum ditetapkan untuk pembelian laman web."
              : "MYR price has not been set for website purchase yet.",
        };
      default:
        return {
          tone: "text-slate",
          text: lang === "ms" ? "Tidak tersedia" : "Unavailable",
        };
    }
  })();

  // TODO: Phase 2 shopping cart persistence will enable Add to Cart action.
  const upcomingCartButtonLabel = (() => {
    if (availability.state === "out_of_stock") {
      return lang === "ms" ? "Stok Habis" : "Out of Stock";
    }
    if (availability.state === "price_unset") {
      return lang === "ms"
        ? "Harga Belum Ditetapkan"
        : "Price Not Set Yet";
    }
    return lang === "ms"
      ? "Tambah ke Troli (Akan Datang)"
      : "Add to Cart (Coming Soon)";
  })();

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[1160px] px-4 pb-12 pt-8 sm:px-6 sm:pt-12 lg:px-8 lg:pb-16">
        <nav
          aria-label={lang === "ms" ? "Jejak halaman" : "Breadcrumb"}
          className="mb-6 flex flex-wrap items-center gap-2 text-[13px] text-slate"
        >
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center text-slate transition-colors hover:text-apple-blue"
          >
            {pickText(cms.siteCopy.nav.home, lang)}
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            href="/products"
            className="inline-flex min-h-[44px] items-center text-slate transition-colors hover:text-apple-blue"
          >
            {pickText(cms.siteCopy.nav.products, lang)}
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            href={`/products?category=${product.categoryId}`}
            className="inline-flex min-h-[44px] items-center text-slate transition-colors hover:text-apple-blue"
          >
            {categoryLabel}
          </Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="font-medium text-ink">
            {productName}
          </span>
        </nav>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start lg:gap-12">
          {/* Product Gallery */}
          <div className="space-y-4 lg:col-span-7">
            <div className="overflow-hidden rounded-[28px] bg-studio-mist">
              {activeImage && (
                <img
                  src={activeImage.url}
                  alt={
                    lang === "ms"
                      ? activeImage.altMs || product.nameMs
                      : activeImage.altEn || product.nameEn
                  }
                  width={activeImage.width}
                  height={activeImage.height}
                  fetchPriority="high"
                  className={`block aspect-[4/3] w-full object-cover ${
                    activeImage.position ?? "object-center"
                  }`}
                />
              )}
            </div>

            {product.images.length > 1 && (
              <div
                role="group"
                aria-label={lang === "ms" ? "Galeri gambar produk" : "Product image gallery"}
                className="flex flex-wrap gap-3"
              >
                {product.images.map((img, idx) => {
                  const isSelected = idx === safeImageIdx;
                  return (
                    <button
                      key={`${img.url}-${idx}`}
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={
                        lang === "ms"
                          ? `Lihat gambar ${idx + 1}`
                          : `View image ${idx + 1}`
                      }
                      onClick={() => setSelectedImageIdx(idx)}
                      className={`overflow-hidden rounded-[10px] border-2 p-0.5 transition-colors ${
                        isSelected
                          ? "border-ink"
                          : "border-hairline-silver hover:border-steel"
                      }`}
                    >
                      <img
                        src={img.url}
                        alt=""
                        aria-hidden="true"
                        width={96}
                        height={72}
                        className="block h-[54px] w-[72px] rounded-[8px] bg-studio-mist object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Product Summary & Hybrid Purchase Interface */}
          <div className="space-y-6 lg:col-span-5">
            <div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold">
                {product.launchTag && (
                  <span className="text-launch-orange">
                    {pickText(product.launchTag, lang)}
                  </span>
                )}
                <span className="text-slate">{purchaseChannelText}</span>
              </div>

              <h1 className="type-section-heading mt-2 text-ink">
                {productName}
              </h1>

              <p className="mt-2 text-[13px] text-slate tabular-nums">
                {`SKU: ${availability.effectiveSku}`}
              </p>

              {/* Price Display */}
              <div className="mt-4">
                {availability.effectivePriceSen !== null ? (
                  <div className="flex flex-wrap items-baseline gap-3">
                    <p className="text-[28px] font-semibold leading-tight tracking-[-0.02em] text-ink tabular-nums">
                      {formatSenToMyr(availability.effectivePriceSen)}
                    </p>
                    {availability.effectiveCompareAtPriceSen !== null && (
                      <p className="text-[16px] text-slate line-through tabular-nums">
                        {formatSenToMyr(availability.effectiveCompareAtPriceSen)}
                      </p>
                    )}
                  </div>
                ) : product.purchaseMode === "live_only" ? (
                  <p className="text-[22px] font-semibold leading-snug text-ink">
                    {pickText(product.price, lang)}
                  </p>
                ) : (
                  <p className="text-[18px] font-semibold text-launch-orange">
                    {lang === "ms"
                      ? "Harga MYR belum ditetapkan"
                      : "MYR price not set yet"}
                  </p>
                )}

                <p className="mt-1 text-[14px] text-slate">
                  {pickText(product.unit, lang)}
                </p>

                <p
                  aria-live="polite"
                  className={`mt-2.5 text-[14px] font-medium ${stockStatusCopy.tone}`}
                >
                  {stockStatusCopy.text}
                </p>
              </div>
            </div>

            {/* Variant Selector (rendered only when active variants exist) */}
            {activeVariants.length > 0 && (
              <div className="border-t border-hairline-silver pt-5">
                <p className="mb-2.5 text-[14px] font-semibold text-ink">
                  {lang === "ms" ? "Pilih variasi" : "Select option"}
                </p>
                <div
                  role="group"
                  aria-label={lang === "ms" ? "Variasi produk" : "Product variants"}
                  className="flex flex-wrap gap-2"
                >
                  {activeVariants.map((variant) => {
                    const isSelected = selectedVariant?.variantId === variant.variantId;
                    const variantLabel =
                      lang === "ms" ? variant.variantNameMs : variant.variantNameEn;
                    const variantOutOfStock =
                      product.purchaseMode !== "live_only" &&
                      variant.stockQuantity <= 0;
                    const adjText =
                      variant.priceAdjustmentSen !== 0
                        ? ` (${formatSenToMyr(variant.priceAdjustmentSen, { signed: true })})`
                        : "";

                    return (
                      <button
                        key={variant.variantId}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedVariantId(variant.variantId)}
                        className={`min-h-[44px] rounded-full px-4 py-2 text-[14px] font-medium transition-colors ${
                          isSelected
                            ? "bg-ink text-gallery-white active:opacity-85"
                            : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist active:bg-control-gray"
                        } ${variantOutOfStock && !isSelected ? "opacity-75" : ""}`}
                      >
                        <span>{`${variantLabel}${adjText}`}</span>
                        {variantOutOfStock && (
                          <span className="ml-1.5 text-[12px]">
                            {lang === "ms" ? "(Habis)" : "(Out)"}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Custom Options Inputs (rendered only when configured) */}
            {product.customOptions.length > 0 && (
              <div className="space-y-4 border-t border-hairline-silver pt-5">
                <p className="text-[14px] font-semibold text-ink">
                  {lang === "ms" ? "Pilihan tempahan custom" : "Custom options"}
                </p>

                {product.customOptions.map((opt) => {
                  const val = customValues[opt.optionId] ?? "";
                  const optLabel = lang === "ms" ? opt.labelMs : opt.labelEn;
                  const optPlaceholder =
                    lang === "ms" ? opt.placeholderMs : opt.placeholderEn;
                  const errMsg = touchedOptions[opt.optionId]
                    ? customValidation.errors[opt.optionId]?.[lang]
                    : undefined;
                  const fieldId = `custom-opt-${opt.optionId}`;
                  const isMultiline = opt.type === "instructions";

                  return (
                    <div key={opt.optionId}>
                      <div className="mb-1.5 flex items-baseline justify-between gap-2">
                        <label
                          htmlFor={fieldId}
                          className="text-[14px] font-medium text-ink"
                        >
                          {optLabel}
                          <span className="ml-1.5 text-[12px] font-normal text-slate">
                            {opt.required
                              ? lang === "ms"
                                ? "(Wajib)"
                                : "(Required)"
                              : lang === "ms"
                                ? "(Pilihan)"
                                : "(Optional)"}
                          </span>
                        </label>
                        <span className="text-[12px] text-slate tabular-nums">
                          {`${val.length} / ${opt.maxLength}`}
                        </span>
                      </div>

                      {isMultiline ? (
                        <textarea
                          id={fieldId}
                          rows={3}
                          maxLength={opt.maxLength}
                          required={opt.required}
                          value={val}
                          onChange={(e) => {
                            setCustomValues((prev) => ({
                              ...prev,
                              [opt.optionId]: e.target.value,
                            }));
                            setTouchedOptions((prev) => ({
                              ...prev,
                              [opt.optionId]: true,
                            }));
                          }}
                          onBlur={() =>
                            setTouchedOptions((prev) => ({
                              ...prev,
                              [opt.optionId]: true,
                            }))
                          }
                          placeholder={optPlaceholder}
                          aria-invalid={Boolean(errMsg)}
                          aria-describedby={errMsg ? `${fieldId}-error` : undefined}
                          className="w-full rounded-[10px] border border-steel bg-gallery-white px-4 py-3 text-[15px] text-ink placeholder:text-slate"
                        />
                      ) : (
                        <input
                          id={fieldId}
                          type="text"
                          maxLength={opt.maxLength}
                          required={opt.required}
                          value={val}
                          onChange={(e) => {
                            setCustomValues((prev) => ({
                              ...prev,
                              [opt.optionId]: e.target.value,
                            }));
                            setTouchedOptions((prev) => ({
                              ...prev,
                              [opt.optionId]: true,
                            }));
                          }}
                          onBlur={() =>
                            setTouchedOptions((prev) => ({
                              ...prev,
                              [opt.optionId]: true,
                            }))
                          }
                          placeholder={optPlaceholder}
                          aria-invalid={Boolean(errMsg)}
                          aria-describedby={errMsg ? `${fieldId}-error` : undefined}
                          className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink placeholder:text-slate"
                        />
                      )}

                      {errMsg && (
                        <p
                          id={`${fieldId}-error`}
                          role="alert"
                          className="mt-1.5 text-[13px] font-medium text-launch-orange"
                        >
                          {errMsg}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Hybrid Purchase Actions */}
            <div className="space-y-3 border-t border-hairline-silver pt-5">
              {product.purchaseMode === "live_only" ? (
                <>
                  <div className="rounded-[20px] border border-hairline-silver bg-studio-mist p-4">
                    <p className="text-[13px] font-semibold text-ink">
                      {lang === "ms"
                        ? "Pembelian melalui TikTok Live sahaja"
                        : "Purchased via TikTok Live only"}
                    </p>
                    <p className="mt-1 text-[13px] leading-relaxed text-slate">
                      {lang === "ms"
                        ? "Sertai sesi TikTok Live Bylianiesa untuk lihat stok sebenar di depan kamera, pilih corak, dan buat belian terus."
                        : "Join a Bylianiesa TikTok Live session to inspect live stock on camera, choose your exact designs, and purchase directly."}
                    </p>
                  </div>

                  <a
                    href={tiktokUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-pricing-blue px-6 py-3 text-[15px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
                  >
                    {pickText(productsCopy.buyLiveButton, lang)}
                  </a>
                </>
              ) : (
                <>
                  {/* TODO: Phase 2 shopping cart persistence replaces this upcoming disabled control. */}
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-control-gray px-6 py-3 text-[15px] font-medium text-disabled-ink"
                  >
                    {upcomingCartButtonLabel}
                  </button>

                  {availability.websitePurchasable && (
                    <p className="text-[13px] leading-relaxed text-slate">
                      {lang === "ms"
                        ? "Troli beli-belah dan bayaran laman web akan dibuka dalam Fasa 2. Anda sudah boleh menyemak harga MYR, stok, dan pilihan variasi di halaman ini."
                        : "Online cart and checkout will launch in Phase 2. You can inspect MYR pricing, stock, and options here now."}
                    </p>
                  )}

                  {product.purchaseMode === "both" && (
                    <a
                      href={tiktokUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-pricing-blue px-6 py-3 text-[15px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
                    >
                      {pickText(productsCopy.buyLiveButton, lang)}
                    </a>
                  )}
                </>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Link
                  href={contactHref}
                  className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 transition-opacity hover:underline active:opacity-75"
                >
                  {lang === "ms"
                    ? "Tanya tentang produk ini"
                    : "Ask about this item"}
                </Link>
                <Link
                  href="/products"
                  className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-slate transition-colors hover:text-ink"
                >
                  {lang === "ms" ? "Kembali ke katalog" : "Back to catalog"}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Product Story, Details & Specifications Band */}
      <section
        aria-labelledby="product-details-heading"
        className="bg-studio-mist py-12 sm:py-16 lg:py-[90px]"
      >
        <div className="mx-auto grid max-w-[1160px] grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
          <div className="lg:col-span-7">
            <h2
              id="product-details-heading"
              className="type-feature-heading text-ink"
            >
              {lang === "ms" ? "Butiran produk" : "Product details"}
            </h2>
            <p className="type-body mt-4 text-slate">{productDescription}</p>

            {product.details[lang].length > 0 && (
              <ul className="mt-6 space-y-3 border-t border-hairline-silver pt-6">
                {product.details[lang].map((line, idx) => (
                  <li
                    key={`${product.id}-detail-${idx}`}
                    className="flex items-start gap-3 text-[15px] leading-snug text-ink"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ink"
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-[28px] bg-gallery-white p-6 sm:p-8 lg:col-span-5">
            <h3 className="text-[20px] font-semibold tracking-[-0.015em] text-ink">
              {lang === "ms" ? "Spesifikasi" : "Specifications"}
            </h3>
            <dl className="mt-5 divide-y divide-hairline-silver">
              <div className="py-3.5">
                <dt className="text-[12px] font-semibold text-slate">
                  {pickText(productsCopy.specsLabels.material, lang)}
                </dt>
                <dd className="mt-1 text-[15px] text-ink">
                  {pickText(product.specs.material, lang)}
                </dd>
              </div>
              <div className="py-3.5">
                <dt className="text-[12px] font-semibold text-slate">
                  {pickText(productsCopy.specsLabels.minimumOrder, lang)}
                </dt>
                <dd className="mt-1 text-[15px] text-ink">
                  {pickText(product.specs.minimumOrder, lang)}
                </dd>
              </div>
              <div className="py-3.5">
                <dt className="text-[12px] font-semibold text-slate">
                  {pickText(productsCopy.specsLabels.suitableFor, lang)}
                </dt>
                <dd className="mt-1 text-[15px] text-ink">
                  {pickText(product.specs.suitableFor, lang)}
                </dd>
              </div>
              <div className="py-3.5">
                <dt className="text-[12px] font-semibold text-slate">
                  {lang === "ms" ? "Saluran belian" : "Sales channel"}
                </dt>
                <dd className="mt-1 text-[15px] text-ink">
                  {purchaseChannelText}
                </dd>
              </div>
              <div className="py-3.5">
                <dt className="text-[12px] font-semibold text-slate">
                  {lang === "ms" ? "Penghantaran" : "Postage"}
                </dt>
                <dd className="mt-1 text-[15px] text-ink">
                  Postage from Malaysia
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Related Active Products */}
      {relatedProducts.length > 0 && (
        <section
          aria-labelledby="related-products-heading"
          className="bg-gallery-white py-12 sm:py-16 lg:py-[90px]"
        >
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2
                id="related-products-heading"
                className="type-feature-heading text-ink"
              >
                {lang === "ms" ? "Koleksi berkaitan" : "More from the catalog"}
              </h2>
              <Link
                href="/products"
                className="inline-flex min-h-[44px] items-center text-[15px] font-medium text-apple-blue underline-offset-4 hover:underline"
              >
                {lang === "ms" ? "Lihat semua produk" : "View all products"}
              </Link>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
              {relatedProducts.map((rel) => {
                const relAvail = evaluateProductAvailability(rel);
                const relName = lang === "ms" ? rel.nameMs : rel.nameEn;
                return (
                  <article
                    key={rel.id}
                    className="flex flex-col justify-between overflow-hidden rounded-[28px] bg-studio-mist p-5 sm:p-6"
                  >
                    <div>
                      <Link
                        href={`/products/${rel.slug}`}
                        className="block overflow-hidden rounded-[10px] bg-gallery-white"
                      >
                        <img
                          src={rel.image}
                          alt={pickText(rel.imageAlt, lang)}
                          width={rel.imageWidth}
                          height={rel.imageHeight}
                          loading="lazy"
                          className={`block aspect-[4/3] w-full object-cover ${
                            rel.imagePosition ?? "object-center"
                          }`}
                        />
                      </Link>
                      <h3 className="mt-4 text-[19px] font-semibold leading-snug tracking-[-0.015em] text-ink">
                        <Link
                          href={`/products/${rel.slug}`}
                          className="transition-colors hover:text-apple-blue"
                        >
                          {relName}
                        </Link>
                      </h3>
                      <p className="mt-1.5 text-[15px] font-semibold text-ink tabular-nums">
                        {relAvail.effectivePriceSen !== null
                          ? formatSenToMyr(relAvail.effectivePriceSen)
                          : pickText(rel.price, lang)}
                      </p>
                    </div>

                    <div className="mt-5 border-t border-hairline-silver pt-4">
                      <Link
                        href={`/products/${rel.slug}`}
                        className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 hover:underline"
                      >
                        {lang === "ms" ? "Lihat produk" : "View product"}
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
