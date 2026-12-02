import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { cookies, headers } from "next/headers";
import "./globals.css";
import { LanguageProvider } from "@/context/LanguageContext";
import { CmsProvider } from "@/context/CmsContext";
import { CartProvider } from "@/context/CartContext";
import { StorefrontPrefsProvider } from "@/context/StorefrontPrefsContext";
import { StorefrontShell } from "@/components/StorefrontShell";
import { getCmsContent } from "@/lib/cmsStorage";
import { sanitizeCmsForPublicStorefront } from "@/lib/cmsValidation";
import { LOCALE_COOKIE_NAME, resolveInitialLocale } from "@/lib/i18n";
import { getCanonicalSiteUrl } from "@/lib/siteUrl";

export const dynamic = "force-dynamic";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jakarta",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = getCanonicalSiteUrl();
  const cms = sanitizeCmsForPublicStorefront(await getCmsContent());
  const titleDefault = cms.seo.siteTitleDefault.en || cms.seo.siteTitleDefault.ms;
  const description = cms.seo.siteDescription.en || cms.seo.siteDescription.ms;
  const ogImage = cms.seo.ogImage;
  const ogImageAlt = cms.seo.ogImageAlt.en || cms.seo.ogImageAlt.ms;

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: titleDefault,
      template: "%s | Bylianiesa",
    },
    description,
    manifest: "/manifest.json",
    icons: {
      icon: [
        { url: "/icon.svg", type: "image/svg+xml" },
        { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
        { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      ],
      apple: [
        { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
      ],
    },
    openGraph: {
      type: "website",
      locale: "en_MY",
      alternateLocale: ["ms_MY"],
      siteName: "Bylianiesa",
      title: titleDefault,
      description,
      images: [
        {
          url: ogImage,
          width: 1376,
          height: 768,
          alt: ogImageAlt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: titleDefault,
      description,
      images: [ogImage],
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [cmsRaw, cookieStore, headerStore] = await Promise.all([
    getCmsContent(),
    cookies(),
    headers(),
  ]);
  const cms = sanitizeCmsForPublicStorefront(cmsRaw);
  const { locale, source } = resolveInitialLocale({
    cookieLocale: cookieStore.get(LOCALE_COOKIE_NAME)?.value,
    acceptLanguageHeader: headerStore.get("accept-language"),
  });

  return (
    <html lang={locale} className={plusJakartaSans.variable}>
      <body className="min-h-screen bg-gallery-white text-ink antialiased">
        <LanguageProvider initialLocale={locale} initialSource={source}>
          <CmsProvider initialContent={cms}>
            <StorefrontPrefsProvider>
              <CartProvider>
                <StorefrontShell>{children}</StorefrontShell>
              </CartProvider>
            </StorefrontPrefsProvider>
          </CmsProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
