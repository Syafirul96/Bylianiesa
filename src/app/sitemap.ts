import type { MetadataRoute } from "next";
import { getTopLevelCategories } from "@/lib/categoryEngine";
import { getCatalogCategories } from "@/lib/categoryStorage";
import { getCatalogProducts } from "@/lib/cmsStorage";
import { buildCanonicalUrl, getCanonicalSiteUrl } from "@/lib/siteUrl";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getCanonicalSiteUrl();

  const [activeProducts, categories] = await Promise.all([
    getCatalogProducts({ includeInactive: false }),
    getCatalogCategories({ includeInactive: false }),
  ]);

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: buildCanonicalUrl("/", siteUrl), changeFrequency: "weekly", priority: 1 },
    { url: buildCanonicalUrl("/products", siteUrl), changeFrequency: "weekly", priority: 0.9 },
    { url: buildCanonicalUrl("/collections", siteUrl), changeFrequency: "weekly", priority: 0.85 },
    { url: buildCanonicalUrl("/promotions", siteUrl), changeFrequency: "weekly", priority: 0.8 },
    { url: buildCanonicalUrl("/payment", siteUrl), changeFrequency: "monthly", priority: 0.7 },
    { url: buildCanonicalUrl("/track-order", siteUrl), changeFrequency: "monthly", priority: 0.7 },
    { url: buildCanonicalUrl("/about", siteUrl), changeFrequency: "monthly", priority: 0.7 },
    { url: buildCanonicalUrl("/faq", siteUrl), changeFrequency: "monthly", priority: 0.7 },
    { url: buildCanonicalUrl("/contact", siteUrl), changeFrequency: "monthly", priority: 0.6 },
    { url: buildCanonicalUrl("/shipping-policy", siteUrl), changeFrequency: "monthly", priority: 0.5 },
    { url: buildCanonicalUrl("/returns-policy", siteUrl), changeFrequency: "monthly", priority: 0.5 },
    { url: buildCanonicalUrl("/privacy-policy", siteUrl), changeFrequency: "yearly", priority: 0.4 },
    { url: buildCanonicalUrl("/terms", siteUrl), changeFrequency: "yearly", priority: 0.4 },
  ];

  const categoryRoutes: MetadataRoute.Sitemap = getTopLevelCategories(
    categories,
    true
  ).map((cat) => ({
    url: `${siteUrl}/products?category=${encodeURIComponent(cat.categoryId)}`,
    changeFrequency: "weekly",
    priority: 0.85,
  }));

  const productRoutes: MetadataRoute.Sitemap = activeProducts
    .filter((p) => p.status === "active" && !p.archivedAt)
    .map((product) => ({
      url: buildCanonicalUrl(`/products/${product.slug}`, siteUrl),
      lastModified: product.updatedAt,
      changeFrequency: "weekly",
      priority: 0.8,
    }));

  const seen = new Set<string>();
  return [...staticRoutes, ...categoryRoutes, ...productRoutes].filter((entry) => {
    if (seen.has(entry.url)) return false;
    seen.add(entry.url);
    return true;
  });
}
