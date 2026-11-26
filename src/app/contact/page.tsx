import type { Metadata } from "next";
import { ContactClient } from "@/components/ContactClient";

export const metadata: Metadata = {
  title: "Hubungi & Tempah Custom | Contact",
  description:
    "Hubungi Bylianiesa untuk tempahan keychain nama custom, pek borong charms, dan bekalan manik DIY.",
};

export default function ContactPage() {
  return <ContactClient />;
}
