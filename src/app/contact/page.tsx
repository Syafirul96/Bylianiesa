import type { Metadata } from "next";
import { ContactClient } from "@/components/ContactClient";

export const metadata: Metadata = {
  title: "Hubungi Studio & Pertanyaan Pelanggan",
  description:
    "Hubungi studio Bylianiesa melalui WhatsApp, borang pertanyaan, atau saluran sosial rasmi kami untuk soalan produk, tempahan custom, dan sokongan pesanan.",
  alternates: {
    canonical: "/contact",
  },
};

export default function ContactPage() {
  return <ContactClient />;
}
