import type { Metadata } from "next";
import { PaymentClient } from "@/components/PaymentClient";
import { resolveEnabledBayarcashChannels } from "@/lib/bayarcashChannelsServer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Secure Bayarcash Payment",
  description:
    "Official Bylianiesa online payment channels powered by Bayarcash: FPX Personal Banking, DuitNow Online Banking / Wallets, and DuitNow QR.",
  alternates: {
    canonical: "/payment",
  },
};

export default async function PaymentPage() {
  const bayarcashStatus = await resolveEnabledBayarcashChannels();
  return <PaymentClient initialBayarcash={bayarcashStatus} />;
}
