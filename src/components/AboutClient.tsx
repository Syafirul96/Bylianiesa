"use client";

import Link from "next/link";
import { useCmsContent } from "@/context/CmsContext";
import { useLanguage } from "@/context/LanguageContext";
import { pickText } from "@/data/content";

export function AboutClient() {
  const { lang } = useLanguage();
  const cms = useCmsContent();
  const story = cms.siteCopy.story;

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[1160px] px-4 pb-12 pt-10 sm:px-6 sm:pt-14 lg:px-8">
        <p className="type-kicker text-ink">
          {lang === "ms" ? "Tentang Bylianiesa" : "About Bylianiesa"}
        </p>
        <h1 className="type-hero mt-3 max-w-[18ch] text-ink">
          {lang === "ms"
            ? "Studio charm, aksesori DIY, dan keychain custom Malaysia."
            : "Malaysia's studio for charms, DIY hardware, and custom keychains."}
        </h1>
        <p className="type-body mt-4 max-w-[60ch] text-slate">
          {pickText(cms.siteCopy.footer.tagline, lang)}
        </p>
      </section>

      <section className="bg-studio-mist py-12 sm:py-16">
        <div className="mx-auto grid max-w-[1160px] grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="space-y-4 lg:col-span-6">
            <h2 className="type-feature-heading text-ink">
              {pickText(story.heading, lang)}
            </h2>
            {story.paragraphs[lang].map((p, idx) => (
              <p key={idx} className="type-body text-slate">
                {p}
              </p>
            ))}
          </div>
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-[28px] border border-hairline-silver bg-gallery-white">
              <img
                src="/images/products/craft-atelier.jpg"
                alt={
                  lang === "ms"
                    ? "Meja kraf dan komponen aksesori Bylianiesa"
                    : "Bylianiesa craft desk and accessory components"
                }
                width={1376}
                height={768}
                loading="lazy"
                className="block aspect-[16/9] w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="bg-gallery-white py-12 sm:py-16">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
          <h2 className="type-feature-heading text-ink">
            {lang === "ms" ? "Bagaimana Anda Boleh Membeli" : "How You Can Shop"}
          </h2>
          <div className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-[24px] border border-hairline-silver bg-studio-mist p-6">
              <h3 className="text-[19px] font-semibold text-ink">
                {lang === "ms"
                  ? "Pembelian Terus di Laman Web"
                  : "Direct Website Ordering"}
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed text-slate">
                {lang === "ms"
                  ? "Pilih produk yang ditanda Beli Terus, tetapkan variasi atau nama custom, kira kadar penghantaran Malaysia secara automatik, dan lengkapkan bayaran melalui Bayarcash."
                  : "Browse items marked Direct Buy, choose variants or custom names, get live Malaysian postcode shipping rates, and settle securely via Bayarcash."}
              </p>
              <Link
                href="/products"
                className="mt-4 inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 hover:underline"
              >
                {lang === "ms" ? "Lihat katalog laman web" : "Browse website catalog"}
              </Link>
            </div>

            <div className="rounded-[24px] border border-hairline-silver bg-studio-mist p-6">
              <h3 className="text-[19px] font-semibold text-ink">
                {lang === "ms" ? "Tempahan Custom & Borong Studio" : "Custom & Bulk Studio Orders"}
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed text-slate">
                {lang === "ms"
                  ? "Untuk tempahan keychain nama majlis, pek borong charm dalam kuantiti besar, atau soalan stok, hubungi studio kami terus melalui borang pertanyaan atau WhatsApp."
                  : "For custom event name keychains, bulk charm orders, or stock inquiries, reach our studio directly through the contact form or WhatsApp."}
              </p>
              <div className="mt-4 flex flex-wrap gap-4">
                <Link
                  href="/contact"
                  className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 hover:underline"
                >
                  {lang === "ms" ? "Hubungi studio" : "Contact studio"}
                </Link>
                <Link
                  href="/collections"
                  className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-ink underline-offset-4 hover:underline"
                >
                  {lang === "ms" ? "Lihat koleksi" : "View collections"}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
