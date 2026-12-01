import type { Metadata } from "next";
import { PromotionsClient } from "@/components/PromotionsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Promosi & Diskaun",
  description:
    "Senarai produk Bylianiesa dengan harga promosi dan potongan harga MYR aktif semasa.",
  alternates: {
    canonical: "/promotions",
  },
};

export default function PromotionsPage() {
  return <PromotionsClient />;
}
