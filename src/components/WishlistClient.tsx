"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { useCmsContent } from "@/context/CmsContext";
import { useLanguage } from "@/context/LanguageContext";
import { useStorefrontPrefs } from "@/context/StorefrontPrefsContext";
import { pickText } from "@/data/content";
import {
  evaluateProductAvailability,
  formatSenToMyr,
  getActiveVariants,
} from "@/lib/productEngine";

export function WishlistClient() {
  const { lang } = useLanguage();
  const cms = useCmsContent();
  const { addItem, openDrawer } = useCart();
  const { hydrated, wishlistIds, toggleWishlist, clearWishlist } = useStorefrontPrefs();

  const savedProducts = useMemo(() => {
    if (!hydrated || wishlistIds.length === 0) return [];
    const byId = new Map(
      cms.products
        .filter((p) => p.status === "active" && !p.archivedAt)
        .map((p) => [p.id, p])
    );
    return wishlistIds
      .map((id) => byId.get(id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
  }, [hydrated, wishlistIds, cms.products]);

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[1160px] px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="type-kicker text-ink">
              {lang === "ms" ? "Simpanan Anda" : "Saved Items"}
            </p>
            <h1 className="type-section-heading mt-2 text-ink">
              {lang === "ms" ? "Senarai Hajat" : "Your Wishlist"}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {hydrated && savedProducts.length > 0 && (
              <button
                type="button"
                onClick={clearWishlist}
                className="inline-flex min-h-[44px] items-center rounded-full border border-hairline-silver bg-studio-mist px-4 text-[13px] font-medium text-ink hover:bg-control-gray"
              >
                {lang === "ms" ? "Kosongkan Senarai" : "Clear Wishlist"}
              </button>
            )}
            <Link
              href="/products"
              className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 hover:underline"
            >
              {lang === "ms" ? "Teroka katalog" : "Browse catalog"}
            </Link>
          </div>
        </div>

        {!hydrated ? (
          <div aria-busy="true" className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="rounded-[24px] border border-hairline-silver bg-studio-mist p-5"
              >
                <div className="aspect-[4/3] w-full rounded-[14px] bg-control-gray" />
                <div className="mt-4 h-4 w-2/3 rounded bg-control-gray" />
                <div className="mt-2 h-4 w-1/3 rounded bg-control-gray" />
              </div>
            ))}
          </div>
        ) : savedProducts.length === 0 ? (
          <div className="mt-8 rounded-[28px] border border-hairline-silver bg-studio-mist px-6 py-16 text-center">
            <p className="text-[20px] font-semibold text-ink">
              {lang === "ms"
                ? "Senarai hajat anda masih kosong"
                : "Your wishlist is empty"}
            </p>
            <p className="mx-auto mt-2 max-w-[44ch] text-[14px] text-slate">
              {lang === "ms"
                ? "Tekan ikon hati pada mana-mana produk untuk menyimpannya di sini."
                : "Tap the heart button on any product card to save it here."}
            </p>
            <div className="mt-6">
              <Link
                href="/products"
                className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-pricing-blue px-6 text-[14px] font-medium text-gallery-white hover:bg-apple-blue"
              >
                {lang === "ms" ? "Lihat Katalog Produk" : "Browse Products"}
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {savedProducts.map((p) => {
              const firstVar = getActiveVariants(p)[0] ?? null;
              const avail = evaluateProductAvailability(p, firstVar);
              const img = p.images[0];
              return (
                <article
                  key={p.id}
                  className="flex flex-col justify-between overflow-hidden rounded-[24px] border border-hairline-silver bg-studio-mist"
                >
                  <div>
                    <Link
                      href={`/products/${p.slug}`}
                      className="block overflow-hidden bg-gallery-white"
                    >
                      {img && (
                        <img
                          src={img.url}
                          alt={lang === "ms" ? img.altMs || p.nameMs : img.altEn || p.nameEn}
                          width={img.width || 1200}
                          height={img.height || 896}
                          loading="lazy"
                          className="block aspect-[4/3] w-full object-cover"
                        />
                      )}
                    </Link>
                    <div className="p-5">
                      <h2 className="text-[17px] font-semibold text-ink">
                        <Link
                          href={`/products/${p.slug}`}
                          className="hover:text-apple-blue"
                        >
                          {lang === "ms" ? p.nameMs : p.nameEn}
                        </Link>
                      </h2>
                      <p className="mt-1 text-[15px] font-semibold tabular-nums text-ink">
                        {avail.effectivePriceSen !== null
                          ? formatSenToMyr(avail.effectivePriceSen)
                          : pickText(p.price, lang)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 border-t border-hairline-silver bg-gallery-white p-4">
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
                        className="min-h-[44px] flex-1 rounded-full bg-pricing-blue px-4 text-[13px] font-medium text-gallery-white hover:bg-apple-blue"
                      >
                        {lang === "ms" ? "Tambah ke Troli" : "Add to Bag"}
                      </button>
                    ) : (
                      <Link
                        href={`/products/${p.slug}`}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist"
                      >
                        {lang === "ms" ? "Lihat Produk" : "View Item"}
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleWishlist(p.id)}
                      className="min-h-[44px] rounded-full border border-hairline-silver px-3.5 text-[13px] font-medium text-slate hover:text-launch-orange"
                    >
                      {lang === "ms" ? "Buang" : "Remove"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
