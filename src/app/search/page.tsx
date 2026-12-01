import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchPageClient } from "@/components/SearchPageClient";
import { getCatalogCategories } from "@/lib/categoryStorage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Carian Produk",
  description:
    "Cari charm, keychain, alat DIY, dan produk tempahan custom Bylianiesa mengikut nama, kategori, atau SKU.",
  alternates: {
    canonical: "/search",
  },
};

export default async function SearchPage() {
  const categories = await getCatalogCategories({ includeInactive: false });
  return (
    <Suspense fallback={null}>
      <SearchPageClient categories={categories} />
    </Suspense>
  );
}
