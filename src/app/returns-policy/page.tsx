import type { Metadata } from "next";
import { PolicyDocumentClient } from "@/components/PolicyDocumentClient";

export const metadata: Metadata = {
  title: "Polisi Pemulangan & Bayaran Balik",
  description:
    "Panduan pemulangan barang rosak, kesilapan pesanan, dan permintaan bayaran balik Bylianiesa.",
  alternates: {
    canonical: "/returns-policy",
  },
};

export default function ReturnsPolicyPage() {
  return (
    <PolicyDocumentClient
      kickerMs="Polisi Pemulangan"
      kickerEn="Returns & Refund Policy"
      titleMs="Pemulangan & Bayaran Balik"
      titleEn="Returns & Refunds"
      introMs="Panduan untuk melaporkan item rosak, item tidak lengkap, atau pertanyaan bayaran balik pesanan Bylianiesa."
      introEn="Guide for reporting damaged items, order discrepancies, or refund inquiries for Bylianiesa orders."
      sections={[
        {
          headingMs: "1. Laporan Item Rosak atau Tidak Tepat",
          headingEn: "1. Damaged or Incorrect Items",
          bodyMs: [
            "Jika anda menerima bungkusan yang rosak atau item yang berbeza daripada pesanan yang disahkan, sila hubungi Bylianiesa melalui halaman Hubungi Kami atau WhatsApp dengan menyertakan Nombor Pesanan dan gambar bukti bungkusan.",
          ],
          bodyEn: [
            "If you receive a damaged item or an item that differs from your verified order, contact Bylianiesa via our Contact page or WhatsApp with your Order Number and clear photos of the parcel.",
          ],
        },
        {
          headingMs: "2. Pesanan Tempahan Custom",
          headingEn: "2. Custom & Personalized Orders",
          bodyMs: [
            "Produk yang dibuat khusus mengikut nama, huruf, atau pilihan khas pelanggan lazimnya tidak layak untuk pemulangan atas sebab pertukaran fikiran, kecuali terdapat kecacatan pembuatan atau kesilapan pihak kedai (tertakluk pengesahan akhir pemilik kedai).",
          ],
          bodyEn: [
            "Personalized items crafted to a customer's custom name or specifications are generally not eligible for change-of-mind returns unless there is a production defect or fulfillment error (subject to store owner confirmation).",
          ],
        },
        {
          headingMs: "3. Semakan Pembatalan & Bayaran Balik",
          headingEn: "3. Cancellations & Refunds",
          bodyMs: [
            "Sebarang kelulusan bayaran balik akan disemak berdasarkan rekod transaksi Bayarcash yang disahkan dan status penghantaran semasa.",
          ],
          bodyEn: [
            "Approved refunds are reviewed against verified Bayarcash transaction records and current shipment status.",
          ],
        },
      ]}
    />
  );
}
