"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useCmsContent } from "@/context/CmsContext";
import { useLanguage } from "@/context/LanguageContext";
import {
  buildDefaultCatalogCategories,
  getSubcategoriesFor,
  getTopLevelCategories,
  type CatalogCategoryRecord,
} from "@/lib/categoryEngine";

export function CollectionsClient({
  categories: propCategories,
}: {
  categories: CatalogCategoryRecord[];
}) {
  const { lang } = useLanguage();
  const cms = useCmsContent();

  const categories = useMemo(
    () =>
      propCategories.length > 0
        ? propCategories
        : buildDefaultCatalogCategories(),
    [propCategories]
  );

  const topCategories = useMemo(
    () => getTopLevelCategories(categories, true),
    [categories]
  );

  const activeProducts = useMemo(
    () => cms.products.filter((p) => p.status === "active" && !p.archivedAt),
    [cms.products]
  );

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[1160px] px-4 pb-10 pt-10 sm:px-6 sm:pt-14 lg:px-8">
        <p className="type-kicker text-ink">
          {lang === "ms" ? "Koleksi Bylianiesa" : "Bylianiesa Collections"}
        </p>
        <h1 className="type-hero mt-3 max-w-[18ch] text-ink">
          {lang === "ms"
            ? "Teroka mengikut kategori kraf."
            : "Explore by craft category."}
        </h1>
        <p className="type-body mt-4 max-w-[58ch] text-slate">
          {lang === "ms"
            ? "Semua koleksi di bawah dipautkan terus kepada stok dan kategori aktif dalam katalog Bylianiesa."
            : "Every collection below maps directly to active categories and live products in the Bylianiesa catalog."}
        </p>
      </section>

      <section className="bg-studio-mist py-12 sm:py-16">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {topCategories.map((cat) => {
              const catProducts = activeProducts.filter(
                (p) => p.categoryId === cat.categoryId
              );
              const subs = getSubcategoriesFor(categories, cat.categoryId, true);
              const coverImg =
                catProducts[0]?.images[0]?.url || "/images/products/charms-pack.jpg";

              return (
                <article
                  key={cat.categoryId}
                  className="flex flex-col justify-between overflow-hidden rounded-[28px] border border-hairline-silver bg-gallery-white"
                >
                  <div>
                    <Link
                      href={`/products?category=${encodeURIComponent(cat.categoryId)}`}
                      className="group block overflow-hidden bg-studio-mist"
                    >
                      <img
                        src={coverImg}
                        alt={lang === "ms" ? cat.nameMs : cat.nameEn}
                        width={1200}
                        height={896}
                        loading="lazy"
                        decoding="async"
                        className="block aspect-[16/10] w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                      />
                    </Link>

                    <div className="p-6">
                      <div className="flex items-baseline justify-between gap-2">
                        <h2 className="text-[22px] font-semibold tracking-[-0.015em] text-ink">
                          {lang === "ms" ? cat.nameMs : cat.nameEn}
                        </h2>
                        <span className="text-[13px] font-medium tabular-nums text-slate">
                          {lang === "ms"
                            ? `${catProducts.length} produk`
                            : `${catProducts.length} item(s)`}
                        </span>
                      </div>

                      {subs.length > 0 && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          {subs.map((sub) => (
                            <Link
                              key={sub.categoryId}
                              href={`/products?category=${encodeURIComponent(
                                cat.categoryId
                              )}&subcategory=${encodeURIComponent(sub.categoryId)}`}
                              className="inline-flex min-h-[38px] items-center rounded-full border border-hairline-silver bg-studio-mist px-3.5 text-[12px] font-medium text-ink hover:border-steel"
                            >
                              {lang === "ms" ? sub.nameMs : sub.nameEn}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="border-t border-hairline-silver px-6 py-4">
                    <Link
                      href={`/products?category=${encodeURIComponent(cat.categoryId)}`}
                      className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 hover:underline"
                    >
                      {lang === "ms"
                        ? `Lihat koleksi ${cat.nameMs}`
                        : `Browse ${cat.nameEn}`}
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
