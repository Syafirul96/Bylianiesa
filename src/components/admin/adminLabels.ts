export type AdminSectionId =
  | "overview"
  | "landing"
  | "products"
  | "payment"
  | "contact"
  | "backup";

export const ADMIN_LABELS = {
  brandTitle: "Panel Admin",
  skipToContent: "Langkau ke ruang kerja admin",
  singleLangNotice:
    "Panel Admin beroperasi dalam Bahasa Malaysia sahaja. Teks yang diubah akan ditukar ke Bahasa Inggeris secara automatik apabila disimpan untuk pelawat yang memilih Bahasa Inggeris.",
  viewStorefront: "Lihat Laman",
  logout: "Log Keluar",
  saveChanges: "Simpan Perubahan",
  saveShort: "Simpan",
  saving: "Menyimpan...",
  discardChanges: "Batal Draf",
  unsavedBadge: "Perubahan belum disimpan",
  savedBadge: "Semua perubahan disimpan",
  navGroups: {
    storefront: "Pengurusan Kandungan",
    system: "Sistem & Sandaran",
  },
  sections: {
    overview: {
      label: "Ringkasan",
      description: "Status semasa laman web, inventori produk, dan pautan pantas.",
    },
    landing: {
      label: "Halaman Utama & SEO",
      description:
        "Sunting Hero, Sorotan TikTok Live, Cerita Studio, Tab Bahan, Pautan Global, dan SEO.",
    },
    products: {
      label: "Produk & Galeri",
      description:
        "Tambah, sunting, susun semula, atau padam produk dalam katalog TikTok Live.",
    },
    payment: {
      label: "Pembayaran QR",
      description:
        "Urus kod QR Maybank & Touch 'n Go eWallet, nombor akaun, dan panduan resit.",
    },
    contact: {
      label: "Hubungi & Saluran",
      description:
        "Sunting kad saluran TikTok Live, WhatsApp, postage, dan label borang pertanyaan.",
    },
    backup: {
      label: "Sandaran & Pulih",
      description:
        "Eksport atau import konfigurasi JSON dan pulihkan kandungan asal.",
    },
  },
  login: {
    kicker: "Akses Pentadbir",
    heading: "Log masuk ke Panel Admin Bylianiesa.",
    subtitle:
      "Urus produk, gambar QR pembayaran, pautan TikTok Live, dan teks laman web tanpa menyentuh kod sumber.",
    notConfiguredTitle: "Konfigurasi persekitaran admin diperlukan",
    notConfiguredBody:
      "Tetapkan pemboleh ubah persekitaran ADMIN_PASSWORD (atau ADMIN_PASSWORD_HASH) dan ADMIN_SESSION_SECRET dalam .env.local atau Tetapan Vercel sebelum log masuk.",
    usernameLabel: "Nama pengguna",
    passwordLabel: "Kata laluan",
    showPassword: "Tunjuk",
    hidePassword: "Sembunyi",
    submitIdle: "Log Masuk",
    submitBusy: "Mengesahkan...",
    backToSite: "Kembali ke laman utama",
  },
  storageLabel: {
    neon: "Neon PostgreSQL (Awan)",
    kv: "KV / Upstash Redis (Awan)",
    "local-file": "Fail JSON Tempatan (data/cms-content.json)",
    "read-only": "Sistem Fail Read-Only (Guna Neon/KV atau Eksport JSON)",
  },
} as const;
