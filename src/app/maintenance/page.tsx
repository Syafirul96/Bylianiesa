import type { Metadata } from "next";
import Link from "next/link";
import { getCmsContent } from "@/lib/cmsStorage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Penyelenggaraan Berjadual",
  description: "Laman web Bylianiesa sedang menjalani penyelenggaraan sementara.",
  alternates: { canonical: "/maintenance" },
  robots: { index: false, follow: false },
};

export default async function MaintenancePage() {
  const cms = await getCmsContent();
  return (
    <div className="min-h-screen bg-gallery-white">
      <section className="mx-auto flex min-h-screen max-w-[680px] flex-col items-center justify-center px-4 py-16 text-center sm:px-6 lg:px-8">
        <img
          src="/images/brand/bylianiesa-mark.svg"
          alt="Bylianiesa"
          width={56}
          height={40}
          className="mb-5 block"
        />
        <p className="text-[12px] font-semibold text-launch-orange">
          Penyelenggaraan Berjadual · Scheduled Maintenance
        </p>
        <h1 className="type-section-heading mt-2 text-ink">
          Bylianiesa akan kembali sebentar lagi.
        </h1>
        <p className="type-body mt-4 text-slate">
          Kami sedang mengemas kini stok dan sistem kedai untuk pengalaman yang lebih baik. Sementara itu, anda masih boleh menghubungi studio melalui WhatsApp.
        </p>
        <p className="mt-2 text-[14px] leading-relaxed text-slate">
          We are updating our catalog and store services. You can still reach Bylianiesa Studio directly on WhatsApp in the meantime.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <a
            href={cms.links.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-ink px-6 text-[14px] font-medium text-gallery-white hover:bg-ink/85"
          >
            WhatsApp Bylianiesa
          </a>
          <Link
            href="/"
            className="inline-flex min-h-[46px] items-center justify-center rounded-full border border-hairline-silver bg-studio-mist px-5 text-[14px] font-medium text-ink hover:bg-control-gray"
          >
            Cuba Semula / Refresh
          </Link>
        </div>
      </section>
    </div>
  );
}
