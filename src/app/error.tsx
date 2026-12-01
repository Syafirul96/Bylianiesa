"use client";

import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";

export default function GlobalRouteError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { lang } = useLanguage();

  return (
    <section
      role="alert"
      className="mx-auto max-w-[720px] px-4 py-24 text-center sm:px-6"
    >
      <p className="text-[12px] font-semibold text-launch-orange">
        {lang === "ms" ? "Ralat Sementara" : "Temporary Error"}
      </p>
      <h1 className="type-section-heading mt-3 text-ink">
        {lang === "ms"
          ? "Halaman ini menghadapi gangguan sementara."
          : "This page ran into a temporary issue."}
      </h1>
      <p className="type-body mx-auto mt-4 max-w-[48ch] text-slate">
        {lang === "ms"
          ? "Anda boleh cuba muat semula halaman ini atau kembali ke katalog produk Bylianiesa untuk meneruskan pembelian."
          : "Try reloading this page, or return to the Bylianiesa product catalog to continue shopping."}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-6 py-2.5 text-[15px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
        >
          {lang === "ms" ? "Cuba lagi" : "Try again"}
        </button>
        <Link
          href="/products"
          className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel px-6 py-2.5 text-[15px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
        >
          {lang === "ms" ? "Lihat Katalog" : "Browse Catalog"}
        </Link>
      </div>
    </section>
  );
}
