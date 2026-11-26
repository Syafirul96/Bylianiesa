import type { Metadata } from "next";
import { ContactClient } from "@/components/ContactClient";

export const metadata: Metadata = {
  title: "Contact & Custom Orders",
  description:
    "Contact Bylianiesa for custom name keychains, bulk resin charm packs, and DIY beading supplies.",
};

export default function ContactPage() {
  return <ContactClient />;
}
