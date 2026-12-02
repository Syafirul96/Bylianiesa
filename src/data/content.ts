import type { Locale, ProductCategory } from "./products";

export const WHATSAPP_URL = "https://wa.me/601154444138";
export const TIKTOK_URL = "";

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
    primaryCta: { ms: "Beli Sekarang", en: "Shop Now" },
    menuOpen: { ms: "Menu", en: "Menu" },
    menuClose: { ms: "Tutup", en: "Close" },
  },
  hero: {
    kicker: {
      ms: "Bylianiesa · Studio Kraf Malaysia",
      en: "Bylianiesa · Malaysian Craft Studio",
    },
    headline: {
      ms: "Charm comel, keychain custom, dan bahan DIY.",
      en: "Cute charms, custom keychains, and DIY supplies.",
    },
    subheadline: {
      ms: "Pilih charm resin pastel, keychain custom nama, manik huruf, dan perkakasan DIY terus dari katalog dalam talian kami dengan kadar pos seluruh Malaysia dan checkout Bayarcash.",
      en: "Order pastel resin charms, custom name keychains, letter beads, and DIY hardware directly from our online catalog with Malaysia-wide postage and Bayarcash checkout.",
    },
    primaryCta: {
      ms: "Beli di Katalog",
      en: "Shop Catalog",
    },
    secondaryCta: {
      ms: "Lihat Koleksi",
      en: "Browse Collections",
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
        tag: { ms: "03 / Pilihan Katalog Dalam Talian", en: "03 / Online Catalog Selection" },
        title: {
          ms: "Padankan charm, manik huruf, dan cangkuk terus di laman web.",
          en: "Match charms, letter beads, and clasps directly online.",
        },
        body: {
          ms: "Pilih variasi warna, masukkan ejaan nama custom, dan teruskan ke checkout rasmi Bayarcash pada bila-bila masa.",
          en: "Choose color variants, enter custom name details, and complete your order through official Bayarcash checkout anytime.",
        },
      },
    ],
  },
  highlights: {
    heading: {
      ms: "Sorotan koleksi kraf Bylianiesa.",
      en: "Highlights from the Bylianiesa studio.",
    },
    linkLabel: {
      ms: "Lihat Semua Produk",
      en: "Shop All Products",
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
          en: "Cute Charms",
        },
        title: {
          ms: "Charm resin comel dalam pek runcit dan borong.",
          en: "Cute resin charms in starter and bulk packs.",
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
          en: "DIY Supplies",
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
        href: "/products?category=custom",
        linkLabel: {
          ms: "Keychain Custom",
          en: "Custom Keychains",
        },
        title: {
          ms: "Keychain custom nama dan hadiah dipasang mengikut pilihan anda.",
          en: "Custom name keychains and gifts assembled to your pick.",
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
    kicker: { ms: "Studio Kraf Bylianiesa", en: "Bylianiesa Craft Studio" },
    heading: {
      ms: "Susunan bahan kraf yang teliti, terus ke pintu rumah anda.",
      en: "Carefully paired craft components, delivered across Malaysia.",
    },
    paragraphs: {
      ms: [
        "Bylianiesa menyediakan charm resin comel, lobster clasp pastel, manik huruf, keychain siap pasang, dan perkakasan DIY untuk pembuat kraf di seluruh Malaysia.",
        "Setiap item disemak kualiti, dibungkus kemas di studio kami, dan diproses melalui katalog dalam talian dengan pengiraan poskod automatik serta pengesahan pembayaran Bayarcash.",
      ],
      en: [
        "Bylianiesa supplies cute resin charms, matte pastel lobster clasps, letter beads, ready-made keychains, and DIY craft hardware for makers across Malaysia.",
        "Every item is inspected and packed in our studio, backed by online catalog ordering, automatic Malaysian postcode shipping rates, and verified Bayarcash checkout.",
      ],
    },
    imageAlt: {
      ms: "Susunan meja studio kraf Bylianiesa bersama keychain siap pasang, charm resin pastel, dan komponen logam",
      en: "Minimalist white Bylianiesa craft studio desk arranged with finished keychains, pastel resin charms, and metal findings",
    },
    cta: {
      ms: "Beli di Katalog",
      en: "Shop Catalog",
    },
    secondaryCta: {
      ms: "Tentang Bylianiesa",
      en: "About Bylianiesa",
    },
  },
  materials: {
    heading: {
      ms: "Tiga kategori teras di kedai dalam talian kami.",
      en: "Three core categories in our online store.",
    },
    subtitle: {
      ms: "Daripada komponen DIY dan pek borong charm hingga keychain custom nama, semuanya tersedia untuk dibeli atau ditempah terus di laman web.",
      en: "From loose DIY components and bulk charm packs to personalized name keychains, explore every category directly on our website.",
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
          ms: "Padankan lobster clasp pastel, manik huruf, manik bunga, jump ring, dan rantai bebola dalam satu troli tanpa perlu membeli dari kedai berbeza.",
          en: "Pair pastel lobster clasps, alphabet beads, floral spacers, jump rings, and ball chains in a single cart without ordering from separate shops.",
        },
        points: {
          ms: [
            "Pilihan warna pastel yang mudah dipadankan dengan charm resin",
            "Penghantaran seluruh Semenanjung serta Sabah & Sarawak dari Malaysia",
            "Sesuai untuk pemula DIY atau peniaga kraf rumah",
          ],
          en: [
            "Pastel color options matched across charms and metal hardware",
            "Nationwide Malaysian postage for Peninsular Malaysia and Sabah & Sarawak",
            "Suited for first-time DIY makers and home craft shops",
          ],
        },
        image: "/images/products/diy-beads-kit.jpg",
        imageAlt: {
          ms: "Bekas manik pastel, manik huruf, dan playar kraf",
          en: "Organizer tray filled with pastel beads, letter beads, and craft pliers",
        },
        cta: { ms: "Beli Bahan DIY", en: "Shop DIY Supplies" },
        href: "/products?category=diy-hardware",
        secondaryCta: { ms: "Lihat semua koleksi", en: "View all collections" },
        secondaryHref: "/collections",
      },
      {
        id: "bulk",
        label: { ms: "Borong Charm", en: "Bulk Charms" },
        headline: {
          ms: "Pek borong untuk stok jualan dan bengkel kraf.",
          en: "Bulk packs for makers and craft workshops.",
        },
        body: {
          ms: "Dapatkan pek borong 50 pcs, 100 pcs, atau 200 pcs serta pek pilihan kartun terus di laman web untuk stok kraf yang konsisten.",
          en: "Stock up with 50 pcs, 100 pcs, or 200 pcs bulk charm packs and curated cartoon sets directly from our online store.",
        },
        points: {
          ms: [
            "Pilihan pek borong 50 pcs, 100 pcs, dan 200 pcs campuran rawak",
            "Pek kecil resin reben dan beruang turut tersedia (min. 10 pcs)",
            "Harga telus dalam MYR dengan semakan stok masa nyata di katalog",
          ],
          en: [
            "Assorted random mixes in 50 pcs, 100 pcs, and 200 pcs packs",
            "Smaller resin bow and bear mini packs also available (min. 10 pcs)",
            "Transparent MYR pricing with live catalog stock availability",
          ],
        },
        image: "/images/products/charms-pack.jpg",
        imageAlt: {
          ms: "Susunan pek borong charm resin comel warna pastel",
          en: "Assorted pastel resin charms prepared for bulk orders",
        },
        cta: { ms: "Beli Pek Charm", en: "Shop Bulk Charms" },
        href: "/products?category=charms",
        secondaryCta: { ms: "Pertanyaan borong pukal", en: "Bulk order inquiry" },
        secondaryHref: "/contact?topic=bulk",
      },
      {
        id: "custom",
        label: { ms: "Keychain Custom", en: "Custom Keychains" },
        headline: {
          ms: "Keychain nama dan hadiah dipasang mengikut pilihan anda.",
          en: "Name keychains and small gifts assembled to your pick.",
        },
        body: {
          ms: "Nyatakan ejaan nama, warna tema, dan jenis tag (manik, tag kulit, atau akrilik) pada halaman produk atau melalui borang tempahan studio kami.",
          en: "Specify name spelling, color palette, and tag style (beaded, leather, or acrylic) on the product page or through our studio inquiry form.",
        },
        points: {
          ms: [
            "Sesuai untuk 1 unit hadiah peribadi atau set cenderahati majlis",
            "Ruangan nota ejaan nama tersedia terus pada produk custom",
            "Setiap sambungan ring dan cangkuk dipasang kemas sebelum dipos",
          ],
          en: [
            "Order a single personal gift or matched event favors",
            "Custom name and note fields supported right on eligible products",
            "Every ring and clasp is assembled and checked before dispatch",
          ],
        },
        image: "/images/products/custom-keychain.jpg",
        imageAlt: {
          ms: "Contoh keychain nama buatan tangan dengan manik dan tag kulit",
          en: "Handmade custom name beaded wristlet and blush leather tag",
        },
        cta: { ms: "Beli Keychain Custom", en: "Shop Custom Keychains" },
        href: "/products?category=custom",
        secondaryCta: { ms: "Tanya tempahan majlis", en: "Inquire for event favors" },
        secondaryHref: "/contact?topic=custom",
      },
    ],
  },
  closing: {
    kicker: { ms: "Kedai Dalam Talian Bylianiesa", en: "Bylianiesa Online Store" },
    heading: {
      ms: "Sedia memilih charm dan bahan DIY kegemaran anda?",
      en: "Ready to pick your favorite charms and DIY supplies?",
    },
    body: {
      ms: "Teroka katalog penuh Bylianiesa, masukkan item pilihan ke dalam troli, kira kadar penghantaran Malaysia, dan bayar dengan selamat melalui Bayarcash.",
      en: "Browse the full Bylianiesa catalog, add your favorite pieces to your bag, calculate Malaysian shipping rates, and pay securely through Bayarcash.",
    },
    primaryCta: { ms: "Mula Membeli", en: "Start Shopping" },
    secondaryCta: { ms: "Hubungi Studio", en: "Contact Studio" },
  },
  productsPage: {
    kicker: { ms: "Katalog Dalam Talian Bylianiesa", en: "Bylianiesa Online Catalog" },
    heading: {
      ms: "Charm, keychain, manik, dan bahan DIY.",
      en: "Charms, keychains, beads, and DIY supplies.",
    },
    intro: {
      ms: "Teroka katalog penuh charm resin, perkakasan DIY, dan keychain custom Bylianiesa dengan stok terkini, variasi warna, dan checkout rasmi Bayarcash.",
      en: "Browse our complete collection of resin charms, DIY hardware, and custom keychains with live stock, color variants, and verified Bayarcash checkout.",
    },
    postageNote: {
      ms: "Penghantaran seluruh Malaysia · Checkout rasmi Bayarcash",
      en: "Nationwide Malaysia postage · Official Bayarcash checkout",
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
    buyLiveButton: { ms: "Tanya Studio", en: "Inquire with Studio" },
    closeModal: { ms: "Tutup tetingkap", en: "Close dialog" },
    specsLabels: {
      material: { ms: "Bahan", en: "Material" },
      minimumOrder: { ms: "Pilihan pek", en: "Pack option" },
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
        ms: "Muat semula senarai atau hubungi studio Bylianiesa untuk bantuan stok semasa.",
        en: "Reload the catalog or reach out to the Bylianiesa studio for current stock assistance.",
      },
      errorRetry: {
        ms: "Cuba lagi",
        en: "Try again",
      },
    },
  },
  contactPage: {
    kicker: { ms: "Khidmat Pelanggan Bylianiesa", en: "Bylianiesa Customer Service" },
    heading: {
      ms: "Pertanyaan produk, bantuan pesanan, dan sokongan penghantaran.",
      en: "Product enquiries, order assistance, and shipping support.",
    },
    intro: {
      ms: "Semua pembelian dan pembayaran rasmi dibuat terus melalui katalog laman web Bylianiesa dengan Bayarcash. Saluran WhatsApp kami disediakan khas untuk khidmat pelanggan: soalan produk, semakan pesanan, penghantaran, aduan, dan sokongan selepas jualan.",
      en: "All purchases and payments happen directly through the Bylianiesa website with Bayarcash checkout. Our WhatsApp channel is strictly for customer service: product enquiries, order assistance, shipping questions, complaints, and after-sales support.",
    },
    channelsHeading: { ms: "Saluran Rasmi Bylianiesa", en: "Official Bylianiesa Channels" },
    channels: [
      {
        id: "whatsapp",
        primary: true,
        label: { ms: "Khidmat Pelanggan Sahaja", en: "Customer Service Only" },
        value: { ms: "Khidmat Pelanggan WhatsApp", en: "WhatsApp Customer Support" },
        note: {
          ms: "Khas untuk pertanyaan produk, bantuan pesanan, status penghantaran, aduan, dan sokongan selepas jualan. Semua pembelian dibuat terus di laman web.",
          en: "Strictly for product questions, order assistance, shipping enquiries, complaints, and after-sales support. All purchases are completed on the website.",
        },
        href: WHATSAPP_URL as string | null,
        actionLabel: {
          ms: "Hubungi Khidmat Pelanggan",
          en: "Hubungi Khidmat Pelanggan",
        } as { ms: string; en: string } | null,
      },
      {
        id: "tiktok",
        primary: false,
        label: { ms: "Saluran Sosial Rasmi", en: "Official Social Channel" },
        value: { ms: "TikTok Rasmi Bylianiesa", en: "Official Bylianiesa TikTok" },
        note: {
          ms: "Akaun sosial rasmi Bylianiesa untuk perkembangan studio dan perkongsian koleksi kraf.",
          en: "Bylianiesa's official social account for studio updates and craft collection highlights.",
        },
        href: null as string | null,
        actionLabel: {
          ms: "Lawati TikTok Rasmi",
          en: "Visit Official TikTok",
        } as { ms: string; en: string } | null,
      },
      {
        id: "postage",
        primary: false,
        label: { ms: "Penghantaran Malaysia", en: "Malaysia Delivery" },
        value: {
          ms: "Pos Seluruh Malaysia",
          en: "Nationwide Malaysia Postage",
        },
        note: {
          ms: "Kadar penghantaran Semenanjung serta Sabah & Sarawak dikira terus mengikut poskod semasa checkout laman web.",
          en: "Semenanjung and Sabah & Sarawak postage rates are calculated automatically by postcode during website checkout.",
        },
        href: null as string | null,
        actionLabel: null as { ms: string; en: string } | null,
      },
    ],
    form: {
      heading: { ms: "Borang Khidmat Pelanggan", en: "Customer Service Enquiry Form" },
      nameLabel: { ms: "Nama anda", en: "Your name" },
      namePlaceholder: { ms: "Nama anda", en: "Your name" },
      contactLabel: { ms: "Nombor Telefon atau Emel", en: "Phone Number or Email" },
      contactPlaceholder: {
        ms: "Nombor telefon atau emel@contoh.my",
        en: "Phone number or email@example.com",
      },
      topicLabel: { ms: "Kategori sokongan", en: "Support topic" },
      topics: {
        custom: {
          ms: "Pertanyaan produk & maklumat stok",
          en: "Product enquiry & stock details",
        },
        bulk: {
          ms: "Bantuan pesanan & pembayaran",
          en: "Order & payment assistance",
        },
        diy: {
          ms: "Pertanyaan penghantaran & penjejakan",
          en: "Shipping & tracking enquiry",
        },
        other: {
          ms: "Aduan & sokongan selepas jualan",
          en: "Complaints & after-sales support",
        },
      },
      productLabel: { ms: "Nama produk berkaitan (pilihan)", en: "Related product name (optional)" },
      productPlaceholder: {
        ms: "Contoh: Lobster Clasp Hook, 50 pcs Charm",
        en: "e.g., Lobster Clasp Hook, 50 pcs Charms",
      },
      quantityLabel: { ms: "Nombor pesanan (pilihan)", en: "Order number (optional)" },
      quantityPlaceholder: { ms: "Contoh: BYL-20261202-ABC123", en: "e.g., BYL-20261202-ABC123" },
      messageLabel: {
        ms: "Butiran pertanyaan atau sokongan anda",
        en: "Your support question or details",
      },
      messagePlaceholder: {
        ms: "Terangkan soalan produk, nombor pesanan, status penghantaran, atau isu selepas jualan anda...",
        en: "Describe your product question, order number, shipping issue, or after-sales request...",
      },
      submitIdle: { ms: "Sediakan Mesej Sokongan", en: "Prepare Support Message" },
      submitBusy: { ms: "Menyediakan mesej...", en: "Preparing message..." },
      sendWhatsApp: { ms: "Hubungi Khidmat Pelanggan", en: "Hubungi Khidmat Pelanggan" },
      copyBrief: { ms: "Salin mesej sokongan", en: "Copy support message" },
      copiedBrief: { ms: "Mesej disalin", en: "Message copied" },
      copyFailed: {
        ms: "Gagal menyalin secara automatik. Sila pilih dan salin teks ringkasan di atas.",
        en: "Could not copy automatically. Please select and copy the summary above.",
      },
      sendAnother: { ms: "Buat pertanyaan baharu", en: "Start another enquiry" },
      successTitle: {
        ms: "Mesej sokongan anda sedia.",
        en: "Your support message is ready.",
      },
      successBody: {
        ms: "Klik Hubungi Khidmat Pelanggan untuk menghantar pertanyaan ini melalui WhatsApp, atau salin teks di bawah. Semua pembelian hendaklah dilengkapkan terus melalui troli laman web Bylianiesa.",
        en: "Click Hubungi Khidmat Pelanggan to send this support message on WhatsApp, or copy the text below. All purchases must be completed directly through the Bylianiesa website cart.",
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
          ms: "Tulis sekurang-kurangnya 10 aksara untuk soalan anda.",
          en: "Write at least 10 characters for your question.",
        },
      },
    },
  },
  footer: {
    tagline: {
      ms: "Charm resin comel, keychain custom, manik pastel, dan perkakasan DIY dengan penghantaran seluruh Malaysia dan checkout rasmi Bayarcash.",
      en: "Cute resin charms, custom keychains, pastel beads, and DIY hardware with Malaysia-wide postage and official Bayarcash checkout.",
    },
    pagesHeading: { ms: "Halaman", en: "Pages" },
    studioHeading: { ms: "Kedai & Pertanyaan", en: "Store & Support" },
    liveNote: {
      ms: "Beli di Katalog Dalam Talian",
      en: "Shop Online Catalog",
    },
    whatsappNote: {
      ms: "Hubungi Khidmat Pelanggan",
      en: "Hubungi Khidmat Pelanggan",
    },
    postageNote: {
      ms: "Penghantaran seluruh Malaysia",
      en: "Nationwide Malaysia postage",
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
