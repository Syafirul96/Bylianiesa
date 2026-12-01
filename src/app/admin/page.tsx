import type { Metadata } from "next";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";
import { AdminLoginClient } from "@/components/admin/AdminLoginClient";
import { getAdminSession } from "@/lib/adminAuth";
import { roleHasPermission } from "@/lib/adminRbac";
import { resolveEnabledBayarcashChannels } from "@/lib/bayarcashChannelsServer";
import { getCatalogCategories } from "@/lib/categoryStorage";
import { getCmsContent, getStorageStatus } from "@/lib/cmsStorage";
import { getAdminAnalyticsOverview, type AdminAnalyticsOverview } from "@/lib/orderStorage";
import { getShippingConfig } from "@/lib/shippingStorage";
import { buildDefaultUnconfiguredShipping } from "@/lib/shippingEngine";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Panel",
  description: "Ecommerce administration workspace for Bylianiesa.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminPage() {
  const session = await getAdminSession();

  if (!session.authenticated || !session.username || !session.role) {
    return <AdminLoginClient configured={session.configured} />;
  }

  const canReadAnalytics = roleHasPermission(session.role, "analytics:read");
  const canWriteOrders = roleHasPermission(session.role, "orders:write");
  const canWriteShipping = roleHasPermission(session.role, "shipping:write");
  const canReadPayment = roleHasPermission(session.role, "payment_settings:read");

  const [content, storage, shipping, categories, bayarcash, rawAnalytics] =
    await Promise.all([
      getCmsContent({ preferPrimary: true }),
      getStorageStatus(),
      canWriteShipping
        ? getShippingConfig({ preferPrimary: true })
        : Promise.resolve(buildDefaultUnconfiguredShipping()),
      getCatalogCategories({ includeInactive: true, preferPrimary: true }),
      canReadPayment ? resolveEnabledBayarcashChannels() : Promise.resolve(undefined),
      canReadAnalytics
        ? getAdminAnalyticsOverview({ range: "30d" })
        : Promise.resolve(undefined as AdminAnalyticsOverview | undefined),
    ]);

  const analytics: AdminAnalyticsOverview | undefined =
    rawAnalytics && !canWriteOrders
      ? {
          ...rawAnalytics,
          recentOrders: rawAnalytics.recentOrders.map((order) => ({
            ...order,
            customerPhone:
              order.customerPhone.length > 4
                ? `${"*".repeat(Math.max(0, order.customerPhone.length - 4))}${order.customerPhone.slice(-4)}`
                : "****",
            shippingAddressLine1: "[Restricted]",
            shippingAddressLine2: "",
          })),
        }
      : rawAnalytics;

  return (
    <AdminDashboardClient
      username={session.username}
      role={session.role}
      initialContent={content}
      initialStorage={storage}
      initialShipping={shipping}
      initialCategories={categories}
      initialBayarcash={bayarcash}
      initialAnalytics={analytics}
    />
  );
}
