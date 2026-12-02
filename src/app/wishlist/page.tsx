import type { Metadata } from "next";
import { WishlistClient } from "@/components/WishlistClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Wishlist",
  description: "Bylianiesa products you saved to review and purchase later.",
  alternates: { canonical: "/wishlist" },
  robots: { index: false, follow: false },
};

export default function WishlistPage() {
  return <WishlistClient />;
}
