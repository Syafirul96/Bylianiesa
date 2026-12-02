import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetailClient } from "@/components/ProductDetailClient";
import { getCatalogCategories } from "@/lib/categoryStorage";
import { getActiveProductBySlug, getCatalogProducts } from "@/lib/cmsStorage";
import {
  evaluateProductAvailability,
  formatSenToDecimalInput,
  getActiveVariants,
} from "@/lib/productEngine";
import { buildCanonicalUrl, getCanonicalSiteUrl } from "@/lib/siteUrl";

export const dynamic = "force-dynamic";

function toAbsoluteUrl(pathOrUrl: string, siteUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${siteUrl}${pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getActiveProductBySlug(slug);

  if (!product || product.archivedAt) {
    return {
      title: "Product Not Found",
      robots: { index: false, follow: false },
    };
  }

  const siteUrl = getCanonicalSiteUrl();
  const canonicalUrl = buildCanonicalUrl(`/products/${product.slug}`, siteUrl);
  const primaryImg = product.images[0];
  const sourceName = product.nameEn || product.nameMs;
  const sourceDescription = product.descriptionEn || product.descriptionMs;

  return {
    title: sourceName,
    description: sourceDescription,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      type: "website",
      locale: "en_MY",
      alternateLocale: ["ms_MY"],
      siteName: "Bylianiesa",
      url: canonicalUrl,
      title: `${sourceName} | Bylianiesa`,
      description: sourceDescription,
      images: primaryImg
        ? [
            {
              url: toAbsoluteUrl(primaryImg.url, siteUrl),
              width: primaryImg.width,
              height: primaryImg.height,
              alt: primaryImg.altEn || primaryImg.altMs || sourceName,
            },
          ]
        : [],
    },
    twitter: {
      card: "summary_large_image",
      title: `${sourceName} | Bylianiesa`,
      description: sourceDescription,
      images: primaryImg ? [toAbsoluteUrl(primaryImg.url, siteUrl)] : [],
    },
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [product, allActive, categories] = await Promise.all([
    getActiveProductBySlug(slug),
    getCatalogProducts({ includeInactive: false }),
    getCatalogCategories({ includeInactive: false }),
  ]);

  if (!product || product.archivedAt) {
    notFound();
  }

  const visibleActive = allActive.filter((item) => !item.archivedAt);
  const relatedProducts = visibleActive
    .filter((item) => item.id !== product.id)
    .sort((a, b) => {
      const aSub =
        product.subcategoryId && a.subcategoryId === product.subcategoryId ? 0 : 1;
      const bSub =
        product.subcategoryId && b.subcategoryId === product.subcategoryId ? 0 : 1;
      if (aSub !== bSub) return aSub - bSub;
      const aSame = a.categoryId === product.categoryId ? 0 : 1;
      const bSame = b.categoryId === product.categoryId ? 0 : 1;
      return aSame - bSame;
    })
    .slice(0, 3);

  const siteUrl = getCanonicalSiteUrl();
  const pageUrl = buildCanonicalUrl(`/products/${product.slug}`, siteUrl);
  const activeVariants = getActiveVariants(product);
  const availability = evaluateProductAvailability(
    product,
    activeVariants[0] ?? null
  );

  // Only emit Schema.org Offer with MYR price when a real integer priceSen is configured.
  const offerSchema =
    availability.effectivePriceSen !== null
      ? {
          "@type": "Offer",
          url: pageUrl,
          priceCurrency: "MYR",
          price: formatSenToDecimalInput(availability.effectivePriceSen),
          availability:
            availability.state === "out_of_stock"
              ? "https://schema.org/OutOfStock"
              : "https://schema.org/InStock",
          itemCondition: "https://schema.org/NewCondition",
        }
      : undefined;

  const sourceName = product.nameEn || product.nameMs;
  const sourceDescription = product.descriptionEn || product.descriptionMs;

  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: sourceName,
    alternateName:
      product.nameMs && product.nameMs !== sourceName ? product.nameMs : undefined,
    description: sourceDescription,
    sku: availability.effectiveSku,
    url: pageUrl,
    image: product.images.map((img) => toAbsoluteUrl(img.url, siteUrl)),
    brand: {
      "@type": "Brand",
      name: "Bylianiesa",
    },
    category: product.categoryId,
    ...(offerSchema ? { offers: offerSchema } : {}),
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: toAbsoluteUrl("/", siteUrl),
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Products",
        item: toAbsoluteUrl("/products", siteUrl),
      },
      {
        "@type": "ListItem",
        position: 3,
        name: sourceName,
        item: pageUrl,
      },
    ],
  };

  const safeJsonLd = JSON.stringify([productJsonLd, breadcrumbJsonLd]).replace(
    /</g,
    "\\u003c"
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd }}
      />
      <ProductDetailClient
        product={product}
        relatedProducts={relatedProducts}
        categories={categories}
      />
    </>
  );
}
