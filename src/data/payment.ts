import type { BilingualText } from "./products";

export type PaymentChannelId = "maybank" | "tng";
export type PaymentPurposeId = "deposit" | "pay-tepi" | "live";

export interface PaymentQrSlot {
  id: PaymentChannelId;
  slotTag: BilingualText;
  name: BilingualText;
  methodNote: BilingualText;
  // Set to a file under public/images/payment/ once the official QR image is supplied.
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
      ms: "DuitNow QR melalui MAE atau Maybank2u",
      en: "DuitNow QR via MAE or Maybank2u",
    },
    qrImage: "/images/payment/maybank-qr.jpg",
    downloadFilename: "bylianiesa-maybank-qr.jpg",
    qrWidth: 926,
    qrHeight: 1080,
    qrAlt: {
      ms: "Kod QR rasmi Maybank atas nama Nur Al'ya Anisa untuk deposit, pay tepi, dan bayaran barang TikTok Live Bylianiesa",
      en: "Official Maybank QR code for Nur Al'ya Anisa for Bylianiesa deposits, direct off-live payments, and TikTok Live items",
    },
    accountHolder: "Nur Al'ya Anisa",
    accountNumber: "162553125376",
    channelDetail: null,
    unavailableTitle: {
      ms: "QR Maybank",
      en: "Maybank QR",
    },
    unavailableBody: {
      ms: "Kod QR rasmi Maybank belum dipaparkan di halaman ini. Minta kod QR terus daripada admin melalui WhatsApp sebelum membuat pindahan.",
      en: "The official Maybank QR code is not displayed on this page yet. Request the QR code directly from our admin on WhatsApp before transferring.",
    },
    requestQrLabel: {
      ms: "Minta QR Maybank di WhatsApp",
      en: "Request Maybank QR on WhatsApp",
    },
    requestQrMessage: {
      ms: "Salam Bylianiesa, saya ingin minta kod QR Maybank untuk membuat bayaran (deposit / pay tepi / barang Live).",
      en: "Hi Bylianiesa, I would like to request the Maybank QR code to make a payment (deposit / pay tepi / Live item).",
    },
  },
  {
    id: "tng",
    slotTag: { ms: "eWallet", en: "eWallet" },
    name: { ms: "Touch 'n Go eWallet QR", en: "Touch 'n Go eWallet QR" },
    methodNote: {
      ms: "DuitNow QR melalui aplikasi Touch 'n Go eWallet",
      en: "DuitNow QR via the Touch 'n Go eWallet app",
    },
    qrImage: "/images/payment/tng-qr.jpg",
    downloadFilename: "bylianiesa-tng-qr.jpg",
    qrWidth: 904,
    qrHeight: 1280,
    qrAlt: {
      ms: "Kod QR rasmi Touch 'n Go eWallet atas nama SYAFIRUL AZWAN BIN HAIRUL untuk deposit, pay tepi, dan bayaran barang TikTok Live Bylianiesa",
      en: "Official Touch 'n Go eWallet QR code for SYAFIRUL AZWAN BIN HAIRUL for Bylianiesa deposits, direct off-live payments, and TikTok Live items",
    },
    accountHolder: "SYAFIRUL AZWAN BIN HAIRUL",
    accountNumber: null,
    channelDetail: {
      ms: "DuitNow QR (eWallet)",
      en: "DuitNow QR (eWallet)",
    },
    unavailableTitle: {
      ms: "QR Touch 'n Go eWallet",
      en: "Touch 'n Go eWallet QR",
    },
    unavailableBody: {
      ms: "Kod QR rasmi Touch 'n Go eWallet belum dipaparkan di halaman ini. Minta kod QR terus daripada admin melalui WhatsApp sebelum membuat bayaran.",
      en: "The official Touch 'n Go eWallet QR code is not displayed on this page yet. Request the QR code directly from our admin on WhatsApp before paying.",
    },
    requestQrLabel: {
      ms: "Minta QR TnG di WhatsApp",
      en: "Request TnG QR on WhatsApp",
    },
    requestQrMessage: {
      ms: "Salam Bylianiesa, saya ingin minta kod QR Touch 'n Go eWallet untuk membuat bayaran (deposit / pay tepi / barang Live).",
      en: "Hi Bylianiesa, I would like to request the Touch 'n Go eWallet QR code to make a payment (deposit / pay tepi / Live item).",
    },
  },
];

