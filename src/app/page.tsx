import type { Metadata } from "next";
import { HomeClient } from "@/components/HomeClient";
import { getCmsContent } from "@/lib/cmsStorage";
import { getCanonicalSiteUrl } from "@/lib/siteUrl";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

export default async function HomePage() {
  const [cms, baseUrl] = [await getCmsContent(), getCanonicalSiteUrl()];

  const orgJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Bylianiesa",
    url: baseUrl,
    logo: `${baseUrl}/icon-512.png`,
    sameAs: [cms.links.tiktokUrl].filter(Boolean),
  };

  const websiteJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Bylianiesa",
    url: baseUrl,
    potentialAction: {
      "@type": "SearchAction",
      target: `${baseUrl}/search?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };

  const safeJsonLd = JSON.stringify([orgJsonLd, websiteJsonLd]).replace(
    /</g,
    "\\u003c"
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd }}
      />
      <HomeClient />
    </>
  );
}
