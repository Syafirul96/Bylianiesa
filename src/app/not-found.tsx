import type { Metadata } from "next";
import { NotFoundClient } from "@/components/NotFoundClient";

export const metadata: Metadata = {
  title: "404: Halaman Tidak Ditemui",
  description:
    "Halaman tidak ditemui. Terus masuk ke TikTok Live Bylianiesa atau kembali ke halaman utama.",
};

export default function NotFound() {
  return <NotFoundClient />;
}
