import type { Metadata } from "next";
import { AccountClient } from "@/components/AccountClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Akaun Pelanggan",
  description:
    "Urus profil, buku alamat penghantaran Malaysia, sejarah pesanan Bayarcash, dan senarai hajat Bylianiesa anda.",
  alternates: { canonical: "/account" },
  robots: { index: false, follow: false },
};

export default function AccountPage() {
  return <AccountClient />;
}
