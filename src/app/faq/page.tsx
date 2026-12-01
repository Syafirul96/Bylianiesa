import type { Metadata } from "next";
import { FaqClient } from "@/components/FaqClient";

export const metadata: Metadata = {
  title: "Soalan Lazim (FAQ)",
  description:
    "Jawapan bagi soalan lazim mengenai pembelian laman web, pembayaran Bayarcash, penghantaran Malaysia, penjejakan pesanan, dan tempahan custom Bylianiesa.",
  alternates: {
    canonical: "/faq",
  },
};

export default function FaqPage() {
  return <FaqClient />;
}
