import type { Metadata } from "next";
import { ProductsClient } from "@/components/ProductsClient";
import { getCatalogCategories } from "@/lib/categoryStorage";
import { getCatalogProducts } from "@/lib/cmsStorage";
import { buildCanonicalUrl, getCanonicalSiteUrl } from "@/lib/siteUrl";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Katalog Produk Bylianiesa",
  description:
    "Terokai koleksi charm resin comel, pek borong charm, keychain custom, dan aksesori DIY Bylianiesa dengan carian pintar, penapis kategori, dan maklumat stok terkini.",
  alternates: {
    canonical: "/products",
  },
};

export default async function ProductsPage() {
  const [activeProducts, categories] = await Promise.all([
    getCatalogProducts({ includeInactive: false }),
    getCatalogCategories({ includeInactive: false }),
  ]);

  const siteUrl = getCanonicalSiteUrl();
  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Katalog Produk Bylianiesa",
    url: buildCanonicalUrl("/products", siteUrl),
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: activeProducts.length,
      itemListElement: activeProducts.slice(0, 24).map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: buildCanonicalUrl(`/products/${product.slug}`, siteUrl),
        name: product.nameMs,
      })),
    },
  };
  const safeJsonLd = JSON.stringify(collectionJsonLd).replace(/</g, "\\u003c");

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd }}
      />
      <ProductsClient initialCategories={categories} />
    </>
  );
}
