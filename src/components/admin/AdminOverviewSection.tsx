"use client";

import Link from "next/link";
import type { Locale, ProductCategory } from "@/data/products";
import type { CmsContent, CmsStorageStatus } from "@/lib/cmsTypes";
import { ADMIN_LABELS, adminText, type AdminSectionId } from "./adminLabels";

export function AdminOverviewSection({
  draft,
  storage,
  lang,
  onNavigate,
}: {
  draft: CmsContent;
  storage: CmsStorageStatus;
  lang: Locale;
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
    ? new Date(storage.updatedAt).toLocaleString(
        lang === "ms" ? "ms-MY" : "en-MY",
        { dateStyle: "medium", timeStyle: "short" }
      )
    : lang === "ms"
      ? "Menggunakan data asal kod sumber"
      : "Using default source data";

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-6">
          <p className="text-[12px] font-semibold text-launch-orange">
            {lang === "ms" ? "Katalog Produk" : "Product Catalog"}
          </p>
          <p className="mt-2 text-[32px] font-semibold leading-none tracking-[-0.02em] text-ink tabular-nums">
            {draft.products.length}
          </p>
          <p className="mt-2 text-[13px] text-slate">
            {featuredProduct
              ? `${lang === "ms" ? "Pilihan utama:" : "Featured:"} ${featuredProduct.name[lang]}`
              : lang === "ms"
                ? "Tiada produk pilihan ditetapkan"
                : "No featured product selected"}
          </p>
          <button
            type="button"
            onClick={() => onNavigate("products")}
            className="mt-4 inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 hover:underline"
          >
            {lang === "ms" ? "Urus produk" : "Manage products"}
          </button>
        </div>

        <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-6">
          <p className="text-[12px] font-semibold text-launch-orange">
            {lang === "ms" ? "Saluran QR Pembayaran" : "Payment QR Channels"}
          </p>
          <p className="mt-2 text-[32px] font-semibold leading-none tracking-[-0.02em] text-ink tabular-nums">
            {activeQrCount} / {draft.paymentQrSlots.length}
          </p>
          <p className="mt-2 text-[13px] text-slate">
            {draft.paymentQrSlots
              .map(
                (slot) =>
                  `${slot.name[lang]}: ${slot.qrImage ? (lang === "ms" ? "Aktif" : "Active") : lang === "ms" ? "WhatsApp sahaja" : "WhatsApp fallback"}`
              )
              .join(" · ")}
          </p>
          <button
            type="button"
            onClick={() => onNavigate("payment")}
            className="mt-4 inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 hover:underline"
          >
            {lang === "ms" ? "Urus pembayaran QR" : "Manage payment QR"}
          </button>
        </div>

        <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-6">
          <p className="text-[12px] font-semibold text-launch-orange">
            {lang === "ms" ? "Status Simpanan" : "Storage Status"}
          </p>
          <p className="mt-2 text-[17px] font-semibold text-ink">
            {adminText(ADMIN_LABELS.storageLabel[storage.backend], lang)}
          </p>
          <p className="mt-2 text-[13px] text-slate">{formattedUpdatedAt}</p>
          <button
            type="button"
            onClick={() => onNavigate("backup")}
            className="mt-4 inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 hover:underline"
          >
            {lang === "ms" ? "Sandaran & eksport JSON" : "Backup & export JSON"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-6 lg:col-span-7">
          <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-ink">
            {lang === "ms"
              ? "Pecahan Kategori Produk"
              : "Product Category Breakdown"}
          </h2>
          <dl className="mt-4 divide-y divide-hairline-silver">
            {(Object.keys(categoryBreakdown) as ProductCategory[]).map((cat) => (
              <div
                key={cat}
                className="flex items-center justify-between py-3 text-[14px]"
              >
                <dt className="text-ink">
                  {draft.siteCopy.productsPage.categories[cat][lang]}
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
            {lang === "ms" ? "Pratonton Halaman Awam" : "Live Storefront Routes"}
          </h2>
          <p className="mt-1.5 text-[14px] text-slate">
            {lang === "ms"
              ? "Buka halaman awam dalam tab baharu selepas menyimpan perubahan."
              : "Open public routes in a new tab after saving changes."}
          </p>
          <ul className="mt-4 space-y-1">
            {[
              { href: "/", label: draft.siteCopy.nav.home[lang] },
              { href: "/products", label: draft.siteCopy.nav.products[lang] },
              { href: "/payment", label: draft.siteCopy.nav.payment[lang] },
              { href: "/contact", label: draft.siteCopy.nav.contact[lang] },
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
