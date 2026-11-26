import type { Metadata } from "next";
import { ProductsClient } from "@/components/ProductsClient";

export const metadata: Metadata = {
  title: "Products & DIY Supplies",
  description:
    "Catalog of cute resin charms, bulk charm packs, pastel metal lobster clasps, DIY beads, and custom name keychains from Bylianiesa.",
};

export default function ProductsPage() {
  return <ProductsClient />;
}
