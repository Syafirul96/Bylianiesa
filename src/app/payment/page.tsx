import type { Metadata } from "next";
import { PaymentClient } from "@/components/PaymentClient";
import { resolveEnabledBayarcashChannels } from "@/lib/bayarcashChannelsServer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pembayaran Selamat Bayarcash",
  description:
    "Saluran pembayaran dalam talian Bylianiesa melalui Bayarcash: FPX Perbankan Peribadi, DuitNow Online Banking / E-Dompet, dan DuitNow QR.",
  alternates: {
    canonical: "/payment",
  },
};

export default async function PaymentPage() {
  const bayarcashStatus = await resolveEnabledBayarcashChannels();
  return <PaymentClient initialBayarcash={bayarcashStatus} />;
}
