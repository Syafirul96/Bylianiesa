import type { Metadata } from "next";
import { PolicyDocumentClient } from "@/components/PolicyDocumentClient";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description:
    "Terms and conditions governing website usage, MYR pricing, stock availability, discount codes, and Bayarcash orders on Bylianiesa.",
  alternates: {
    canonical: "/terms",
  },
};

export default function TermsPage() {
  return (
    <PolicyDocumentClient
      kickerMs="Terma Penggunaan"
      kickerEn="Terms & Conditions"
      titleMs="Terma & Syarat"
      titleEn="Terms & Conditions"
      introMs="Terma asas bagi pembelian dalam talian, penggunaan kod promosi, dan pesanan katalog Bylianiesa."
      introEn="Terms governing online purchases, promotional codes, and catalog orders on Bylianiesa."
      sections={[
        {
          headingMs: "1. Harga, Mata Wang & Ketersediaan Stok",
          headingEn: "1. Pricing, Currency & Stock Availability",
          bodyMs: [
            "Semua harga pembelian terus di laman web dipaparkan dalam Ringgit Malaysia (MYR). Harga produk, diskaun kupon, stok semasa, dan kadar penghantaran disahkan semula oleh pelayan sebelum pautan pembayaran Bayarcash dijana.",
          ],
          bodyEn: [
            "All direct-buy website prices are listed in Malaysian Ringgit (MYR). Product prices, coupon discounts, available stock, and shipping fees are re-validated server-side before creating a Bayarcash payment session.",
          ],
        },
        {
          headingMs: "2. Pengesahan Pesanan & Tempoh Sah Bayaran",
          headingEn: "2. Order Confirmation & Payment Expiry",
          bodyMs: [
            "Pesanan hanya dianggap dibayar dan disahkan selepas callback rasmi atau semakan API pelayan Bayarcash mengesahkan transaksi berjaya. Pautan pembayaran yang tidak diselesaikan dalam tempoh 30 minit akan tamat tempoh secara automatik.",
          ],
          bodyEn: [
            "An order is confirmed PAID only after signed Bayarcash callbacks or server-to-server API verification confirms settlement. Unpaid checkout sessions expire automatically after 30 minutes.",
          ],
        },
        {
          headingMs: "3. Kod Diskaun & Promosi",
          headingEn: "3. Discount Codes & Promotions",
          bodyMs: [
            "Kod kupon tertakluk kepada tempoh sah, nilai pesanan minimum, dan had penggunaan yang ditetapkan dalam sistem. Bylianiesa berhak membatalkan pesanan yang menyalahgunakan kod promosi atau mempunyai ralat teknikal yang jelas.",
          ],
          bodyEn: [
            "Coupon codes are subject to validity windows, minimum spend requirements, and usage caps enforced by the server. Bylianiesa reserves the right to cancel orders involving coupon abuse or manifest pricing errors.",
          ],
        },
      ]}
    />
  );
}
