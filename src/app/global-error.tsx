"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="ms">
      <body className="min-h-screen bg-gallery-white text-ink flex items-center justify-center px-6 py-16">
        <main className="w-full max-w-[520px] rounded-[28px] border border-hairline-silver bg-studio-mist p-8 text-center">
          <p className="text-[12px] font-semibold text-launch-orange">
            Bylianiesa
          </p>
          <h1 className="mt-2 text-[28px] font-semibold tracking-[-0.015em] text-ink">
            Ralat sementara berlaku
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-slate">
            Halaman ini tidak dapat dimuatkan buat sementara waktu. Sila muat semula untuk mencuba lagi.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-6 py-2.5 text-[14px] font-medium text-gallery-white hover:bg-apple-blue transition-colors"
            >
              Cuba Lagi
            </button>
            <a
              href="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-hairline-silver bg-gallery-white px-6 py-2.5 text-[14px] font-medium text-ink hover:bg-paper-frost transition-colors"
            >
              Kembali ke Laman Utama
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
