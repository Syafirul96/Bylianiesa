"use client";

import Link from "next/link";
import type { ProductCategory } from "@/data/products";
import type { CmsContent, CmsStorageStatus } from "@/lib/cmsTypes";
import { ADMIN_LABELS, type AdminSectionId } from "./adminLabels";

export function AdminOverviewSection({
  draft,
  storage,
  onNavigate,
}: {
  draft: CmsContent;
  storage: CmsStorageStatus;
  onNavigate: (section: AdminSectionId) => void;
}) {
  const activeQrCount = draft.paymentQrSlots.filter((s) => Boolean(s.qrImage)).length;
  const featuredProduct = draft.products.find((p) => p.featured);
  const categoryBreakdown: Record<ProductCategory, number> = {
    charms: 0,
    keychain: 0,
    "diy-hardware": 0,
    custom: 0,
  };
  for (const product of draft.products) {
    categoryBreakdown[product.category] += 1;
  }

  const formattedUpdatedAt = storage.updatedAt
    ? new Date(storage.updatedAt).toLocaleString("ms-MY", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Menggunakan data asal kod sumber";

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-6">
          <p className="text-[12px] font-semibold text-launch-orange">
            Katalog Produk
          </p>
          <p className="mt-2 text-[32px] font-semibold leading-none tracking-[-0.02em] text-ink tabular-nums">
            {draft.products.length}
          </p>
          <p className="mt-2 text-[13px] text-slate">
            {featuredProduct
              ? `Pilihan utama: ${featuredProduct.name.ms}`
              : "Tiada produk pilihan ditetapkan"}
          </p>
          <button
            type="button"
            onClick={() => onNavigate("products")}
            className="mt-4 inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 hover:underline"
          >
            Urus produk
          </button>
        </div>

        <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-6">
          <p className="text-[12px] font-semibold text-launch-orange">
            Saluran QR Pembayaran
          </p>
          <p className="mt-2 text-[32px] font-semibold leading-none tracking-[-0.02em] text-ink tabular-nums">
            {activeQrCount} / {draft.paymentQrSlots.length}
          </p>
          <p className="mt-2 text-[13px] text-slate">
            {draft.paymentQrSlots
              .map(
                (slot) =>
                  `${slot.name.ms}: ${slot.qrImage ? "Aktif" : "WhatsApp sahaja"}`
              )
              .join(" · ")}
          </p>
          <button
            type="button"
            onClick={() => onNavigate("payment")}
            className="mt-4 inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 hover:underline"
          >
            Urus pembayaran QR
          </button>
        </div>

        <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-6">
          <p className="text-[12px] font-semibold text-launch-orange">
            Status Simpanan
          </p>
          <p className="mt-2 text-[17px] font-semibold text-ink">
            {ADMIN_LABELS.storageLabel[storage.backend]}
          </p>
          <p
            className={`mt-2 text-[13px] ${
              storage.connectionError ? "font-medium text-launch-orange" : "text-slate"
            }`}
          >
            {storage.connectionError ?? formattedUpdatedAt}
          </p>
          <button
            type="button"
            onClick={() => onNavigate("backup")}
            className="mt-4 inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 hover:underline"
          >
            Sandaran &amp; eksport JSON
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-6 lg:col-span-7">
          <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-ink">
            Pecahan Kategori Produk
          </h2>
          <dl className="mt-4 divide-y divide-hairline-silver">
            {(Object.keys(categoryBreakdown) as ProductCategory[]).map((cat) => (
              <div
                key={cat}
                className="flex items-center justify-between py-3 text-[14px]"
              >
                <dt className="text-ink">
                  {draft.siteCopy.productsPage.categories[cat].ms}
                </dt>
                <dd className="font-semibold text-ink tabular-nums">
                  {categoryBreakdown[cat]}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-6 lg:col-span-5">
          <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-ink">
            Pratonton Halaman Awam
          </h2>
          <p className="mt-1.5 text-[14px] text-slate">
            Buka halaman awam dalam tab baharu selepas menyimpan perubahan.
          </p>
          <ul className="mt-4 space-y-1">
            {[
              { href: "/", label: draft.siteCopy.nav.home.ms },
              { href: "/products", label: draft.siteCopy.nav.products.ms },
              { href: "/payment", label: draft.siteCopy.nav.payment.ms },
              { href: "/contact", label: draft.siteCopy.nav.contact.ms },
            ].map((route) => (
              <li key={route.href}>
                <Link
                  href={route.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[44px] items-center justify-between rounded-[10px] px-3 text-[14px] font-medium text-apple-blue transition-colors hover:bg-studio-mist"
                >
                  <span>{route.label}</span>
                  <span className="text-[12px] text-slate">{route.href}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
