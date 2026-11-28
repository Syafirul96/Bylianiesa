import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { LanguageProvider } from "@/context/LanguageContext";
import { SmoothScrollProvider } from "@/components/SmoothScrollProvider";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { getSiteUrl } from "@/lib/siteUrl";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jakarta",
  display: "swap",
});

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  ...(siteUrl ? { metadataBase: new URL(siteUrl) } : {}),
  title: {
    default: "Bylianiesa | Beli Charm Comel, Keychain & Bahan DIY di TikTok Live",
    template: "%s | Bylianiesa",
  },
  description:
    "Pilih charm resin comel, keychain custom nama, manik pastel, dan perkakasan DIY secara langsung dan beli terus di TikTok Live Bylianiesa.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    locale: "ms_MY",
    siteName: "Bylianiesa",
    title: "Bylianiesa | Beli Charm Comel, Keychain & Bahan DIY di TikTok Live",
    description:
      "Pilih charm resin comel, keychain custom nama, manik pastel, dan perkakasan DIY secara langsung dan beli terus di TikTok Live Bylianiesa.",
    images: [
      {
        url: "/images/products/tiktok-live-studio.jpg",
        width: 1376,
        height: 768,
        alt: "Meja studio TikTok Live Bylianiesa bersama charm resin pastel, lobster clasp, dan manik DIY",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Bylianiesa | Beli Charm Comel, Keychain & Bahan DIY di TikTok Live",
    description:
      "Pilih charm resin comel, keychain custom nama, manik pastel, dan perkakasan DIY secara langsung dan beli terus di TikTok Live Bylianiesa.",
    images: ["/images/products/tiktok-live-studio.jpg"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ms" className={plusJakartaSans.variable}>
      <body className="min-h-screen bg-gallery-white text-ink antialiased">
        <LanguageProvider>
          <SmoothScrollProvider>
            <SiteHeader />
            <main id="main-content" tabIndex={-1}>
              {children}
            </main>
            <SiteFooter />
          </SmoothScrollProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
