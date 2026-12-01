import type { Metadata } from "next";
import { PolicyDocumentClient } from "@/components/PolicyDocumentClient";

export const metadata: Metadata = {
  title: "Polisi Privasi",
  description:
    "Draf Polisi Privasi Bylianiesa mengenai pengumpulan maklumat pesanan, akaun pelanggan, dan transaksi pembayaran Bayarcash.",
  alternates: {
    canonical: "/privacy-policy",
  },
};

export default function PrivacyPolicyPage() {
  return (
    <PolicyDocumentClient
      kickerMs="Privasi & Data"
      kickerEn="Privacy Policy"
      titleMs="Polisi Privasi Bylianiesa"
      titleEn="Bylianiesa Privacy Policy"
      introMs="Ringkasan bagaimana maklumat pelanggan dikendalikan untuk pemprosesan pesanan, penghantaran Malaysia, dan akaun pelanggan."
      introEn="How customer details are handled for order processing, Malaysian delivery, and optional customer accounts."
      sections={[
        {
          headingMs: "1. Maklumat yang Dikumpul",
          headingEn: "1. Information Collected",
          bodyMs: [
            "Apabila anda membuat pesanan atau mendaftar akaun, kami menyimpan maklumat yang anda serahkan seperti nama penuh, alamat emel, nombor telefon, dan alamat penghantaran Malaysia di dalam pangkalan data Neon PostgreSQL bagi tujuan penyediaan dan penghantaran pesanan.",
            "Kata laluan akaun disimpan menggunakan fungsi cincangan kriptografi (scrypt) dengan garam rawak dan tidak disimpan dalam bentuk teks biasa.",
          ],
          bodyEn: [
            "When you place an order or register an account, we store the contact and Malaysian shipping details you provide in Neon PostgreSQL strictly to fulfill and track your order.",
            "Account passwords are stored using salted scrypt cryptographic hashes and are never kept in plaintext.",
          ],
        },
        {
          headingMs: "2. Pemprosesan Pembayaran Bayarcash",
          headingEn: "2. Bayarcash Payment Processing",
          bodyMs: [
            "Maklumat perbankan atau dompet digital anda diproses secara terus di halaman rasmi gerbang pembayaran Bayarcash. Laman web Bylianiesa hanya menyimpan nombor rujukan transaksi, saluran bayaran, jumlah MYR, dan status pengesahan transaksi.",
          ],
          bodyEn: [
            "Banking and e-wallet credentials are entered directly on Bayarcash's hosted gateway. Bylianiesa only records transaction references, channel identifiers, MYR totals, and server-verified settlement status.",
          ],
        },
        {
          headingMs: "3. Kuki & Simpanan Pelayar",
          headingEn: "3. Cookies & Browser Storage",
          bodyMs: [
            "Kami menggunakan kuki sesi HttpOnly untuk akaun pelanggan dan pentadbir, serta localStorage pelayar untuk mengekalkan pilihan bahasa, troli beli-belah, dan senarai hajat anda.",
          ],
          bodyEn: [
            "We use HttpOnly session cookies for signed-in accounts and browser localStorage to retain your language preference, shopping bag identifiers, and wishlist.",
          ],
        },
      ]}
    />
  );
}
