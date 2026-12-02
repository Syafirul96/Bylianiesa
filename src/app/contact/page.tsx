import type { Metadata } from "next";
import { ContactClient } from "@/components/ContactClient";

export const metadata: Metadata = {
  title: "Contact & Customer Service",
  description:
    "Reach Bylianiesa customer service via WhatsApp or our enquiry form for product questions, shipping enquiries, and after-sales support.",
  alternates: {
    canonical: "/contact",
  },
};

export default function ContactPage() {
  return <ContactClient />;
}
