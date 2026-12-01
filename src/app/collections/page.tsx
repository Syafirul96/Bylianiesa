import type { Metadata } from "next";
import { CollectionsClient } from "@/components/CollectionsClient";
import { getCatalogCategories } from "@/lib/categoryStorage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Koleksi",
  description:
    "Teroka koleksi charm borong, keychain, alat DIY, dan tempahan custom Bylianiesa mengikut kategori.",
  alternates: {
    canonical: "/collections",
  },
};

export default async function CollectionsPage() {
  const categories = await getCatalogCategories({ includeInactive: false });
  return <CollectionsClient categories={categories} />;
}
