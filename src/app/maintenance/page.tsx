import type { Metadata } from "next";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { getCmsContent } from "@/lib/cmsStorage";
import {
  LOCALE_COOKIE_NAME,
  getCustomerSupportLabel,
  resolveInitialLocale,
} from "@/lib/i18n";
import { getStoreSettings } from "@/lib/storeSettingsStorage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Scheduled Maintenance",
  description: "The Bylianiesa storefront is currently undergoing scheduled maintenance.",
  alternates: { canonical: "/maintenance" },
  robots: { index: false, follow: false },
};

export default async function MaintenancePage() {
  const [cms, settings, cookieStore, headerStore] = await Promise.all([
    getCmsContent(),
    getStoreSettings().catch(() => null),
    cookies(),
    headers(),
  ]);
  const { locale } = resolveInitialLocale({
    cookieLocale: cookieStore.get(LOCALE_COOKIE_NAME)?.value,
    acceptLanguageHeader: headerStore.get("accept-language"),
  });
  const isMs = locale === "ms";
  const whatsappUrl = settings?.whatsappSupportUrl || cms.links.whatsappUrl;

  const messageEn =
    settings?.maintenanceMessageEn ||
    "The Bylianiesa storefront is currently undergoing scheduled maintenance. For order assistance or product enquiries, contact our customer service team.";
  const messageMs =
    settings?.maintenanceMessageMs ||
    "Laman web Bylianiesa sedang menjalani penyelenggaraan berjadual. Untuk bantuan pesanan atau pertanyaan produk, hubungi pasukan khidmat pelanggan kami.";

  return (
    <main id="main-content" className="min-h-screen bg-gallery-white">
      <section className="mx-auto flex min-h-screen max-w-[680px] flex-col items-center justify-center px-4 py-16 text-center sm:px-6 lg:px-8">
        <img
          src="/images/brand/bylianiesa-mark.svg"
          alt="Bylianiesa"
          width={56}
          height={40}
          className="mb-5 block"
        />
        <p className="text-[12px] font-semibold text-launch-orange">
          {isMs ? "Penyelenggaraan Berjadual" : "Scheduled Maintenance"}
        </p>
        <h1 className="type-section-heading mt-2 text-ink">
          {isMs
            ? "Bylianiesa akan kembali sebentar lagi."
            : "Bylianiesa will be back shortly."}
        </h1>
        <p className="type-body mt-4 text-slate">
          {isMs ? messageMs : messageEn}
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-pricing-blue px-6 text-[14px] font-medium text-gallery-white hover:bg-apple-blue transition-colors"
          >
            {getCustomerSupportLabel(locale)}
          </a>
          <Link
            href="/"
            className="inline-flex min-h-[46px] items-center justify-center rounded-full border border-hairline-silver bg-studio-mist px-5 text-[14px] font-medium text-ink hover:bg-control-gray transition-colors"
          >
            {isMs ? "Muat Semula" : "Refresh"}
          </Link>
        </div>
      </section>
    </main>
  );
}
