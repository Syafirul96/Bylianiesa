"use client";

import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";

const FAQ_ITEMS = [
  {
    qMs: "Apakah perbezaan antara produk Beli Terus di Laman Web dan TikTok Live Sahaja?",
    qEn: "What is the difference between Website Direct Buy and TikTok Live Only items?",
    aMs: "Produk Beli Terus mempunyai harga MYR dan stok semasa yang boleh terus dimasukkan ke dalam troli dan dibayar melalui Bayarcash. Produk TikTok Live Sahaja pula dipamerkan sebagai katalog rujukan dan dipilih secara langsung di depan kamera semasa sesi TikTok Live Bylianiesa.",
    aEn: "Website Direct Buy items have fixed MYR prices and live stock that you can add to your bag and check out via Bayarcash. TikTok Live Only items are catalog references chosen live on camera during Bylianiesa TikTok Live sessions.",
  },
  {
    qMs: "Apakah kaedah pembayaran dalam talian yang disokong di laman web?",
    qEn: "Which online payment methods are supported on the website?",
    aMs: "Semua pembayaran checkout laman web diproses melalui gerbang rasmi Bayarcash. Saluran yang dipaparkan pada halaman checkout (seperti FPX Perbankan Peribadi, DuitNow Online Banking / E-Dompet, atau DuitNow QR) bergantung kepada saluran yang diaktifkan pada akaun peniaga Bayarcash.",
    aEn: "All website checkout payments are processed through Bayarcash. The channels shown at checkout (such as FPX Personal Banking, DuitNow Online Banking / Wallets, or DuitNow QR) reflect only the channels actively enabled on Bylianiesa's merchant account.",
  },
  {
    qMs: "Bagaimanakah kadar penghantaran Malaysia dikira?",
    qEn: "How are Malaysian shipping fees calculated?",
    aMs: "Kadar penghantaran dikira secara automatik berdasarkan negeri dan poskod 5 digit anda (Semenanjung Malaysia serta Sabah & Sarawak) di dalam troli dan halaman checkout mengikut tetapan kadar pos semasa.",
    aEn: "Shipping rates are calculated automatically from your Malaysian state and 5-digit postcode (Peninsular Malaysia and Sabah & Sarawak) in your bag and at checkout using the store's active shipping rules.",
  },
  {
    qMs: "Bagaimana saya boleh menjejak pesanan selepas membuat pembayaran?",
    qEn: "How do I track my order after completing payment?",
    aMs: "Gunakan halaman Jejak Pesanan (/track-order) dengan memasukkan Nombor Pesanan bersama alamat emel atau nombor telefon yang digunakan semasa checkout. Jika anda mendaftar akaun pelanggan, semua sejarah pesanan juga tersedia di halaman Akaun.",
    aEn: "Visit the Track Order page (/track-order) and enter your Order Number together with the email or phone number used at checkout. If you create a customer account, your complete order history is also available under My Account.",
  },
  {
    qMs: "Adakah saya wajib mendaftar akaun untuk membuat pembelian?",
    qEn: "Do I need to create an account to place an order?",
    aMs: "Tidak wajib. Anda boleh menggunakan pembelian tetamu (guest checkout) pada bila-bila masa. Akaun pelanggan adalah pilihan untuk menyimpan buku alamat dan melihat sejarah pesanan dengan lebih pantas.",
    aEn: "No. Guest checkout is always available. Creating a customer account is optional and helps you save Malaysian shipping addresses and view order history in one place.",
  },
  {
    qMs: "Bagaimanakah cara membuat pertanyaan borong charm atau tempahan custom pukal?",
    qEn: "How can I inquire about bulk charm packs or custom group orders?",
    aMs: "Anda boleh menghantar butiran tema, anggaran kuantiti, dan tarikh diperlukan melalui halaman Hubungi Kami (/contact) atau terus melalui pautan WhatsApp rasmi Bylianiesa.",
    aEn: "Send your theme, estimated quantity, and preferred timeline via the Contact page (/contact) or directly through Bylianiesa's official WhatsApp channel.",
  },
];

export function FaqClient() {
  const { lang } = useLanguage();

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[920px] px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:px-8">
        <p className="type-kicker text-ink">FAQ</p>
        <h1 className="type-section-heading mt-2 text-ink">
          {lang === "ms" ? "Soalan Lazim Bylianiesa" : "Frequently Asked Questions"}
        </h1>
        <p className="type-body mt-3 max-w-[58ch] text-slate">
          {lang === "ms"
            ? "Jawapan praktikal mengenai katalog, pembayaran Bayarcash, penghantaran Malaysia, dan penjejakan pesanan."
            : "Practical answers about our catalog, Bayarcash checkout, Malaysian shipping, and order tracking."}
        </p>

        <div className="mt-8 space-y-3">
          {FAQ_ITEMS.map((item, idx) => (
            <details
              key={idx}
              className="group rounded-[20px] border border-hairline-silver bg-studio-mist p-5 open:bg-gallery-white"
            >
              <summary className="flex min-h-[44px] list-none items-center justify-between gap-4 text-[16px] font-semibold text-ink">
                <span>{lang === "ms" ? item.qMs : item.qEn}</span>
                <span
                  aria-hidden="true"
                  className="shrink-0 text-[18px] text-slate transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="mt-3 border-t border-hairline-silver pt-3 text-[14px] leading-relaxed text-slate">
                {lang === "ms" ? item.aMs : item.aEn}
              </p>
            </details>
          ))}
        </div>

        <div className="mt-10 rounded-[24px] border border-hairline-silver bg-studio-mist p-6">
          <h2 className="text-[18px] font-semibold text-ink">
            {lang === "ms" ? "Masih perlukan bantuan?" : "Still have a question?"}
          </h2>
          <p className="mt-1.5 text-[14px] text-slate">
            {lang === "ms"
              ? "Pasukan studio Bylianiesa sedia membantu untuk pertanyaan produk, tempahan custom, atau status pesanan."
              : "Reach out to the Bylianiesa studio for product questions, custom order requests, or order support."}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/contact"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-5 text-[14px] font-medium text-gallery-white hover:bg-apple-blue"
            >
              {lang === "ms" ? "Hubungi Kami" : "Contact Us"}
            </Link>
            <Link
              href="/track-order"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel bg-gallery-white px-5 text-[14px] font-medium text-ink hover:bg-paper-frost"
            >
              {lang === "ms" ? "Jejak Pesanan" : "Track Order"}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
