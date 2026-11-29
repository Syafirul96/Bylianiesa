import { HomeClient } from "@/components/HomeClient";
import { getCmsContent } from "@/lib/cmsStorage";
import { getSiteUrl } from "@/lib/siteUrl";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [cms, siteUrl] = [await getCmsContent(), getSiteUrl()];
  const baseUrl = siteUrl || "https://bylianiesa.vercel.app";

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
