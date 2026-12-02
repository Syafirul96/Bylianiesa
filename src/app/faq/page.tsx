import type { Metadata } from "next";
import { FaqClient } from "@/components/FaqClient";
import { FAQ_ITEMS } from "@/data/faq";

export const metadata: Metadata = {
  title: "Soalan Lazim (FAQ)",
  description:
    "Jawapan bagi soalan lazim mengenai pembelian laman web, pembayaran Bayarcash, penghantaran Malaysia, dan penjejakan pesanan Bylianiesa.",
  alternates: {
    canonical: "/faq",
  },
  openGraph: {
    title: "Soalan Lazim (FAQ) | Bylianiesa",
    description:
      "Jawapan bagi soalan lazim mengenai pembelian laman web, pembayaran Bayarcash, penghantaran Malaysia, dan penjejakan pesanan Bylianiesa.",
    url: "/faq",
  },
};

export default function FaqPage() {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_ITEMS.map((item) => ({
      "@type": "Question",
      name: item.qMs,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.aMs,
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
