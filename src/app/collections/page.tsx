import type { Metadata } from "next";
import { CollectionsClient } from "@/components/CollectionsClient";
import { getCatalogCategories } from "@/lib/categoryStorage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Collections",
  description:
    "Browse Bylianiesa bulk charm packs, custom keychains, DIY craft tools, and curated accessories by category.",
  alternates: {
    canonical: "/collections",
  },
};

export default async function CollectionsPage() {
  const categories = await getCatalogCategories({ includeInactive: false });
  return <CollectionsClient categories={categories} />;
}
