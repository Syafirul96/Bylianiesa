import type { MetadataRoute } from "next";
import { getCanonicalSiteUrl } from "@/lib/siteUrl";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getCanonicalSiteUrl();

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/api/admin",
        "/checkout",
        "/cart",
        "/account",
        "/wishlist",
        "/maintenance",
        "/api/orders",
        "/api/account",
        "/api/checkout",
        "/api/payments",
        "/api/cart",
        "/api/coupons",
        "/api/shipping",
      ],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
