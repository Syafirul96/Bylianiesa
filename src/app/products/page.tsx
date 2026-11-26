import type { Metadata } from "next";
import { ProductsClient } from "@/components/ProductsClient";

export const metadata: Metadata = {
  title: "Produk & Bahan DIY | Products",
  description:
    "Katalog charms resin comel, pek borong, lobster clasp logam pastel, manik DIY, dan keychain nama custom dari Bylianiesa.",
};

export default function ProductsPage() {
  return <ProductsClient />;
}
