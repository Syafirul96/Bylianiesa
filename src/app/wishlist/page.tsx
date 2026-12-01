import type { Metadata } from "next";
import { WishlistClient } from "@/components/WishlistClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Senarai Hajat",
  description: "Produk Bylianiesa yang anda simpan untuk semakan dan pembelian semula.",
  alternates: { canonical: "/wishlist" },
  robots: { index: false, follow: false },
};

export default function WishlistPage() {
  return <WishlistClient />;
}
