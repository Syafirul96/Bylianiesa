import type { Locale, ProductCategory } from "./products";

export const WHATSAPP_DISPLAY = "+60 11-5444 4138";
export const WHATSAPP_URL = "https://wa.me/601154444138";

export const SITE_COPY = {
  nav: {
    skipToContent: {
      ms: "Langkau ke kandungan utama",
      en: "Skip to main content",
    },
    home: { ms: "Utama", en: "Home" },
    products: { ms: "Produk", en: "Products" },
    contact: { ms: "Hubungi", en: "Contact" },
    primaryCta: { ms: "Tempah Custom", en: "Custom Order" },
    menuOpen: { ms: "Menu", en: "Menu" },
    menuClose: { ms: "Tutup", en: "Close" },
  },
  hero: {
    kicker: {
      ms: "Bylianiesa Craft Studio",
      en: "Bylianiesa Craft Studio",
    },
    headline: {
      ms: "Setiap charm, setiap bahagian, dipasang dengan teliti.",
      en: "Every charm, every piece, thoughtfully assembled.",
    },
    subheadline: {
      ms: "Charm resin comel, keychain custom nama, manik pastel, dan perkakasan DIY untuk para crafter handmade.",
      en: "Cute resin charms, custom name keychains, pastel beads, and DIY hardware curated for handmade crafters.",
    },
    primaryCta: {
      ms: "Lihat Katalog Produk",
      en: "Browse Product Catalog",
    },
    secondaryCta: {
      ms: "Tempahan Borong",
      en: "Wholesale Order",
    },
    scrollHint: {
      ms: "Tatal ke bawah untuk lihat setiap bahagian.",
      en: "Scroll down to inspect each piece.",
    },
    stages: [
      {
        id: "assembled",
        timeFraction: 0.06,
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
        timeFraction: 0.34,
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
        timeFraction: 0.85,
        tag: { ms: "03 / Sedia Untuk Projek Anda", en: "03 / Ready for Your Bench" },
        title: {
          ms: "Padankan charm, manik huruf, dan cangkuk mengikut tema.",
          en: "Pair charms, letter beads, and clasps to fit your build.",
        },
        body: {
          ms: "Pilih charm, manik huruf, dan cangkuk warna sepadan untuk hadiah atau stok kedai kraf anda.",
          en: "Pair charms, letter beads, and color-matched clasps to build pieces that belong to your brand or gift.",
        },
      },
    ],
  },
  highlights: {
    heading: {
      ms: "Sorotan stok crafter.",
      en: "Studio highlights for crafters.",
    },
    linkLabel: {
      ms: "Lihat semua produk",
      en: "View all products",
    },
    pauseLabel: { ms: "Jeda tukar slaid automatik", en: "Pause automatic slides" },
    playLabel: { ms: "Mainkan tukar slaid automatik", en: "Play automatic slides" },
    slideAriaPrefix: { ms: "Pergi ke sorotan", en: "Go to highlight" },
    cards: [
      {
        id: "hl-charms",
        kicker: { ms: "Bermula RM15.00 / 50pcs", en: "From RM15.00 / 50pcs" },
        title: {
          ms: "Charms resin comel dalam pek runcit dan borong.",
          en: "Cute resin charms in starter and bulk packs.",
        },
        description: {
          ms: "Stok campuran watak pastel, reben, dan pencuci mulut untuk projek decoden serta keychain.",
          en: "Pastel characters, mini bows, and dessert charms ready for decoden and keychain work.",
        },
        image: "/images/products/charms-pack.jpg",
        imageAlt: {
          ms: "Charms resin comel warna pastel di atas latar putih",
          en: "Assorted pastel cute resin charms arranged on white gallery surface",
        },
        href: "/products?category=charms",
        cta: { ms: "Lihat koleksi charms", en: "See charm packs" },
      },
      {
        id: "hl-clasps",
        kicker: { ms: "RM1.69 seunit", en: "RM1.69 per piece" },
        title: {
          ms: "Lobster clasp logam dalam palet warna pastel.",
          en: "Metal lobster clasps in color-matched pastels.",
        },
        description: {
          ms: "Cangkuk putar yang kemas tanpa mudah tercabut, sesuai dipadankan dengan manik atau tali beg.",
          en: "Clean swivel triggers that keep beaded straps untangled and secure on daily bags.",
        },
        image: "/images/products/lobster-clasps.jpg",
        imageAlt: {
          ms: "Cangkuk lobster clasp logam pelbagai warna pastel tersusun rapi",
          en: "Rows of matte pastel coated metal lobster clasp hooks",
        },
        href: "/products?category=diy-hardware",
        cta: { ms: "Lihat bahan DIY", en: "See DIY hardware" },
      },
      {
        id: "hl-custom",
        kicker: { ms: "Buatan Tangan Mengikut Nama", en: "Handmade to Order" },
        title: {
          ms: "Keychain nama custom: manik, tag kulit, dan akrilik.",
          en: "Custom name keychains in beads, leather, and acrylic.",
        },
        description: {
          ms: "Susun ejaan nama sendiri dengan pilihan charm dan warna tema untuk hadiah atau cenderahati.",
          en: "Spell any name with chosen charms and color palettes for gifts or small event orders.",
        },
        image: "/images/products/custom-keychain.jpg",
        imageAlt: {
          ms: "Keychain manik nama custom dan tag kulit merah jambu",
          en: "Custom beaded name keychain beside a blush pink leather tag",
        },
        href: "/products?category=custom",
        cta: { ms: "Rancang tempahan custom", en: "Plan a custom order" },
      },
    ],
  },
  story: {
    kicker: { ms: "Untuk Meja Kerja Crafter", en: "Built for the Craft Bench" },
    heading: {
      ms: "Bahan yang kemas menjadikan hasil handmade lebih tahan lama.",
      en: "Clean components make handmade work last longer.",
    },
    paragraphs: {
      ms: [
        "Bylianiesa bermula daripada minat menghimpun charm comel, manik huruf, dan cangkuk logam yang susah dicari dalam warna sepadan.",
        "Sama ada anda menyiapkan satu hadiah keychain nama atau membungkus puluhan tempahan pelanggan hujung minggu, kami sediakan pek borong, unit tunggal, dan gabungan pos RM1.50 supaya kos bahan kekal terkawal.",
      ],
      en: [
        "Bylianiesa grew out of sourcing cute charms, letter beads, and color-matched metal clasps that are hard to find in consistent pastel tones.",
        "Whether you are making one custom name gift or fulfilling dozens of weekend orders, we stock single findings, bulk charm bundles, and combined postage options so material costs stay predictable.",
      ],
    },
    imageAlt: {
      ms: "Meja studio kraf Bylianiesa dengan keychain, charm pastel, dan rantai logam",
      en: "Bylianiesa white studio desk showing finished keychains, pastel charms, and fine chains",
    },
    cta: {
      ms: "Bincang keperluan bahan anda",
      en: "Discuss your material list",
    },
  },
  materials: {
    heading: {
      ms: "Pilih mengikut cara anda berkarya.",
      en: "Choose by how you craft.",
    },
    subtitle: {
      ms: "Tiga jalur utama di Bylianiesa, daripada stok bahan mentah hingga tempahan siap dipasang.",
      en: "Three clear paths at Bylianiesa, from loose DIY stock to finished custom orders.",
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
          ms: "Padankan lobster clasp RM1.69, manik huruf, manik bunga pastel, jump ring, dan rantai bebola tanpa perlu membeli dari kedai berbeza.",
          en: "Pair RM1.69 pastel lobster clasps, alphabet beads, floral spacers, jump rings, and ball chains in one order.",
        },
        points: {
          ms: [
            "Boleh campur warna walaupun pembelian unit kecil",
            "Postage dari RM1.50 Semenanjung (Malaysia) menggunakan TikTok Shop",
            "Sesuai untuk pemula DIY atau peniaga kraf rumah",
          ],
          en: [
            "Mix colors freely even on small starter orders",
            "Postage from RM1.50 Semenanjung (Malaysia) via TikTok Shop",
            "Suited for first-time DIY makers and home craft shops",
          ],
        },
        image: "/images/products/diy-beads-kit.jpg",
        imageAlt: {
          ms: "Bekas manik pastel, manik huruf, dan playar kraf",
          en: "Organizer tray filled with pastel beads, letter beads, and craft pliers",
        },
        cta: { ms: "Lihat bahan DIY", en: "Browse DIY supplies" },
        href: "/products?category=diy-hardware",
      },
      {
        id: "bulk",
        label: { ms: "Borong Charms", en: "Bulk Charms" },
        headline: {
          ms: "Kos lebih jimat untuk stok jualan dan bengkel.",
          en: "Lower unit cost for makers and workshops.",
        },
        body: {
          ms: "Pilih pek borong 50pcs pada RM15.00, 100pcs pada RM28.00, atau 200pcs dengan tambahan 50pcs percuma. Pek pilihan kartun turut tersedia pada RM17.90.",
          en: "Stock up with 50pcs at RM15.00, 100pcs at RM28.00, or 200pcs with 50 extra charms included. Curated cartoon packs are also available at RM17.90.",
        },
        points: {
          ms: [
            "50pcs RM15.00 dan 100pcs RM28.00 untuk campuran rawak",
            "Beli 200pcs terima 50pcs tambahan percuma",
            "Pek kecil resin reben & beruang bermula RM1.99 (min. 10pcs)",
          ],
          en: [
            "50pcs RM15.00 and 100pcs RM28.00 for assorted random mixes",
            "Buy 200pcs and receive 50 extra charms free",
            "Mini bow and bear resin packs from RM1.99 (min. 10pcs)",
          ],
        },
        image: "/images/products/charms-pack.jpg",
        imageAlt: {
          ms: "Susunan pek borong charm resin comel warna pastel",
          en: "Assorted pastel resin charms prepared for bulk orders",
        },
        cta: { ms: "Lihat pakej borong", en: "View bulk bundles" },
        href: "/products?category=charms",
      },
      {
        id: "custom",
        label: { ms: "Tempahan Custom", en: "Custom Handmade" },
        headline: {
          ms: "Keychain nama dan hadiah yang dibuat mengikut permintaan.",
          en: "Name keychains and small gifts assembled to brief.",
        },
        body: {
          ms: "Nyatakan ejaan nama, warna tema, dan jenis tag (manik, tag kulit, atau akrilik). Kami sahkan padanan bahan sebelum pemasangan dibuat.",
          en: "Share the name spelling, preferred palette, and tag style (beaded, leather, or acrylic). We confirm the layout before final assembly.",
        },
        points: {
          ms: [
            "Boleh tempah dari 1 unit hingga set cenderahati majlis",
            "Padanan charm dan rantai disahkan dahulu dengan pelanggan",
            "Boleh ditambah memo pad RM5.00 atau sticker sheet RM6.00",
          ],
          en: [
            "Order a single personal gift or matched event favors",
            "Charm and clasp pairing confirmed before assembly",
            "Optional add-ons: 50-sheet memo pads (RM5.00) or sticker sheets (RM6.00)",
          ],
        },
        image: "/images/products/custom-keychain.jpg",
        imageAlt: {
          ms: "Contoh keychain nama buatan tangan dengan manik dan tag kulit",
          en: "Handmade custom name beaded wristlet and blush leather tag",
        },
        cta: { ms: "Hantar butiran tempahan", en: "Send custom brief" },
        href: "/contact?product=Keychain%20Akrilik%20%26%20Tag%20Nama%20Custom",
      },
    ],
  },
  closing: {
    kicker: { ms: "Mula Projek Seterusnya", en: "Start Your Next Piece" },
    heading: {
      ms: "Perlukan stok charm atau keychain custom minggu ini?",
      en: "Need charm stock or a custom keychain this week?",
    },
    body: {
      ms: "Semak senarai produk dan harga borong kami, atau hantarkan senarai bahan terus melalui halaman hubungi.",
      en: "Review our catalog and bulk packs, or send your material list directly through the studio contact page.",
    },
    primaryCta: { ms: "Buka Halaman Produk", en: "Open Products Page" },
    secondaryCta: { ms: "Hubungi Bylianiesa", en: "Contact Bylianiesa" },
  },
  productsPage: {
    kicker: { ms: "Katalog Bylianiesa", en: "Bylianiesa Catalog" },
    heading: {
      ms: "Charm, keychain, manik, dan bahan DIY.",
      en: "Charms, keychains, beads, and DIY supplies.",
    },
    intro: {
      ms: "Harga RM yang dipaparkan merujuk pada senarai rasmi kedai kami. Item custom dan stok bermusim disahkan mengikut permintaan semasa.",
      en: "Listed RM prices follow our shop catalog. Custom builds and seasonal stock are quoted based on your current brief.",
    },
    postageNote: {
      ms: "Postage dari RM1.50 Semenanjung (Malaysia). Postage menggunakan TikTok Shop (@Ewanano).",
      en: "Postage from RM1.50 Semenanjung (Malaysia). Postage via TikTok Shop (@Ewanano).",
    },
    searchLabel: { ms: "Cari produk atau bahan", en: "Search products or supplies" },
    searchPlaceholder: {
      ms: "Cari charm, lobster clasp, manik, custom...",
      en: "Search charms, lobster clasp, beads, custom...",
    },
    clearSearch: { ms: "Kosongkan carian", en: "Clear search" },
    categories: {
      all: { ms: "Semua", en: "All" },
      charms: { ms: "Charms & Borong", en: "Charms & Bulk" },
      keychain: { ms: "Keychain", en: "Keychains" },
      "diy-hardware": { ms: "Manik & DIY", en: "Beads & DIY" },
      custom: { ms: "Custom Nama", en: "Custom Name" },
    } as Record<"all" | ProductCategory, { ms: string; en: string }>,
    resultsCount: {
      ms: "produk dipaparkan",
      en: "products shown",
    },
    inspectButton: { ms: "Lihat butiran", en: "View details" },
    inquireButton: { ms: "Tanya / Tempah", en: "Inquire / Order" },
    closeModal: { ms: "Tutup tetingkap", en: "Close dialog" },
    specsLabels: {
      material: { ms: "Bahan", en: "Material" },
      minimumOrder: { ms: "Pesanan minimum", en: "Minimum order" },
      suitableFor: { ms: "Sesuai untuk", en: "Best suited for" },
    },
    states: {
      loading: {
        ms: "Menyusun katalog produk...",
        en: "Updating product catalog...",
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
        ms: "Katalog tidak dapat dimuatkan buat masa ini.",
        en: "Could not load the catalog right now.",
      },
      errorBody: {
        ms: "Muat semula senarai atau hubungi kami terus untuk senarai stok terkini.",
        en: "Reload the catalog or message the studio directly for current stock.",
      },
      errorRetry: {
        ms: "Cuba lagi",
        en: "Try again",
      },
    },
  },
  contactPage: {
    kicker: { ms: "Hubungi Studio", en: "Contact Studio" },
    heading: {
      ms: "Kongsi projek DIY atau tempahan custom anda.",
      en: "Share your DIY list or custom order brief.",
    },
    intro: {
      ms: "Sertakan nama produk, anggaran kuantiti, dan warna pilihan. Ringkasan mesej anda boleh terus disalin untuk dihantar ke TikTok Shop atau WhatsApp.",
      en: "Include the item name, estimated quantity, and preferred colors. Once submitted, you can also copy the formatted brief straight to TikTok Shop or WhatsApp.",
    },
    channelsHeading: { ms: "Saluran Bylianiesa", en: "Bylianiesa Channels" },
    channels: [
      {
        id: "tiktok",
        label: { ms: "TikTok Shop Rasmi", en: "Official TikTok Shop" },
        value: { ms: "@Ewanano (Bylianiesa)", en: "@Ewanano (Bylianiesa)" },
        note: {
          ms: "Untuk belian terus charms, lobster clasp, dan keychain siap pasang.",
          en: "For direct checkout on charms, lobster clasps, and ready-made keychains.",
        },
        href: null as string | null,
        actionLabel: null as { ms: string; en: string } | null,
      },
      {
        id: "whatsapp",
        label: { ms: "WhatsApp Tempahan Custom", en: "Custom Order WhatsApp" },
        value: { ms: WHATSAPP_DISPLAY, en: WHATSAPP_DISPLAY },
        note: {
          ms: "Hubungi terus di WhatsApp untuk tempahan custom nama, pek borong, atau semakan stok.",
          en: "Message directly on WhatsApp for custom name keychains, bulk bundles, or stock checks.",
        },
        href: WHATSAPP_URL,
        actionLabel: { ms: "Mesej di WhatsApp", en: "Chat on WhatsApp" },
      },
      {
        id: "postage",
        label: { ms: "Postage", en: "Postage" },
        value: {
          ms: "Postage from RM1.50 Semenanjung (Malaysia)",
          en: "Postage from RM1.50 Semenanjung (Malaysia)",
        },
        note: {
          ms: "Postage menggunakan TikTok Shop.",
          en: "Postage via TikTok Shop.",
        },
        href: null as string | null,
        actionLabel: null as { ms: string; en: string } | null,
      },
    ],
    form: {
      heading: { ms: "Borang Pertanyaan & Sebut Harga", en: "Inquiry & Quote Form" },
      nameLabel: { ms: "Nama anda", en: "Your name" },
      namePlaceholder: { ms: "Nama anda", en: "Your name" },
      contactLabel: { ms: "WhatsApp atau Emel", en: "WhatsApp or Email" },
      contactPlaceholder: { ms: "Nombor WhatsApp atau emel@contoh.my", en: "Phone number or email@example.com" },
      topicLabel: { ms: "Jenis pertanyaan", en: "Inquiry type" },
      topics: {
        custom: { ms: "Tempahan keychain custom nama", en: "Custom name keychain order" },
        bulk: { ms: "Tempahan borong charms (50/100/200pcs)", en: "Wholesale / bulk charm order (50/100/200pcs)" },
        diy: { ms: "Stok manik & perkakasan DIY", en: "Beads & DIY hardware stock" },
        other: { ms: "Pertanyaan lain", en: "General inquiry" },
      },
      productLabel: { ms: "Produk diminati (pilihan)", en: "Selected product (optional)" },
      productPlaceholder: {
        ms: "Contoh: Lobster Clasp Hook, 50pcs Charms",
        en: "e.g., Lobster Clasp Hook, 50pcs Charms",
      },
      quantityLabel: { ms: "Anggaran kuantiti", en: "Estimated quantity" },
      quantityPlaceholder: { ms: "Contoh: 1 unit / 50 pcs", en: "e.g., 1 piece / 50 pcs" },
      messageLabel: { ms: "Butiran warna, ejaan nama, atau soalan", en: "Colors, name spelling, or notes" },
      messagePlaceholder: {
        ms: "Nyatakan tema warna, ejaan nama untuk custom, atau senarai bahan yang dicari...",
        en: "Share color preferences, name spelling for custom work, or the findings you need...",
      },
      submitIdle: { ms: "Sediakan Ringkasan Pertanyaan", en: "Prepare Inquiry Summary" },
      submitBusy: { ms: "Menyediakan ringkasan...", en: "Preparing summary..." },
      sendWhatsApp: { ms: "Hantar ke WhatsApp", en: "Send via WhatsApp" },
      copyBrief: { ms: "Salin mesej pertanyaan", en: "Copy inquiry message" },
      copiedBrief: { ms: "Mesej disalin", en: "Message copied" },
      copyFailed: {
        ms: "Gagal menyalin secara automatik. Sila pilih dan salin teks ringkasan di atas.",
        en: "Could not copy automatically. Please select and copy the summary above.",
      },
      sendAnother: { ms: "Buat pertanyaan baharu", en: "Start another inquiry" },
      successTitle: {
        ms: "Ringkasan pertanyaan anda sedia.",
        en: "Your inquiry summary is ready.",
      },
      successBody: {
        ms: `Hantar terus ke WhatsApp (${WHATSAPP_DISPLAY}) atau salin mesej berformat di bawah untuk ditampal di TikTok Shop @Ewanano.`,
        en: `Send directly via WhatsApp (${WHATSAPP_DISPLAY}), or copy the formatted brief below to paste into TikTok Shop @Ewanano.`,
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
          ms: "Tuliskan sekurang-kurangnya 10 aksara mengenai produk atau tempahan anda.",
          en: "Write at least 10 characters about the items or custom brief you need.",
        },
      },
    },
  },
  footer: {
    tagline: {
      ms: "Charm comel, keychain custom, manik, dan perkakasan DIY untuk crafter handmade.",
      en: "Cute charms, custom keychains, beads, and DIY hardware for handmade crafters.",
    },
    pagesHeading: { ms: "Halaman", en: "Pages" },
    studioHeading: { ms: "Kedai & Postage", en: "Shop & Postage" },
    shopNote: {
      ms: "TikTok Shop: @Ewanano",
      en: "TikTok Shop: @Ewanano",
    },
    whatsappNote: {
      ms: `WhatsApp: ${WHATSAPP_DISPLAY}`,
      en: `WhatsApp: ${WHATSAPP_DISPLAY}`,
    },
    postageNote: {
      ms: "Postage from RM1.50 Semenanjung (Malaysia) · TikTok Shop",
      en: "Postage from RM1.50 Semenanjung (Malaysia) · TikTok Shop",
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
