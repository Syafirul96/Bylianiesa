import type { Metadata } from "next";
import { ProductsClient } from "@/components/ProductsClient";

export const metadata: Metadata = {
  title: "Koleksi Produk TikTok Live",
  description:
    "Galeri koleksi charm resin comel, pek borong charms, lobster clasp pastel, manik DIY, dan keychain custom yang dijual terus di TikTok Live Bylianiesa.",
};

export default function ProductsPage() {
  return <ProductsClient />;
}
