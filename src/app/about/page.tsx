import type { Metadata } from "next";
import { AboutClient } from "@/components/AboutClient";

export const metadata: Metadata = {
  title: "About Bylianiesa",
  description:
    "Learn about Bylianiesa craft studio in Malaysia: bulk resin charms, DIY craft supplies, and custom keychains through our official online store.",
  alternates: {
    canonical: "/about",
  },
};

export default function AboutPage() {
  return <AboutClient />;
}
