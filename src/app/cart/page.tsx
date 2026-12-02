import type { Metadata } from "next";
import { CartPageClient } from "@/components/CartPageClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shopping Cart",
  description:
    "Review items, quantities, discount codes, and Malaysia shipping estimates before Bayarcash checkout.",
  alternates: { canonical: "/cart" },
  robots: { index: false, follow: false },
};

export default function CartPage() {
  return <CartPageClient />;
}
