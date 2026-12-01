import type { Metadata } from "next";
import { AboutClient } from "@/components/AboutClient";

export const metadata: Metadata = {
  title: "Tentang Bylianiesa",
  description:
    "Kenali studio kraf Bylianiesa di Malaysia: pembekal charm borong, komponen DIY, dan keychain custom berkualiti melalui laman web dan TikTok Live.",
  alternates: {
    canonical: "/about",
  },
};

export default function AboutPage() {
  return <AboutClient />;
}
