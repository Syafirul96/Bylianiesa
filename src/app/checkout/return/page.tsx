import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutReturnClient } from "@/components/CheckoutReturnClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Status Pembayaran Pesanan",
  description: "Semak pengesahan transaksi Bayarcash bagi pesanan Bylianiesa anda.",
  alternates: { canonical: "/checkout/return" },
  robots: {
    index: false,
    follow: false,
  },
};

export default function CheckoutReturnPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[760px] px-4 py-16 text-center text-[15px] text-slate">
          Mengesahkan status pembayaran...
        </div>
      }
    >
      <CheckoutReturnClient />
    </Suspense>
  );
}
