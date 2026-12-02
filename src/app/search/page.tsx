import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchPageClient } from "@/components/SearchPageClient";
import { getCatalogCategories } from "@/lib/categoryStorage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Carian Produk",
  description:
    "Cari charm, keychain, dan alat DIY Bylianiesa mengikut nama, kategori, atau SKU.",
  alternates: {
    canonical: "/search",
  },
  robots: {
    index: false,
    follow: true,
  },
};

export default async function SearchPage() {
  const categories = await getCatalogCategories({ includeInactive: false });
  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-busy="true"
          className="mx-auto max-w-[1160px] px-4 py-12 sm:px-6 lg:px-8"
        >
          <div className="h-12 w-full max-w-md rounded-full bg-studio-mist animate-pulse" />
        </div>
      }
    >
      <SearchPageClient categories={categories} />
    </Suspense>
  );
}
