import type { Metadata } from "next";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";
import { AdminLoginClient } from "@/components/admin/AdminLoginClient";
import { getAdminSession } from "@/lib/adminAuth";
import { getCmsContent, getStorageStatus } from "@/lib/cmsStorage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Panel Admin",
  description: "Panel pengurusan kandungan laman web Bylianiesa.",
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

  const [content, storage] = await Promise.all([
    getCmsContent(),
    getStorageStatus(),
  ]);

  return (
    <AdminDashboardClient
      username={session.username}
      initialContent={content}
      initialStorage={storage}
    />
  );
}
