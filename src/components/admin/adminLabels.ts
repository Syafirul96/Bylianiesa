import type { Locale } from "@/data/products";

export type AdminSectionId =
  | "overview"
  | "landing"
  | "products"
  | "payment"
  | "contact"
  | "backup";

export const ADMIN_LABELS = {
  brandTitle: {
    ms: "Panel Admin",
    en: "Admin Panel",
  },
  skipToContent: {
    ms: "Langkau ke ruang kerja admin",
    en: "Skip to admin workspace",
  },
  viewStorefront: {
    ms: "Lihat Laman",
    en: "View Site",
  },
  logout: {
    ms: "Log Keluar",
    en: "Sign Out",
  },
  saveChanges: {
    ms: "Simpan Perubahan",
    en: "Save Changes",
  },
  saving: {
    ms: "Menyimpan...",
    en: "Saving...",
  },
  discardChanges: {
    ms: "Batal Draf",
    en: "Discard Draft",
  },
  unsavedBadge: {
    ms: "Perubahan belum disimpan",
    en: "Unsaved changes",
  },
  savedBadge: {
    ms: "Semua perubahan disimpan",
    en: "All changes saved",
  },
  navGroups: {
    storefront: {
      ms: "Pengurusan Kandungan",
      en: "Content Management",
    },
    system: {
      ms: "Sistem & Sandaran",
      en: "System & Backup",
    },
  },
  sections: {
    overview: {
      label: { ms: "Ringkasan", en: "Overview" },
      description: {
        ms: "Status semasa laman web, inventori produk, dan pautan pantas.",
        en: "Current storefront status, product inventory, and quick links.",
      },
    },
    landing: {
      label: { ms: "Halaman Utama & SEO", en: "Home & SEO" },
      description: {
        ms: "Sunting Hero, Sorotan TikTok Live, Cerita Studio, Tab Bahan, Pautan Global, dan SEO.",
        en: "Edit Hero, TikTok Live Highlights, Studio Story, Material Tabs, Global Links, and SEO.",
      },
    },
    products: {
      label: { ms: "Produk & Galeri", en: "Products & Gallery" },
      description: {
        ms: "Tambah, sunting, susun semula, atau padam produk dalam katalog TikTok Live.",
        en: "Add, edit, reorder, or remove products in the TikTok Live catalog.",
      },
    },
    payment: {
      label: { ms: "Pembayaran QR", en: "Payment & QR" },
      description: {
        ms: "Urus kod QR Maybank & Touch 'n Go eWallet, nombor akaun, dan panduan resit.",
        en: "Manage Maybank & Touch 'n Go eWallet QR codes, account details, and receipt copy.",
      },
    },
    contact: {
      label: { ms: "Hubungi & Saluran", en: "Contact & Channels" },
      description: {
        ms: "Sunting kad saluran TikTok Live, WhatsApp, postage, dan label borang pertanyaan.",
        en: "Edit TikTok Live, WhatsApp, postage cards, and inquiry form labels.",
      },
    },
    backup: {
      label: { ms: "Sandaran & Pulih", en: "Backup & Reset" },
      description: {
        ms: "Eksport atau import konfigurasi JSON dan pulihkan kandungan asal.",
        en: "Export or import JSON configuration and restore source defaults.",
      },
    },
  },
  login: {
    kicker: { ms: "Akses Pentadbir", en: "Administrator Access" },
    heading: {
      ms: "Log masuk ke Panel Admin Bylianiesa.",
      en: "Sign in to Bylianiesa Admin Panel.",
    },
    subtitle: {
      ms: "Urus produk, gambar QR pembayaran, pautan TikTok Live, dan teks dwibahasa tanpa menyentuh kod sumber.",
      en: "Manage products, payment QR images, TikTok Live links, and bilingual storefront copy without editing code.",
    },
    notConfiguredTitle: {
      ms: "Konfigurasi persekitaran admin diperlukan",
      en: "Admin environment configuration required",
    },
    notConfiguredBody: {
      ms: "Tetapkan pemboleh ubah persekitaran ADMIN_PASSWORD (atau ADMIN_PASSWORD_HASH) dan ADMIN_SESSION_SECRET dalam .env.local atau Tetapan Vercel sebelum log masuk.",
      en: "Set ADMIN_PASSWORD (or ADMIN_PASSWORD_HASH) and ADMIN_SESSION_SECRET in .env.local or Vercel Environment Variables before signing in.",
    },
    usernameLabel: { ms: "Nama pengguna", en: "Username" },
    passwordLabel: { ms: "Kata laluan", en: "Password" },
    showPassword: { ms: "Tunjuk", en: "Show" },
    hidePassword: { ms: "Sembunyi", en: "Hide" },
    submitIdle: { ms: "Log Masuk", en: "Sign In" },
    submitBusy: { ms: "Mengesahkan...", en: "Signing in..." },
    backToSite: { ms: "Kembali ke laman utama", en: "Back to storefront" },
  },
  storageLabel: {
    kv: {
      ms: "KV / Upstash Redis (Awan)",
      en: "KV / Upstash Redis (Cloud)",
    },
    "local-file": {
      ms: "Fail JSON Tempatan (data/cms-content.json)",
      en: "Local JSON File (data/cms-content.json)",
    },
    "read-only": {
      ms: "Sistem Fail Read-Only (Guna KV atau Eksport JSON)",
      en: "Read-Only Filesystem (Use KV or Export JSON)",
    },
  },
} as const;

export function adminText<T extends { ms: string; en: string }>(
  item: T,
  lang: Locale
): string {
  return item[lang];
}
