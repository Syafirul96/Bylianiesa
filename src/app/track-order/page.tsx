import type { Metadata } from "next";
import { Suspense } from "react";
import { TrackOrderClient } from "@/components/TrackOrderClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Jejak Pesanan",
  description:
    "Semak status pembayaran Bayarcash, peringkat penyediaan, dan nombor tracking kurier bagi pesanan Bylianiesa anda.",
  alternates: {
    canonical: "/track-order",
  },
};

export default function TrackOrderPage() {
  return (
    <Suspense fallback={null}>
      <TrackOrderClient />
    </Suspense>
  );
}
