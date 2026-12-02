import type { Metadata } from "next";
import { PromotionsClient } from "@/components/PromotionsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Promotions & Discounts",
  description:
    "Shop active Bylianiesa promotional pricing and current MYR product discounts.",
  alternates: {
    canonical: "/promotions",
  },
};

export default function PromotionsPage() {
  return <PromotionsClient />;
}
