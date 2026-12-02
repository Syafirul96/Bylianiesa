import type { Metadata } from "next";
import { FaqClient } from "@/components/FaqClient";
import { FAQ_ITEMS } from "@/data/faq";

export const metadata: Metadata = {
  title: "Frequently Asked Questions (FAQ)",
  description:
    "Answers to common questions about ordering on Bylianiesa, Bayarcash payments, Malaysia shipping, and order tracking.",
  alternates: {
    canonical: "/faq",
  },
  openGraph: {
    title: "Frequently Asked Questions (FAQ) | Bylianiesa",
    description:
      "Answers to common questions about ordering on Bylianiesa, Bayarcash payments, Malaysia shipping, and order tracking.",
    url: "/faq",
  },
};

export default function FaqPage() {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_ITEMS.map((item) => ({
      "@type": "Question",
      name: item.qEn,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.aEn,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(faqJsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <FaqClient />
    </>
  );
}
