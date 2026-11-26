"use client";

import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";

export default function NotFound() {
  const { lang } = useLanguage();

  return (
    <section className="mx-auto max-w-[720px] px-4 py-24 text-center sm:px-6">
      <p className="text-[12px] font-semibold text-launch-orange">404</p>
      <h1 className="type-section-heading mt-3 text-ink">
        {lang === "ms"
          ? "Halaman ini tidak ditemui."
          : "This page could not be found."}
      </h1>
      <p className="type-body mx-auto mt-4 max-w-[46ch] text-slate">
        {lang === "ms"
          ? "Pautan mungkin sudah berubah. Kembali ke halaman utama atau semak katalog produk Bylianiesa."
          : "The link may have moved. Return to the home page or browse the Bylianiesa product catalog."}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-6 py-2.5 text-[15px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
        >
          {lang === "ms" ? "Kembali ke Utama" : "Back to Home"}
        </Link>
        <Link
          href="/products"
          className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel px-6 py-2.5 text-[15px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
        >
          {lang === "ms" ? "Lihat Produk" : "Browse Products"}
        </Link>
      </div>
    </section>
  );
}
