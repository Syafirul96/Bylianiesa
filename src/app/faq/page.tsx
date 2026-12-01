import type { Metadata } from "next";
import { FaqClient } from "@/components/FaqClient";

export const metadata: Metadata = {
  title: "Soalan Lazim (FAQ)",
  description:
    "Jawapan bagi soalan lazim mengenai pembelian laman web, TikTok Live, pembayaran Bayarcash, penghantaran Malaysia, dan tempahan custom Bylianiesa.",
  alternates: {
    canonical: "/faq",
  },
};

export default function FaqPage() {
  return <FaqClient />;
}
