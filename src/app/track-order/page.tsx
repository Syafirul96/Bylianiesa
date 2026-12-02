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
  openGraph: {
    title: "Jejak Pesanan | Bylianiesa",
    description:
      "Semak status pembayaran Bayarcash, peringkat penyediaan, dan nombor tracking kurier bagi pesanan Bylianiesa anda.",
    url: "/track-order",
  },
};

export default function TrackOrderPage() {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-busy="true"
          className="mx-auto max-w-[920px] px-4 py-12 sm:px-6 lg:px-8"
        >
          <div className="h-44 rounded-[28px] bg-studio-mist animate-pulse" />
        </div>
      }
    >
      <TrackOrderClient />
    </Suspense>
  );
}
