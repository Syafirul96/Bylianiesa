import type { MetadataRoute } from "next";
import { getTopLevelCategories } from "@/lib/categoryEngine";
import { getCatalogCategories } from "@/lib/categoryStorage";
import { getCatalogProducts } from "@/lib/cmsStorage";
import { getSiteUrl } from "@/lib/siteUrl";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  if (!siteUrl) {
    return [];
  }

  const [activeProducts, categories] = await Promise.all([
    getCatalogProducts({ includeInactive: false }),
    getCatalogCategories({ includeInactive: false }),
  ]);

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${siteUrl}/products`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${siteUrl}/collections`, changeFrequency: "weekly", priority: 0.85 },
    { url: `${siteUrl}/promotions`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${siteUrl}/payment`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${siteUrl}/track-order`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${siteUrl}/about`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${siteUrl}/faq`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${siteUrl}/contact`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${siteUrl}/shipping-policy`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${siteUrl}/returns-policy`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${siteUrl}/privacy-policy`, changeFrequency: "yearly", priority: 0.4 },
    { url: `${siteUrl}/terms`, changeFrequency: "yearly", priority: 0.4 },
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
    .filter((p) => !p.archivedAt)
    .map((product) => ({
      url: `${siteUrl}/products/${product.slug}`,
      lastModified: product.updatedAt,
      changeFrequency: "weekly",
      priority: 0.8,
    }));

  return [...staticRoutes, ...categoryRoutes, ...productRoutes];
}
