"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { useCmsContent } from "@/context/CmsContext";
import { useLanguage } from "@/context/LanguageContext";
import {
  computeDiscountPercentage,
  evaluateProductAvailability,
  formatSenToMyr,
  getActiveVariants,
} from "@/lib/productEngine";

export function PromotionsClient() {
  const { lang } = useLanguage();
  const cms = useCmsContent();
  const { addItem, openDrawer } = useCart();

  const discountedProducts = useMemo(
    () =>
      cms.products.filter(
        (p) =>
          p.status === "active" &&
          !p.archivedAt &&
          computeDiscountPercentage(p.priceSen, p.compareAtPriceSen) !== null
      ),
    [cms.products]
  );

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[1160px] px-4 pb-10 pt-10 sm:px-6 sm:pt-14 lg:px-8">
        <p className="text-[13px] font-semibold text-launch-orange">
          {lang === "ms" ? "Promosi Rasmi Laman Web" : "Official Storefront Promotions"}
        </p>
        <h1 className="type-hero mt-2 max-w-[18ch] text-ink">
          {lang === "ms"
            ? "Tawaran harga promosi semasa."
            : "Current promotional offers."}
        </h1>
        <p className="type-body mt-4 max-w-[58ch] text-slate">
          {lang === "ms"
            ? "Hanya produk dengan potongan harga sebenar yang disahkan dalam katalog Bylianiesa dipaparkan di sini. Jika anda mempunyai kod kupon, masukkan di halaman troli atau checkout."
            : "Only active catalog products with verified promotional pricing appear here. If you hold a discount code, apply it in your bag or at checkout."}
        </p>
      </section>

      <section className="bg-studio-mist py-12 sm:py-16">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
          {discountedProducts.length === 0 ? (
            <div className="rounded-[28px] border border-hairline-silver bg-gallery-white px-6 py-14 text-center">
              <p className="text-[20px] font-semibold text-ink">
                {lang === "ms"
                  ? "Tiada produk promosi aktif buat masa ini"
                  : "No active product promotions right now"}
              </p>
              <p className="mx-auto mt-2 max-w-[46ch] text-[14px] text-slate">
                {lang === "ms"
                  ? "Sila semak katalog penuh Bylianiesa untuk koleksi produk dan stok terbaharu."
                  : "Browse the full Bylianiesa catalog for current collections and new stock arrivals."}
              </p>
              <div className="mt-6">
                <Link
                  href="/products"
                  className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-ink px-6 text-[14px] font-medium text-gallery-white"
                >
                  {lang === "ms" ? "Lihat Semua Produk" : "Browse All Products"}
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {discountedProducts.map((p) => {
                const firstVar = getActiveVariants(p)[0] ?? null;
                const avail = evaluateProductAvailability(p, firstVar);
                const pct = computeDiscountPercentage(
                  avail.effectivePriceSen,
                  avail.effectiveCompareAtPriceSen
                );
                const img = p.images[0];

                return (
                  <article
                    key={p.id}
                    className="group flex flex-col justify-between overflow-hidden rounded-[24px] border border-hairline-silver bg-gallery-white"
                  >
                    <div>
                      <Link
                        href={`/products/${p.slug}`}
                        className="relative block overflow-hidden bg-studio-mist"
                      >
                        {img && (
                          <img
                            src={img.url}
                            alt={lang === "ms" ? img.altMs || p.nameMs : img.altEn || p.nameEn}
                            width={img.width || 1200}
                            height={img.height || 896}
                            loading="lazy"
                            className="block aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        )}
                        {pct !== null && (
                          <span className="absolute left-3 top-3 rounded-full bg-pricing-blue px-3 py-1 text-[12px] font-semibold tabular-nums text-gallery-white">
                            {`-${pct}%`}
                          </span>
                        )}
                      </Link>
                      <div className="p-5">
                        <Link
                          href={`/products/${p.slug}`}
                          className="text-[18px] font-semibold text-ink hover:text-apple-blue"
                        >
                          {lang === "ms" ? p.nameMs : p.nameEn}
                        </Link>
                        <p className="mt-1.5 line-clamp-2 text-[14px] text-slate">
                          {lang === "ms" ? p.descriptionMs : p.descriptionEn}
                        </p>
                      </div>
                    </div>

                    <div className="border-t border-hairline-silver p-5 space-y-3">
                      {avail.effectivePriceSen !== null && (
                        <div className="flex items-baseline gap-2.5">
                          <span className="text-[20px] font-semibold tabular-nums text-ink">
                            {formatSenToMyr(avail.effectivePriceSen)}
                          </span>
                          {avail.effectiveCompareAtPriceSen !== null && (
                            <span className="text-[14px] tabular-nums text-slate line-through">
                              {formatSenToMyr(avail.effectiveCompareAtPriceSen)}
                            </span>
                          )}
                        </div>
                      )}
                      {avail.websitePurchasable && p.customOptions.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            addItem({
                              productId: p.id,
                              variantId: firstVar?.variantId ?? null,
                              customOptions: {},
                              quantity: 1,
                              maxStock: avail.effectiveStockQuantity,
                            });
                            openDrawer();
                          }}
                          className="min-h-[44px] w-full rounded-full bg-pricing-blue px-4 text-[14px] font-medium text-gallery-white hover:bg-apple-blue"
                        >
                          {lang === "ms" ? "Tambah ke Troli" : "Add to Bag"}
                        </button>
                      ) : (
                        <Link
                          href={`/products/${p.slug}`}
                          className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full border border-steel bg-gallery-white px-4 text-[14px] font-medium text-ink hover:bg-studio-mist"
                        >
                          {lang === "ms" ? "Lihat Produk" : "View Product"}
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
