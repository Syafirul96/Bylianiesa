"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCmsContent } from "@/context/CmsContext";
import { useLanguage } from "@/context/LanguageContext";
import { pickText } from "@/data/content";
import { queryCatalogProducts } from "@/lib/catalogQuery";
import type { CatalogCategoryRecord } from "@/lib/categoryEngine";
import {
  evaluateProductAvailability,
  formatSenToMyr,
  getActiveVariants,
} from "@/lib/productEngine";

export function SearchPageClient({
  categories,
}: {
  categories: CatalogCategoryRecord[];
}) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { lang } = useLanguage();
  const cms = useCmsContent();

  const initialQ = searchParams.get("q") ?? "";
  const [query, setQuery] = useState(initialQ);

  useEffect(() => {
    setQuery(searchParams.get("q") ?? "");
  }, [searchParams]);

  const activeProducts = useMemo(
    () => cms.products.filter((p) => p.status === "active" && !p.archivedAt),
    [cms.products]
  );

  const results = useMemo(
    () =>
      queryCatalogProducts(
        activeProducts,
        {
          q: query,
          category: "all",
          subcategory: "all",
          minPriceSen: null,
          maxPriceSen: null,
          availability: "all",
          badge: "all",
          sort: "featured",
          page: 1,
          pageSize: 24,
        },
        categories
      ),
    [activeProducts, query, categories]
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim();
    router.replace(cleaned ? `/search?q=${encodeURIComponent(cleaned)}` : "/search");
  };

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[1160px] px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:px-8">
        <p className="type-kicker text-ink">
          {lang === "ms" ? "Carian Katalog" : "Catalog Search"}
        </p>
        <h1 className="type-section-heading mt-2 text-ink">
          {query.trim()
            ? lang === "ms"
              ? `Keputusan untuk "${query.trim()}"`
              : `Results for "${query.trim()}"`
            : lang === "ms"
              ? "Cari Produk Bylianiesa"
              : "Search Bylianiesa Products"}
        </h1>

        <form onSubmit={handleSubmit} className="mt-6 flex max-w-[680px] gap-2">
          <label htmlFor="search-page-input" className="sr-only">
            {lang === "ms" ? "Kata kunci carian" : "Search keywords"}
          </label>
          <input
            id="search-page-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              lang === "ms"
                ? "Taip nama produk, charm, keychain, warna, atau SKU..."
                : "Type product name, charm, keychain, colour, or SKU..."
            }
            className="search-input-clean min-h-[48px] flex-1 rounded-full border border-steel bg-studio-mist px-5 text-[15px] text-ink placeholder:text-slate"
          />
          <button
            type="submit"
            className="min-h-[48px] shrink-0 rounded-full bg-ink px-6 text-[14px] font-medium text-gallery-white hover:opacity-85"
          >
            {lang === "ms" ? "Cari" : "Search"}
          </button>
        </form>

        <p aria-live="polite" className="mt-5 text-[14px] text-slate tabular-nums">
          {lang === "ms"
            ? `${results.totalItems} produk ditemui`
            : `${results.totalItems} product(s) found`}
        </p>

        {results.items.length === 0 ? (
          <div className="mt-6 rounded-[28px] border border-hairline-silver bg-studio-mist px-6 py-14 text-center">
            <p className="text-[19px] font-semibold text-ink">
              {lang === "ms"
                ? "Tiada produk sepadan ditemui"
                : "No matching products found"}
            </p>
            <p className="mx-auto mt-2 max-w-[46ch] text-[14px] text-slate">
              {lang === "ms"
                ? "Cuba kata kunci lain seperti charm, keychain, lobster clasp, atau lihat semua kategori."
                : "Try another keyword such as charm, keychain, lobster clasp, or browse all categories."}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  router.replace("/search");
                }}
                className="min-h-[44px] rounded-full bg-ink px-5 text-[14px] font-medium text-gallery-white"
              >
                {lang === "ms" ? "Padam Carian" : "Clear Search"}
              </button>
              <Link
                href="/products"
                className="inline-flex min-h-[44px] items-center rounded-full border border-steel bg-gallery-white px-5 text-[14px] font-medium text-ink"
              >
                {lang === "ms" ? "Buka Katalog Penuh" : "Open Full Catalog"}
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {results.items.map((p) => {
              const firstVar = getActiveVariants(p)[0] ?? null;
              const avail = evaluateProductAvailability(p, firstVar);
              const img = p.images[0];
              return (
                <Link
                  key={p.id}
                  href={`/products/${p.slug}`}
                  className="group overflow-hidden rounded-[24px] border border-hairline-silver bg-studio-mist transition-colors hover:border-steel"
                >
                  <div className="overflow-hidden bg-gallery-white">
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
                  </div>
                  <div className="p-5">
                    <p className="text-[17px] font-semibold text-ink group-hover:text-apple-blue">
                      {lang === "ms" ? p.nameMs : p.nameEn}
                    </p>
                    <p className="mt-1 line-clamp-2 text-[13px] text-slate">
                      {lang === "ms" ? p.descriptionMs : p.descriptionEn}
                    </p>
                    <p className="mt-3 text-[15px] font-semibold tabular-nums text-ink">
                      {avail.effectivePriceSen !== null
                        ? formatSenToMyr(avail.effectivePriceSen)
                        : pickText(p.price, lang)}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
