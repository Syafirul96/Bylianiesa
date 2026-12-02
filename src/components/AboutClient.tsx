"use client";

import Link from "next/link";
import { useCmsContent } from "@/context/CmsContext";
import { useLanguage } from "@/context/LanguageContext";
import { getCustomerSupportLabel } from "@/lib/i18n";
import { pickText } from "@/data/content";

export function AboutClient() {
  const { lang } = useLanguage();
  const cms = useCmsContent();
  const story = cms.siteCopy.story;
  const whatsappUrl = cms.links.whatsappUrl;

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[1160px] px-4 pb-12 pt-10 sm:px-6 sm:pt-14 lg:px-8">
        <p className="type-kicker text-ink">
          {lang === "ms" ? "Tentang Bylianiesa" : "About Bylianiesa"}
        </p>
        <h1 className="type-hero mt-3 max-w-[18ch] text-ink">
          {lang === "ms"
            ? "Studio charm, aksesori DIY, dan keychain Malaysia."
            : "Malaysia's studio for charms, DIY hardware, and keychains."}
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
                src={story.image || "/images/products/craft-atelier.jpg"}
                alt={
                  pickText(story.imageAlt, lang) ||
                  (lang === "ms"
                    ? "Meja kraf dan komponen aksesori Bylianiesa"
                    : "Bylianiesa craft desk and accessory components")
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
            {lang === "ms" ? "Cara Pembelian & Sokongan Pelanggan" : "Shopping & Customer Support"}
          </h2>
          <div className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-[28px] border border-hairline-silver bg-studio-mist p-6 sm:p-7">
              <h3 className="text-[19px] font-semibold text-ink">
                {lang === "ms"
                  ? "Pembelian Rasmi di Laman Web"
                  : "Official Website Purchasing"}
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed text-slate">
                {lang === "ms"
                  ? "Semua pembelian produk Bylianiesa dibuat terus melalui katalog laman web ini. Pilih variasi dan pilihan custom anda, semak kadar penghantaran Malaysia secara automatik, dan lengkapkan pembayaran melalui Bayarcash."
                  : "All Bylianiesa purchases are completed directly on this website. Select your variants and custom options, review live Malaysian postcode shipping rates, and check out through Bayarcash."}
              </p>
              <Link
                href="/products"
                className="mt-4 inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 hover:underline"
              >
                {lang === "ms" ? "Lihat katalog laman web" : "Browse website catalog"}
              </Link>
            </div>

            <div className="rounded-[28px] border border-hairline-silver bg-studio-mist p-6 sm:p-7">
              <h3 className="text-[19px] font-semibold text-ink">
                {lang === "ms" ? "Khidmat Pelanggan Bylianiesa" : "Bylianiesa Customer Service"}
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed text-slate">
                {lang === "ms"
                  ? "Perlukan maklumat lanjut mengenai produk, bantuan status pesanan, soalan penghantaran, atau sokongan selepas jualan? Hubungi pasukan khidmat pelanggan kami."
                  : "Need product details, order status assistance, shipping help, or after-sales support? Reach out to our customer service team."}
              </p>
              <div className="mt-4 flex flex-wrap gap-4">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 hover:underline"
                >
                  {getCustomerSupportLabel(lang)}
                </a>
                <Link
                  href="/track-order"
                  className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-ink underline-offset-4 hover:underline"
                >
                  {lang === "ms" ? "Jejak pesanan" : "Track order"}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
