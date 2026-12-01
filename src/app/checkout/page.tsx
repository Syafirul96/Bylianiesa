import type { Metadata } from "next";
import { CheckoutClient } from "@/components/CheckoutClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pembayaran Bayarcash",
  description:
    "Lengkapkan butiran penghantaran Malaysia dan bayar dengan selamat melalui Bayarcash (FPX Perbankan Peribadi, DuitNow Online Banking / E-Dompet, atau DuitNow QR).",
  alternates: { canonical: "/checkout" },
  robots: {
    index: false,
    follow: false,
  },
};

export default function CheckoutPage() {
  return <CheckoutClient />;
}
