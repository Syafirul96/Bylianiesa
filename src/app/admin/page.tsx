import type { Metadata } from "next";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";
import { AdminLoginClient } from "@/components/admin/AdminLoginClient";
import { getAdminSession } from "@/lib/adminAuth";
import { resolveEnabledBayarcashChannels } from "@/lib/bayarcashChannelsServer";
import { getCatalogCategories } from "@/lib/categoryStorage";
import { getCmsContent, getStorageStatus } from "@/lib/cmsStorage";
import { getShippingConfig } from "@/lib/shippingStorage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Panel",
  description: "Content management workspace for the Bylianiesa storefront.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminPage() {
  const session = await getAdminSession();

  if (!session.authenticated || !session.username) {
    return <AdminLoginClient configured={session.configured} />;
  }

  const [content, storage, shipping, categories, bayarcash] = await Promise.all([
    getCmsContent({ preferPrimary: true }),
    getStorageStatus(),
    getShippingConfig({ preferPrimary: true }),
    getCatalogCategories({ includeInactive: true, preferPrimary: true }),
    resolveEnabledBayarcashChannels(),
  ]);

  return (
    <AdminDashboardClient
      username={session.username}
      initialContent={content}
      initialStorage={storage}
      initialShipping={shipping}
      initialCategories={categories}
      initialBayarcash={bayarcash}
    />
  );
}
