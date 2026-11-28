import type { Locale, ProductCategory } from "./products";

export const WHATSAPP_URL = "https://wa.me/601154444138";
export const TIKTOK_URL = "https://www.tiktok.com/@ewanano_";

export const SITE_COPY = {
  nav: {
    skipToContent: {
      ms: "Langkau ke kandungan utama",
      en: "Skip to main content",
    },
    home: { ms: "Utama", en: "Home" },
    products: { ms: "Produk", en: "Products" },
    payment: { ms: "Pembayaran", en: "Payment" },
    contact: { ms: "Hubungi", en: "Contact" },
    primaryCta: { ms: "Masuk TikTok Live", en: "Join TikTok Live" },
    menuOpen: { ms: "Menu", en: "Menu" },
    menuClose: { ms: "Tutup", en: "Close" },
  },
  hero: {
    kicker: {
      ms: "Bylianiesa · TikTok Live Studio",
      en: "Bylianiesa · TikTok Live Studio",
    },
    headline: {
      ms: "Pilih charm dan bahan DIY terus di TikTok Live.",
      en: "Shop cute charms and DIY pieces on TikTok Live.",
    },
    subheadline: {
      ms: "Lihat charm resin comel, keychain custom nama, manik pastel, dan perkakasan DIY di depan kamera. Semua pembelian dibuat terus dalam sesi TikTok Live Bylianiesa.",
      en: "Inspect cute resin charms, custom name keychains, pastel beads, and DIY hardware up close on camera. Every purchase happens directly in Bylianiesa TikTok Live.",
    },
    primaryCta: {
      ms: "Masuk TikTok Live",
      en: "Join TikTok Live",
    },
    secondaryCta: {
      ms: "Lihat Galeri Produk",
      en: "Browse Product Gallery",
    },
    scrollHint: {
      ms: "Tatal ke bawah untuk lihat setiap bahagian.",
      en: "Scroll down to inspect each piece.",
    },
    stages: [
      {
        id: "assembled",
        tag: { ms: "01 / Hasil Siap", en: "01 / The Finished Piece" },
        title: {
          ms: "Akrilik jernih, tag nama ukiran, dan cangkuk sepadan.",
          en: "Clear acrylic, engraved tag, and balanced clasp.",
        },
        body: {
          ms: "Watak akrilik jernih digabung dengan tag nama ukiran dan ring logam yang kemas.",
          en: "Clear acrylic character paired with an engraved name plate and balanced metal hardware.",
        },
      },
      {
        id: "disassembly",
        tag: { ms: "02 / Susunan Perkakasan", en: "02 / Hardware Breakdown" },
        title: {
          ms: "Setiap jump ring dan rantai dipadankan dengan teliti.",
          en: "Every jump ring and link matched by hand.",
        },
        body: {
          ms: "Dari jump ring kecil hingga rantai penyambung, setiap perkakasan dipadankan untuk kegunaan harian.",
          en: "From twin jump rings to short link chains, every finding is matched for lasting daily use.",
        },
      },
      {
        id: "knolling",
        tag: { ms: "03 / Pilih dalam TikTok Live", en: "03 / Pick in TikTok Live" },
        title: {
          ms: "Padankan charm, manik huruf, dan cangkuk terus di Live.",
          en: "Match charms, letter beads, and clasps live on camera.",
        },
        body: {
          ms: "Masuk ke sesi TikTok Live Bylianiesa untuk pilih corak sebenar, semak padanan warna, dan buat belian terus.",
          en: "Join Bylianiesa TikTok Live to pick exact designs, check color pairings, and buy directly in the stream.",
        },
      },
    ],
  },
  highlights: {
    heading: {
      ms: "Sorotan barang dalam TikTok Live.",
      en: "Highlights from our TikTok Live.",
    },
    linkLabel: {
      ms: "Masuk TikTok Live",
      en: "Join TikTok Live",
    },
    pauseLabel: {
      ms: "Jeda video dan tukar slaid automatik",
      en: "Pause video and automatic slides",
    },
    playLabel: {
      ms: "Mainkan video dan tukar slaid automatik",
      en: "Play video and automatic slides",
    },
    slideAriaPrefix: { ms: "Pergi ke sorotan", en: "Go to highlight" },
    cards: [
      {
        id: "hl-charms",
        href: "/products?category=charms",
        linkLabel: {
          ms: "Charm Comel",
          en: "Charm Comel",
        },
        title: {
          ms: "Charm resin comel dalam pek runcit dan borong di Live.",
          en: "Cute resin charms in starter and bulk packs on Live.",
        },
        video: "/video/highlight-charms.mp4?v=2",
        poster: "/images/highlights/highlight-charms-poster.jpg?v=2",
        durationMs: 7833,
        mediaAlt: {
          ms: "Video charm resin comel warna pastel termasuk arnab, strawberi, makaron, beruang, dan manik huruf",
          en: "Video showcasing assorted pastel resin charms including bunny, strawberry, macarons, bear, and letter beads",
        },
      },
      {
        id: "hl-clasps",
        href: "/products?category=diy-hardware",
        linkLabel: {
          ms: "Barang DIY",
          en: "Barang DIY",
        },
        title: {
          ms: "Lobster clasp logam dalam palet warna pastel.",
          en: "Metal lobster clasps in color-matched pastels.",
        },
        video: "/video/highlight-clasps.mp4",
        poster: "/images/highlights/highlight-clasps-poster.jpg",
        durationMs: 7833,
        mediaAlt: {
          ms: "Video cangkuk lobster clasp logam pelbagai warna pastel tersusun rapi",
          en: "Video showcasing rows of matte pastel coated metal lobster clasp hooks",
        },
      },
      {
        id: "hl-custom",
        href: TIKTOK_URL,
        linkLabel: {
          ms: "Masuk TikTok Live",
          en: "Join TikTok Live",
        },
        title: {
          ms: "Pilih corak dan beli terus di TikTok Live Bylianiesa.",
          en: "Pick your designs and buy live on Bylianiesa TikTok.",
        },
        video: "/video/highlight-custom.mp4",
        poster: "/images/highlights/highlight-custom-poster.jpg",
        durationMs: 7833,
        mediaAlt: {
          ms: "Video keychain charm beruang resin pastel merah jambu dan biru pada cangkuk perak",
          en: "Video showcasing a pastel pink-and-blue resin bear charm keychain hanging from a silver clasp",
        },
      },
    ],
  },
  story: {
    kicker: { ms: "TikTok Studio & Live", en: "TikTok Studio & Live" },
    heading: {
      ms: "Sertai TikTok Live kami untuk pilih dan beli terus.",
      en: "Join our TikTok Live to pick and buy live.",
    },
    paragraphs: {
      ms: [
        "Semua pembelian charm resin, lobster clasp pastel, manik huruf, keychain, dan barang DIY Bylianiesa dibuat terus melalui sesi TikTok Live kami.",
        "Semasa siaran langsung berlangsung, anda boleh lihat stok baharu secara dekat di depan kamera, pilih corak kegemaran, semak padanan warna, dan beli dengan harga khas Live.",
      ],
      en: [
        "Every purchase of Bylianiesa resin charms, matte pastel lobster clasps, letter beads, keychains, and DIY craft supplies happens directly through our TikTok Live sessions.",
        "When our TikTok Live is on, you can inspect fresh stock up close on camera, pick your exact designs, check color pairings in real time, and buy at Live prices.",
      ],
    },
    imageAlt: {
      ms: "Susunan meja studio kraf Bylianiesa dengan telefon di atas tripod untuk siaran TikTok Live bersama charm resin pastel, lobster clasp, dan manik DIY",
      en: "Minimalist white Bylianiesa craft studio desk set up with a mounted smartphone for TikTok Live beside pastel resin charms, lobster clasps, and DIY beads",
    },
    cta: {
      ms: "Masuk TikTok Live",
      en: "Join TikTok Live",
    },
    secondaryCta: {
      ms: "Lihat galeri produk",
      en: "Browse product gallery",
    },
  },
  materials: {
    heading: {
      ms: "Apa yang anda boleh beli dalam TikTok Live.",
      en: "What you can shop in TikTok Live.",
    },
    subtitle: {
      ms: "Tiga kategori utama yang dibuka semasa sesi Live Bylianiesa, daripada bahan DIY hingga pek borong dan keychain custom.",
      en: "Three main categories featured during Bylianiesa Live sessions, from loose DIY stock to bulk packs and custom keychains.",
    },
    tabs: [
      {
        id: "diy",
        label: { ms: "Stok DIY & Manik", en: "DIY Stock & Beads" },
        headline: {
          ms: "Asas lengkap untuk projek keychain dan gelang.",
          en: "Core findings for keychains and beaded straps.",
        },
        body: {
          ms: "Padankan lobster clasp pastel, manik huruf, manik bunga, jump ring, dan rantai bebola dalam satu sesi TikTok Live tanpa perlu membeli dari kedai berbeza.",
          en: "Pair pastel lobster clasps, alphabet beads, floral spacers, jump rings, and ball chains in one TikTok Live session without ordering from separate shops.",
        },
        points: {
          ms: [
            "Boleh pilih dan campur warna terus di depan kamera Live",
            "Postage from Malaysia untuk semua belian di TikTok Live",
            "Sesuai untuk pemula DIY atau peniaga kraf rumah",
          ],
          en: [
            "Pick and mix colors freely on camera during Live",
            "Postage from Malaysia for all TikTok Live orders",
            "Suited for first-time DIY makers and home craft shops",
          ],
        },
        image: "/images/products/diy-beads-kit.jpg",
        imageAlt: {
          ms: "Bekas manik pastel, manik huruf, dan playar kraf",
          en: "Organizer tray filled with pastel beads, letter beads, and craft pliers",
        },
        cta: { ms: "Beli Bahan DIY di TikTok Live", en: "Shop DIY Supplies on TikTok Live" },
        href: TIKTOK_URL,
        secondaryCta: { ms: "Lihat contoh bahan DIY", en: "Preview DIY supplies" },
        secondaryHref: "/products?category=diy-hardware",
      },
      {
        id: "bulk",
        label: { ms: "Borong Charm", en: "Bulk Charms" },
        headline: {
          ms: "Pek borong untuk stok jualan dan bengkel kraf.",
          en: "Bulk packs for makers and craft workshops.",
        },
        body: {
          ms: "Dapatkan pek borong 50 pcs, 100 pcs, atau 200 pcs serta pek pilihan kartun terus semasa sesi TikTok Live untuk harga Live semasa.",
          en: "Stock up with 50 pcs, 100 pcs, or 200 pcs bulk charm packs and curated cartoon sets directly during TikTok Live for current Live pricing.",
        },
        points: {
          ms: [
            "Pilihan pek borong 50 pcs, 100 pcs, dan 200 pcs campuran rawak",
            "Pek kecil resin reben dan beruang turut tersedia (min. 10 pcs)",
            "Harga borong dan tawaran semasa dikongsi terus dalam TikTok Live",
          ],
          en: [
            "Assorted random mixes in 50 pcs, 100 pcs, and 200 pcs packs",
            "Mini bow and bear resin packs also available (min. 10 pcs)",
            "Current bulk prices and live offers shared directly in TikTok Live",
          ],
        },
        image: "/images/products/charms-pack.jpg",
        imageAlt: {
          ms: "Susunan pek borong charm resin comel warna pastel",
          en: "Assorted pastel resin charms prepared for bulk orders",
        },
        cta: { ms: "Beli Pek Borong di TikTok Live", en: "Shop Bulk Packs on TikTok Live" },
        href: TIKTOK_URL,
        secondaryCta: { ms: "Lihat contoh charm", en: "Preview charms" },
        secondaryHref: "/products?category=charms",
      },
      {
        id: "custom",
        label: { ms: "Keychain Custom", en: "Custom Keychains" },
        headline: {
          ms: "Keychain nama dan hadiah dipasang mengikut pilihan anda.",
          en: "Name keychains and small gifts assembled to your pick.",
        },
        body: {
          ms: "Nyatakan ejaan nama, warna tema, dan jenis tag (manik, tag kulit, atau akrilik) terus semasa sesi TikTok Live supaya padanan bahan dapat dilihat sebelum pemasangan dibuat.",
          en: "Choose the name spelling, color palette, and tag style (beaded, leather, or acrylic) during TikTok Live so you can see the pairing on camera before final assembly.",
        },
        points: {
          ms: [
            "Sesuai untuk 1 unit hadiah peribadi atau set cenderahati majlis",
            "Padanan charm dan cangkuk disahkan terus di depan kamera Live",
            "Boleh juga dipadankan dengan memo pad atau sticker sheet semasa Live",
          ],
          en: [
            "Order a single personal gift or matched event favors",
            "Charm and clasp pairing confirmed on camera during Live",
            "Easy to pair with memo pads or sticker sheets during Live",
          ],
        },
        image: "/images/products/custom-keychain.jpg",
        imageAlt: {
          ms: "Contoh keychain nama buatan tangan dengan manik dan tag kulit",
          en: "Handmade custom name beaded wristlet and blush leather tag",
        },
        cta: { ms: "Pilih Custom di TikTok Live", en: "Shop Custom on TikTok Live" },
        href: TIKTOK_URL,
        secondaryCta: { ms: "Lihat contoh custom", en: "Preview custom pieces" },
        secondaryHref: "/products?category=custom",
      },
    ],
  },
  closing: {
    kicker: { ms: "Beli Terus di TikTok Live", en: "Shop Directly on TikTok Live" },
    heading: {
      ms: "Sedia memilih charm dan bahan DIY kegemaran anda?",
      en: "Ready to pick your favorite charms and DIY supplies?",
    },
    body: {
      ms: "Masuk ke halaman TikTok Bylianiesa untuk sertai sesi Live kami, lihat harga Live terkini, dan buat belian terus. Jika anda ada pertanyaan sebelum masuk Live, anda boleh rujuk halaman hubungi.",
      en: "Head to Bylianiesa on TikTok to join our Live sessions, see current Live prices, and buy directly. If you have questions before joining, visit our contact page.",
    },
    primaryCta: { ms: "Masuk TikTok Live", en: "Join TikTok Live" },
    secondaryCta: { ms: "Lihat Galeri Produk", en: "Browse Product Gallery" },
  },
  productsPage: {
    kicker: { ms: "Galeri Koleksi TikTok Live", en: "TikTok Live Collection" },
    heading: {
      ms: "Charm, keychain, manik, dan bahan DIY.",
      en: "Charms, keychains, beads, and DIY supplies.",
    },
    intro: {
      ms: "Halaman ini memaparkan contoh koleksi yang kami bawa masuk ke sesi TikTok Live. Harga terkini, pilihan corak, dan pembelian dibuat terus di dalam TikTok Live Bylianiesa.",
      en: "This gallery showcases the items featured in our TikTok Live sessions. Current prices, design picks, and purchases all happen directly inside Bylianiesa TikTok Live.",
    },
    postageNote: {
      ms: "Postage from Malaysia · Pembelian di TikTok Live",
      en: "Postage from Malaysia · Shop via TikTok Live",
    },
    searchLabel: { ms: "Cari produk atau bahan", en: "Search products or supplies" },
    searchPlaceholder: {
      ms: "Cari charm, lobster clasp, manik, custom...",
      en: "Search charms, lobster clasp, beads, custom...",
    },
    clearSearch: { ms: "Kosongkan carian", en: "Clear search" },
    categories: {
      all: { ms: "Semua", en: "All" },
      charms: { ms: "Charm & Borong", en: "Charms & Bulk" },
      keychain: { ms: "Keychain", en: "Keychains" },
      "diy-hardware": { ms: "Manik & DIY", en: "Beads & DIY" },
      custom: { ms: "Custom Nama", en: "Custom Name" },
    } as Record<"all" | ProductCategory, { ms: string; en: string }>,
    resultsCount: {
      ms: "produk dipaparkan",
      en: "products shown",
    },
    inspectButton: { ms: "Lihat butiran", en: "View details" },
    buyLiveButton: { ms: "Beli di TikTok Live", en: "Buy on TikTok Live" },
    closeModal: { ms: "Tutup tetingkap", en: "Close dialog" },
    specsLabels: {
      material: { ms: "Bahan", en: "Material" },
      minimumOrder: { ms: "Pilihan pek", en: "Pack option" },
      suitableFor: { ms: "Sesuai untuk", en: "Best suited for" },
    },
    states: {
      loading: {
        ms: "Menyusun galeri koleksi...",
        en: "Updating collection gallery...",
      },
      emptyTitle: {
        ms: "Tiada produk sepadan dengan carian ini.",
        en: "No products match that filter.",
      },
      emptyBody: {
        ms: "Cuba kata kunci lebih ringkas seperti \"charm\", \"clasp\", atau tetapkan semula penapis kategori.",
        en: "Try a shorter keyword like \"charm\" or \"clasp\", or reset the category filter.",
      },
      emptyReset: {
        ms: "Tetapkan semula penapis",
        en: "Reset filters",
      },
      errorTitle: {
        ms: "Galeri tidak dapat dimuatkan buat masa ini.",
        en: "Could not load the gallery right now.",
      },
      errorBody: {
        ms: "Muat semula senarai atau terus masuk ke TikTok Live Bylianiesa untuk lihat stok terkini.",
        en: "Reload the gallery or head straight to Bylianiesa TikTok Live for current stock.",
      },
      errorRetry: {
        ms: "Cuba lagi",
        en: "Try again",
      },
    },
  },
  contactPage: {
    kicker: { ms: "TikTok Live & Pertanyaan", en: "TikTok Live & Inquiries" },
    heading: {
      ms: "Beli di TikTok Live, atau tanya kami di WhatsApp.",
      en: "Buy on TikTok Live, or message us with questions.",
    },
    intro: {
      ms: "Semua pembelian dibuat terus di dalam TikTok Live Bylianiesa. Jika anda ada pertanyaan mengenai stok, warna bahan, atau maklumat sesi Live, hubungi kami melalui WhatsApp atau borang pertanyaan di bawah.",
      en: "All purchases take place directly inside Bylianiesa TikTok Live. If you have questions about stock, material colors, or Live sessions, reach us on WhatsApp or use the inquiry form below.",
    },
    channelsHeading: { ms: "Saluran Bylianiesa", en: "Bylianiesa Channels" },
    channels: [
      {
        id: "tiktok",
        primary: true,
        label: { ms: "Saluran Pembelian Utama", en: "Primary Shopping Channel" },
        value: { ms: "TikTok Live Bylianiesa", en: "Bylianiesa TikTok Live" },
        note: {
          ms: "Semua pembelian charm, lobster clasp, manik DIY, pek borong, dan keychain dibuat terus semasa sesi TikTok Live.",
          en: "All purchases of charms, lobster clasps, DIY beads, bulk packs, and keychains take place directly in TikTok Live.",
        },
        href: TIKTOK_URL as string | null,
        actionLabel: {
          ms: "Masuk TikTok Live",
          en: "Join TikTok Live",
        } as { ms: string; en: string } | null,
      },
      {
        id: "whatsapp",
        primary: false,
        label: { ms: "Pertanyaan Pelanggan", en: "Customer Inquiries" },
        value: { ms: "WhatsApp", en: "WhatsApp" },
        note: {
          ms: "Untuk pertanyaan pelanggan mengenai stok, warna bahan, atau sesi Live sahaja. Pembelian dibuat terus semasa TikTok Live.",
          en: "For customer questions about stock, material colors, or Live sessions only. Purchases are made inside TikTok Live.",
        },
        href: WHATSAPP_URL as string | null,
        actionLabel: {
          ms: "Tanya di WhatsApp",
          en: "Ask on WhatsApp",
        } as { ms: string; en: string } | null,
      },
      {
        id: "postage",
        primary: false,
        label: { ms: "Postage", en: "Postage" },
        value: {
          ms: "Postage from Malaysia",
          en: "Postage from Malaysia",
        },
        note: {
          ms: "Penghantaran dari Malaysia untuk semua belian melalui TikTok Live Bylianiesa.",
          en: "Shipping from Malaysia for all orders made via Bylianiesa TikTok Live.",
        },
        href: null as string | null,
        actionLabel: null as { ms: string; en: string } | null,
      },
    ],
    form: {
      heading: { ms: "Borang Pertanyaan Pelanggan", en: "Customer Inquiry Form" },
      nameLabel: { ms: "Nama anda", en: "Your name" },
      namePlaceholder: { ms: "Nama anda", en: "Your name" },
      contactLabel: { ms: "WhatsApp atau Emel", en: "WhatsApp or Email" },
      contactPlaceholder: {
        ms: "Nombor WhatsApp atau emel@contoh.my",
        en: "Phone number or email@example.com",
      },
      topicLabel: { ms: "Topik pertanyaan", en: "Inquiry topic" },
      topics: {
        custom: {
          ms: "Pertanyaan keychain custom di TikTok Live",
          en: "Questions about custom keychains in TikTok Live",
        },
        bulk: {
          ms: "Pertanyaan pek borong charm (50 / 100 / 200 pcs)",
          en: "Questions about bulk charm packs (50 / 100 / 200 pcs)",
        },
        diy: {
          ms: "Pertanyaan stok manik & perkakasan DIY",
          en: "Questions about beads & DIY hardware stock",
        },
        other: {
          ms: "Pertanyaan umum & sesi TikTok Live",
          en: "General questions & TikTok Live sessions",
        },
      },
      productLabel: { ms: "Produk ditanya (pilihan)", en: "Item you are asking about (optional)" },
      productPlaceholder: {
        ms: "Contoh: Lobster Clasp Hook, 50 pcs Charm",
        en: "e.g., Lobster Clasp Hook, 50 pcs Charms",
      },
      quantityLabel: { ms: "Anggaran kuantiti (pilihan)", en: "Estimated quantity (optional)" },
      quantityPlaceholder: { ms: "Contoh: 1 unit / 50 pcs", en: "e.g., 1 piece / 50 pcs" },
      messageLabel: { ms: "Soalan anda mengenai stok, warna, atau sesi Live", en: "Your question about stock, colors, or Live sessions" },
      messagePlaceholder: {
        ms: "Tulis soalan anda mengenai warna bahan, stok semasa, atau sesi TikTok Live...",
        en: "Write your question about material colors, current stock, or TikTok Live sessions...",
      },
      submitIdle: { ms: "Sediakan Mesej Pertanyaan", en: "Prepare Inquiry Message" },
      submitBusy: { ms: "Menyediakan mesej...", en: "Preparing message..." },
      sendWhatsApp: { ms: "Hantar Pertanyaan ke WhatsApp", en: "Send Question via WhatsApp" },
      copyBrief: { ms: "Salin mesej pertanyaan", en: "Copy inquiry message" },
      copiedBrief: { ms: "Mesej disalin", en: "Message copied" },
      copyFailed: {
        ms: "Gagal menyalin secara automatik. Sila pilih dan salin teks ringkasan di atas.",
        en: "Could not copy automatically. Please select and copy the summary above.",
      },
      sendAnother: { ms: "Buat pertanyaan baharu", en: "Start another inquiry" },
      successTitle: {
        ms: "Mesej pertanyaan anda sedia.",
        en: "Your inquiry message is ready.",
      },
      successBody: {
        ms: "Hantar pertanyaan ini ke WhatsApp atau salin teks di bawah. Untuk membuat pembelian, sertai terus sesi TikTok Live Bylianiesa.",
        en: "Send this question to WhatsApp or copy the text below. To place a purchase, join Bylianiesa TikTok Live directly.",
      },
      errors: {
        summaryPrefix: {
          ms: "Sila semak medan berikut sebelum menghantar:",
          en: "Please review the following fields before submitting:",
        },
        nameRequired: {
          ms: "Masukkan nama anda supaya kami tahu siapa yang dihubungi.",
          en: "Enter your name so we know who we are replying to.",
        },
        contactRequired: {
          ms: "Masukkan nombor WhatsApp atau alamat emel yang sah.",
          en: "Enter a valid WhatsApp number or email address.",
        },
        messageRequired: {
          ms: "Tuliskan sekurang-kurangnya 10 aksara untuk soalan anda.",
          en: "Write at least 10 characters for your question.",
        },
      },
    },
  },
  footer: {
    tagline: {
      ms: "Charm resin comel, keychain custom, manik pastel, dan perkakasan DIY. Semua pembelian dibuat terus di dalam TikTok Live Bylianiesa.",
      en: "Cute resin charms, custom keychains, pastel beads, and DIY hardware. Every purchase happens directly in Bylianiesa TikTok Live.",
    },
    pagesHeading: { ms: "Halaman", en: "Pages" },
    studioHeading: { ms: "TikTok Live & Pertanyaan", en: "TikTok Live & Inquiries" },
    liveNote: {
      ms: "Masuk TikTok Live",
      en: "Join TikTok Live",
    },
    whatsappNote: {
      ms: "WhatsApp (Pertanyaan)",
      en: "WhatsApp (Inquiries)",
    },
    postageNote: {
      ms: "Postage from Malaysia",
      en: "Postage from Malaysia",
    },
    copyright: {
      ms: "Bylianiesa. Semua hak cipta terpelihara.",
      en: "Bylianiesa. All rights reserved.",
    },
  },
} as const;

export function pickText(text: { ms: string; en: string }, lang: Locale): string {
  return text[lang];
}
