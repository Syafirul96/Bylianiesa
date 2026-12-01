import type { BilingualText } from "./products";

export type PaymentChannelId = "maybank" | "tng";
export type PaymentPurposeId = "deposit" | "pay-tepi" | "live";

export interface PaymentQrSlot {
  id: PaymentChannelId;
  slotTag: BilingualText;
  name: BilingualText;
  methodNote: BilingualText;
  // Retained strictly for legacy CMS document schema backwards compatibility.
  // Active storefront checkout uses Bayarcash API v3 exclusively.
  qrImage: string | null;
  downloadFilename: string;
  qrWidth: number;
  qrHeight: number;
  qrAlt: BilingualText;
  accountHolder: string | null;
  accountNumber: string | null;
  channelDetail: BilingualText | null;
  unavailableTitle: BilingualText;
  unavailableBody: BilingualText;
  requestQrLabel: BilingualText;
  requestQrMessage: BilingualText;
}

export const PAYMENT_QR_SLOTS: PaymentQrSlot[] = [
  {
    id: "maybank",
    slotTag: { ms: "Maybank", en: "Maybank" },
    name: { ms: "Maybank QR", en: "Maybank QR" },
    methodNote: {
      ms: "Saluran arkib rujukan studio sahaja",
      en: "Archived studio reference channel only",
    },
    qrImage: "/images/payment/maybank-qr.jpg",
    downloadFilename: "bylianiesa-maybank-qr.jpg",
    qrWidth: 926,
    qrHeight: 1080,
    qrAlt: {
      ms: "Kod QR rujukan Maybank Bylianiesa",
      en: "Bylianiesa Maybank reference QR code",
    },
    accountHolder: "Nur Al'ya Anisa",
    accountNumber: "162553125376",
    channelDetail: null,
    unavailableTitle: {
      ms: "Pembayaran Melalui Bayarcash",
      en: "Pay via Bayarcash",
    },
    unavailableBody: {
      ms: "Semua pesanan laman web diproses melalui gerbang rasmi Bayarcash di halaman checkout.",
      en: "All website orders are processed through the official Bayarcash gateway at checkout.",
    },
    requestQrLabel: {
      ms: "Hubungi Studio di WhatsApp",
      en: "Contact Studio on WhatsApp",
    },
    requestQrMessage: {
      ms: "Salam Bylianiesa, saya ingin bertanya mengenai pembayaran pesanan saya.",
      en: "Hi Bylianiesa, I have a question regarding payment for my order.",
    },
  },
  {
    id: "tng",
    slotTag: { ms: "eWallet", en: "eWallet" },
    name: { ms: "Touch 'n Go eWallet QR", en: "Touch 'n Go eWallet QR" },
    methodNote: {
      ms: "Saluran arkib rujukan studio sahaja",
      en: "Archived studio reference channel only",
    },
    qrImage: "/images/payment/tng-qr.jpg",
    downloadFilename: "bylianiesa-tng-qr.jpg",
    qrWidth: 904,
    qrHeight: 1280,
    qrAlt: {
      ms: "Kod QR rujukan Touch 'n Go eWallet Bylianiesa",
      en: "Bylianiesa Touch 'n Go eWallet reference QR code",
    },
    accountHolder: "SYAFIRUL AZWAN BIN HAIRUL",
    accountNumber: null,
    channelDetail: {
      ms: "DuitNow QR (eWallet)",
      en: "DuitNow QR (eWallet)",
    },
    unavailableTitle: {
      ms: "Pembayaran Melalui Bayarcash",
      en: "Pay via Bayarcash",
    },
    unavailableBody: {
      ms: "Semua pesanan laman web diproses melalui gerbang rasmi Bayarcash di halaman checkout.",
      en: "All website orders are processed through the official Bayarcash gateway at checkout.",
    },
    requestQrLabel: {
      ms: "Hubungi Studio di WhatsApp",
      en: "Contact Studio on WhatsApp",
    },
    requestQrMessage: {
      ms: "Salam Bylianiesa, saya ingin bertanya mengenai pembayaran pesanan saya.",
      en: "Hi Bylianiesa, I have a question regarding payment for my order.",
    },
  },
];

