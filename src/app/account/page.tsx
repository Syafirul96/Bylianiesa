import type { Metadata } from "next";
import { AccountClient } from "@/components/AccountClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Customer Account",
  description:
    "Manage your profile, Malaysia shipping address book, Bayarcash order history, and Bylianiesa wishlist.",
  alternates: { canonical: "/account" },
  robots: { index: false, follow: false },
};

export default function AccountPage() {
  return <AccountClient />;
}
