import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { LanguageProvider } from "@/context/LanguageContext";
import { SmoothScrollProvider } from "@/components/SmoothScrollProvider";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Bylianiesa | Beli Charm Comel, Keychain & Bahan DIY di TikTok Live",
    template: "%s | Bylianiesa",
  },
  description:
    "Pilih charm resin comel, keychain custom nama, manik pastel, dan perkakasan DIY secara langsung dan beli terus di TikTok Live Bylianiesa.",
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