export const PAYMENT_COPY = {
  kicker: { ms: "Pembayaran Rasmi Bayarcash", en: "Official Bayarcash Payments" },
  heading: {
    ms: "Pembayaran dalam talian yang pantas dan disahkan.",
    en: "Fast, verified online checkout with Bayarcash.",
  },
  scopeNoticeTitle: {
    ms: "Semua pembelian dalam talian melalui Bayarcash",
    en: "All online purchases settle via Bayarcash",
  },
  scopeNoticeBody: {
    ms: "Pesanan laman web Bylianiesa diproses terus melalui gerbang rasmi Bayarcash dengan pengesahan transaksi automatik.",
    en: "Bylianiesa website orders are processed through the official Bayarcash gateway with automated server verification.",
  },
  shopInsteadCta: {
    ms: "Lihat Katalog Produk",
    en: "Browse Product Catalog",
  },
  purposes: [
    {
      id: "deposit" as PaymentPurposeId,
      title: { ms: "Tempahan Custom", en: "Custom Orders" },
      description: {
        ms: "Pembayaran untuk tempahan keychain nama atau set cenderahati custom.",
        en: "Payment for custom name keychains or personalized event favor sets.",
      },
    },
    {
      id: "pay-tepi" as PaymentPurposeId,
      title: { ms: "Pesanan Katalog", en: "Catalog Orders" },
      description: {
        ms: "Pembayaran terus bagi charm, manik, dan komponen DIY dari katalog laman web.",
        en: "Direct payment for charms, beads, and DIY hardware from our website catalog.",
      },
    },
    {
      id: "live" as PaymentPurposeId,
      title: { ms: "Pesanan Borong", en: "Bulk Orders" },
      description: {
        ms: "Penyelesaian bayaran untuk pek borong charm dan stok kraf studio.",
        en: "Order settlement for bulk charm packs and studio craft stock.",
      },
    },
  ],
  slotsHeading: {
    ms: "Saluran Bayarcash Aktif",
    en: "Enabled Bayarcash Channels",
  },
  slotsIntro: {
    ms: "Hanya saluran yang diaktifkan pada akaun peniaga Bayarcash Bylianiesa dipaparkan semasa checkout.",
    en: "Only channels enabled on Bylianiesa's Bayarcash merchant account are displayed during checkout.",
  },
  mobileScanTip: {
    ms: "Pilih saluran FPX atau DuitNow pilihan anda di halaman checkout untuk pengesahan automatik.",
    en: "Select your preferred FPX or DuitNow channel at checkout for automatic verification.",
  },
  accountHolderLabel: { ms: "Nama penerima", en: "Recipient name" },
  accountNumberLabel: { ms: "No. rujukan", en: "Reference number" },
  channelDetailLabel: { ms: "Saluran", en: "Channel" },
  copyAccountButton: { ms: "Salin", en: "Copy" },
  copiedAccountButton: { ms: "Disalin", en: "Copied" },
  accountCopiedAnnouncement: {
    ms: "Nombor rujukan disalin",
    en: "Reference number copied",
  },
  accountCopyFailed: {
    ms: "Gagal menyalin secara automatik. Sila salin secara manual:",
    en: "Could not copy automatically. Please copy manually:",
  },
  zoomQrButton: { ms: "Besarkan", en: "Enlarge" },
  downloadQrButton: { ms: "Muat Turun", en: "Download" },
  closeModal: { ms: "Tutup pratonton", en: "Close preview" },
  sendReceiptShort: { ms: "Hubungi Studio di WhatsApp", en: "Contact Studio on WhatsApp" },
  receiptSection: {
    kicker: { ms: "Sokongan Pembayaran", en: "Payment Support" },
    heading: {
      ms: "Perlukan bantuan pengesahan transaksi Bayarcash?",
      en: "Need help verifying a Bayarcash transaction?",
    },
    intro: {
      ms: "Status bayaran dikemas kini secara automatik. Jika anda perlukan bantuan lanjut, hubungi studio bersama nombor pesanan anda.",
      en: "Payment status updates automatically. If you need assistance, contact the studio with your order number.",
    },
    checklist: {
      ms: [
        "Sertakan nombor pesanan Bylianiesa anda (contoh: BYL-...).",
        "Sertakan ID transaksi Bayarcash jika tersedia.",
        "Semak status terkini terlebih dahulu di halaman Jejak Pesanan.",
      ],
      en: [
        "Include your Bylianiesa order number (e.g., BYL-...).",
        "Include your Bayarcash transaction ID if available.",
        "Check live status first on the Track Order page.",
      ],
    },
    contactCrossLink: {
      ms: "Ada soalan sebelum membayar? Hubungi kami",
      en: "Questions before paying? Contact us",
    },
    helperHeading: {
      ms: "Sediakan nota sokongan WhatsApp",
      en: "Prepare WhatsApp support note",
    },
    purposeLabel: { ms: "Jenis pesanan", en: "Order type" },
    channelLabel: { ms: "Saluran digunakan", en: "Channel used" },
    nameLabel: {
      ms: "Nama penuh (pilihan)",
      en: "Full name (optional)",
    },
    namePlaceholder: {
      ms: "Nama anda",
      en: "Your name",
    },
    amountLabel: {
      ms: "Jumlah dibayar RM (pilihan)",
      en: "Amount paid in RM (optional)",
    },
    amountPlaceholder: {
      ms: "Contoh: 25.00",
      en: "e.g., 25.00",
    },
    sendWhatsAppCta: {
      ms: "Hantar ke WhatsApp",
      en: "Send on WhatsApp",
    },
    copyNoteCta: { ms: "Salin nota sokongan", en: "Copy support note" },
    copiedNoteCta: { ms: "Nota disalin", en: "Note copied" },
    copyFailed: {
      ms: "Gagal menyalin secara automatik. Sila salin teks pratonton di bawah.",
      en: "Could not copy automatically. Please copy the preview text below.",
    },
  },
} as const;
