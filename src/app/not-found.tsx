import type { Metadata } from "next";
import { NotFoundClient } from "@/components/NotFoundClient";

export const metadata: Metadata = {
  title: "404: Halaman Tidak Ditemui",
  description:
    "Halaman tidak ditemui. Teroka katalog produk Bylianiesa atau kembali ke halaman utama.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function NotFound() {
  return <NotFoundClient />;
}
