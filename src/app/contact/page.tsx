import type { Metadata } from "next";
import { ContactClient } from "@/components/ContactClient";

export const metadata: Metadata = {
  title: "TikTok Live & Pertanyaan Pelanggan",
  description:
    "Beli terus dalam TikTok Live Bylianiesa atau hubungi kami melalui WhatsApp dan borang pertanyaan untuk soalan stok, bahan, dan sesi Live.",
  alternates: {
    canonical: "/contact",
  },
};

export default function ContactPage() {
  return <ContactClient />;
}
