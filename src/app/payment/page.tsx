import type { Metadata } from "next";
import { PaymentClient } from "@/components/PaymentClient";

export const metadata: Metadata = {
  title: "Pembayaran Deposit, Pay Tepi & Barang Live",
  description:
    "Saluran QR Maybank dan Touch 'n Go eWallet Bylianiesa khusus untuk pembayaran deposit, pay tepi, dan barang yang dibeli dalam TikTok Live. Bukan untuk pembelian baharu di laman web.",
};

export default function PaymentPage() {
  return <PaymentClient />;
}