export const PAYMENT_COPY = {
  kicker: { ms: "Pembayaran Pelanggan", en: "Customer Payment" },
  heading: {
    ms: "Bayaran deposit, pay tepi, dan barang TikTok Live.",
    en: "Pay deposits, direct orders, and TikTok Live items.",
  },
  scopeNoticeTitle: {
    ms: "Bukan untuk pembelian baharu di laman web",
    en: "Not for placing new orders on this website",
  },
  scopeNoticeBody: {
    ms: "Menu pembayaran ini hanya untuk pelanggan yang sudah mengesahkan deposit, bayaran tepi (pay tepi), atau penyelesaian bayaran barang yang dibeli dalam sesi TikTok Live Bylianiesa.",
    en: "This payment page is strictly for customers paying a confirmed deposit, direct off-live payment (pay tepi), or items already purchased during a Bylianiesa TikTok Live session.",
  },
  shopInsteadCta: {
    ms: "Belum membeli? Masuk TikTok Live",
    en: "Looking to buy? Join TikTok Live",
  },
  purposes: [
    {
      id: "deposit" as PaymentPurposeId,
      title: { ms: "Deposit", en: "Deposit" },
      description: {
        ms: "Bayaran pendahuluan bagi tempahan custom atau slot pesanan yang sudah dipersetujui bersama admin.",
        en: "Upfront deposit for a custom order or reserved slot already agreed with our admin.",
      },
    },
    {
      id: "pay-tepi" as PaymentPurposeId,
      title: { ms: "Pay Tepi", en: "Pay Tepi (Direct)" },
      description: {
        ms: "Bayaran terus di luar platform selepas stok, corak, dan jumlah akhir disahkan bersama admin.",
        en: "Direct off-platform payment after stock, design picks, and the final total are confirmed with our admin.",
      },
    },
    {
      id: "live" as PaymentPurposeId,
      title: { ms: "Bayaran Barang Live", en: "TikTok Live Items" },
      description: {
        ms: "Penyelesaian bayaran untuk charm, keychain, manik, atau pek borong yang sudah dibeli dalam TikTok Live.",
        en: "Payment settlement for charms, keychains, beads, or bulk packs already purchased during TikTok Live.",
      },
    },
  ],
  slotsHeading: {
    ms: "Pilih saluran QR pembayaran.",
    en: "Choose a payment QR channel.",
  },
  slotsIntro: {
    ms: "Dua saluran QR disediakan iaitu Maybank dan Touch 'n Go eWallet. Pastikan jumlah dan nama penerima disemak sebelum membuat pindahan.",
    en: "Two QR channels are provided: Maybank and Touch 'n Go eWallet. Verify the amount and recipient name before completing any transfer.",
  },
  mobileScanTip: {
    ms: "Guna telefon? Tekan Muat Turun QR, buka MAE atau Touch 'n Go eWallet, kemudian pilih Scan dan muat naik daripada Galeri.",
    en: "On a phone? Tap Download QR, open MAE or Touch 'n Go eWallet, then choose Scan and pick the image from your Gallery.",
  },
  accountHolderLabel: { ms: "Nama penerima", en: "Recipient name" },
  accountNumberLabel: { ms: "No. akaun", en: "Account number" },
  channelDetailLabel: { ms: "Saluran", en: "Channel" },
  copyAccountButton: { ms: "Salin", en: "Copy" },
  copiedAccountButton: { ms: "Disalin", en: "Copied" },
  accountCopiedAnnouncement: {
    ms: "Nombor akaun disalin",
    en: "Account number copied",
  },
  accountCopyFailed: {
    ms: "Gagal menyalin nombor akaun. Sila salin secara manual:",
    en: "Could not copy account number. Please copy manually:",
  },
  zoomQrButton: { ms: "Besarkan QR", en: "Enlarge QR" },
  downloadQrButton: { ms: "Muat Turun QR", en: "Download QR" },
  closeModal: { ms: "Tutup pratonton QR", en: "Close QR preview" },
  sendReceiptShort: { ms: "Hantar Resit ke WhatsApp", en: "Send Receipt on WhatsApp" },
  receiptSection: {
    kicker: { ms: "Pengesahan Resit", en: "Receipt Confirmation" },
    heading: {
      ms: "Hantar resit bayaran ke WhatsApp untuk pengesahan.",
      en: "Send your payment receipt on WhatsApp for confirmation.",
    },
    intro: {
      ms: "Setiap bayaran deposit, pay tepi, atau barang Live perlu disertakan resit supaya admin dapat memadankan pesanan anda dengan tepat.",
      en: "Every deposit, direct payment, or Live item payment needs a receipt so our admin can match it accurately to your order.",
    },
    checklist: {
      ms: [
        "Sertakan tangkapan skrin resit transaksi yang jelas (tarikh, masa, dan jumlah).",
        "Nyatakan nama penuh atau username TikTok anda.",
        "Pilih jenis bayaran (deposit, pay tepi, atau barang Live) sebelum menghantar.",
      ],
      en: [
        "Attach a clear transaction receipt screenshot showing date, time, and amount.",
        "Include your full name or TikTok username.",
        "Select the payment purpose (deposit, pay tepi, or Live item) before sending.",
      ],
    },
    contactCrossLink: {
      ms: "Ada soalan sebelum membayar? Hubungi kami",
      en: "Questions before paying? Contact us",
    },
    helperHeading: {
      ms: "Sediakan nota resit WhatsApp",
      en: "Prepare WhatsApp receipt note",
    },
    purposeLabel: { ms: "Jenis bayaran", en: "Payment purpose" },
    channelLabel: { ms: "Saluran QR digunakan", en: "QR channel used" },
    nameLabel: {
      ms: "Nama atau username TikTok (pilihan)",
      en: "Name or TikTok username (optional)",
    },
    namePlaceholder: {
      ms: "Nama anda atau @username TikTok",
      en: "Your name or TikTok @username",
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
      ms: "Hantar Resit ke WhatsApp",
      en: "Send Receipt on WhatsApp",
    },
    copyNoteCta: { ms: "Salin nota pengesahan", en: "Copy confirmation note" },
    copiedNoteCta: { ms: "Nota disalin", en: "Note copied" },
    copyFailed: {
      ms: "Gagal menyalin secara automatik. Sila pilih dan salin teks pratonton di bawah.",
      en: "Could not copy automatically. Please select and copy the preview text below.",
    },
  },
} as const;
