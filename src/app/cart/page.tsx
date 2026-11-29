import type { Metadata } from "next";
import { CartPageClient } from "@/components/CartPageClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Troli Beli-Belah",
  description:
    "Semak produk, kuantiti, kod diskaun, dan anggaran penghantaran Malaysia sebelum pembayaran Bayarcash.",
  robots: { index: false, follow: false },
};

export default function CartPage() {
  return <CartPageClient />;
}
