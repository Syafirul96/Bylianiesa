import type { Metadata } from "next";
import { PolicyDocumentClient } from "@/components/PolicyDocumentClient";

export const metadata: Metadata = {
  title: "Polisi Penghantaran",
  description:
    "Panduan penghantaran Malaysia (Semenanjung serta Sabah & Sarawak), kadar pos, dan penjejakan kurier Bylianiesa.",
  alternates: {
    canonical: "/shipping-policy",
  },
};

export default function ShippingPolicyPage() {
  return (
    <PolicyDocumentClient
      kickerMs="Polisi Penghantaran"
      kickerEn="Shipping & Delivery Policy"
      titleMs="Penghantaran Seluruh Malaysia"
      titleEn="Malaysia Shipping & Delivery"
      introMs="Maklumat mengenai zon penghantaran, pengiraan kadar pos, dan penjejakan bungkusan bagi pesanan Bylianiesa."
      introEn="How shipping zones, postcode rate calculation, and courier tracking work for Bylianiesa orders."
      sections={[
        {
          headingMs: "1. Kawasan & Zon Penghantaran",
          headingEn: "1. Delivery Zones",
          bodyMs: [
            "Bylianiesa menyokong penghantaran ke seluruh Malaysia termasuk Semenanjung Malaysia, Sabah, Sarawak, dan Wilayah Persekutuan Labuan tertakluk kepada zon yang diaktifkan dalam sistem kedai.",
            "Kadar penghantaran sebenar dikira secara automatik berdasarkan poskod 5 digit dan negeri semasa semakan troli dan checkout.",
          ],
          bodyEn: [
            "Bylianiesa delivers across Malaysia covering Peninsular Malaysia, Sabah, Sarawak, and Labuan according to the active shipping zones configured in our store.",
            "Exact shipping fees are calculated automatically from your 5-digit postcode and state in the bag and at checkout.",
          ],
        },
        {
          headingMs: "2. Pengesahan Bayaran & Penyediaan Pesanan",
          headingEn: "2. Payment Verification & Processing",
          bodyMs: [
            "Pesanan laman web hanya diproses untuk pembungkusan selepas transaksi Bayarcash disahkan berjaya (PAID) oleh pelayan.",
            "Tempoh pemprosesan bagi pesanan tempahan custom (seperti nama atau susunan warna khas) bergantung kepada pengesahan pemilik kedai.",
          ],
          bodyEn: [
            "Website orders are queued for packing only after Bayarcash settlement is verified server-side as PAID.",
            "Processing timelines for personalized custom orders are subject to studio confirmation by the store owner.",
          ],
        },
        {
          headingMs: "3. Nombor Tracking & Kurier",
          headingEn: "3. Tracking Number & Courier",
          bodyMs: [
            "Setelah bungkusan diserahkan kepada kurier, nama kurier dan nombor tracking akan dikemas kini oleh pentadbir dan boleh disemak di halaman Jejak Pesanan (/track-order) atau dalam Akaun Pelanggan anda.",
          ],
          bodyEn: [
            "Once handed over to the courier, your courier name and tracking number are recorded on the order and can be viewed on the Track Order page (/track-order) or inside My Account.",
          ],
        },
      ]}
    />
  );
}
