import type { Metadata } from "next";
import { CheckoutClient } from "@/components/CheckoutClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Bayarcash Checkout",
  description:
    "Enter your Malaysia shipping details and pay securely via Bayarcash (FPX Personal Banking, DuitNow Online Banking / Wallets, or DuitNow QR).",
  alternates: { canonical: "/checkout" },
  robots: {
    index: false,
    follow: false,
  },
};

export default function CheckoutPage() {
  return <CheckoutClient />;
}
