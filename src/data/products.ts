import {
  migrateLegacyProduct,
  type BilingualText,
  type CustomOptionType,
  type LegacyProductSeed,
  type Locale,
  type ProductCategory,
  type ProductCustomOption,
  type ProductImage,
  type ProductPurchaseMode,
  type ProductSpecs,
  type ProductStatus,
  type ProductVariant,
  type StructuredProduct,
} from "@/lib/productEngine";

export type {
  BilingualText,
  CustomOptionType,
  Locale,
  ProductCategory,
  ProductCustomOption,
  ProductImage,
  ProductPurchaseMode,
  ProductSpecs,
  ProductStatus,
  ProductVariant,
  StructuredProduct,
};

export type ProductItem = StructuredProduct;

const LEGACY_PRODUCT_SEEDS: LegacyProductSeed[] = [
  {
    id: "custom-acrylic-keychain",
    category: "custom",
    featured: true,
    launchTag: {
      ms: "Tempahan Khas",
      en: "Custom Made",
    },
    name: {
      ms: "Keychain Akrilik & Tag Nama Custom",
      en: "Custom Acrylic Character & Name Tag Keychain",
    },
    price: {
      ms: "Harga di TikTok Live",
      en: "Live Price on TikTok",
    },
    unit: {
      ms: "Pilih rekaan & nama semasa TikTok Live",
      en: "Pick your design & name in TikTok Live",
    },
    image: "/images/products/custom-keychain.jpg",
    imageWidth: 1200,
    imageHeight: 896,
    imageAlt: {
      ms: "Keychain custom buatan tangan dengan manik pastel dan tag nama kulit merah jambu",
      en: "Handmade custom beaded keychain and blush leather name tag on a clean gallery tray",
    },
    summary: {
      ms: "Gabungkan watak akrilik, tag nama ukiran, atau manik huruf mengikut nama pilihan anda. Dipasang kemas dengan jump ring, rantai pendek, dan split ring logam serta dipilih terus semasa sesi TikTok Live.",
      en: "Combine an acrylic figure, engraved name tag, or pastel letter beads to spell any name. Assembled by hand with metal jump rings, link chain, and split keyring, picked directly during TikTok Live.",
    },
    details: {
      ms: [
        "Pilihan tag nama akrilik ukiran, tag kulit jahitan, atau tali manik nama",
        "Boleh lihat padanan warna pastel atau gelap secara langsung di depan kamera Live",
        "Setiap komponen dipasang satu per satu sebelum dibungkus",
      ],
      en: [
        "Choose engraved acrylic name plate, stitched leather tag, or letter-bead strap",
        "Check pastel or dark color pairings directly on camera during TikTok Live",
        "Each link and ring is assembled by hand before packing",
      ],
    },
    specs: {
      material: {
        ms: "Akrilik jernih, manik akrilik/kulit PU, logam aloi",
        en: "Clear acrylic, acrylic beads or PU leather, alloy hardware",
      },
      minimumOrder: {
        ms: "1 unit (ikut slot TikTok Live)",
        en: "1 piece (per TikTok Live slot)",
      },
      suitableFor: {
        ms: "Hadiah peribadi, cenderahati majlis, dan koleksi sendiri",
        en: "Personal gifts, event favors, and daily bag charms",
      },
    },
  },
  {
    id: "charms-cartoon-pack",
    category: "charms",
    launchTag: {
      ms: "Pilihan Crafter",
      en: "Crafter Pick",
    },
    name: {
      ms: "Charm Kartun Resin (Pek Pilihan)",
      en: "Cartoon Resin Charms (Assorted Pack)",
    },
    price: {
      ms: "Harga di TikTok Live",
      en: "Live Price on TikTok",
    },
    unit: {
      ms: "Per pek (pilih corak semasa Live)",
      en: "Per pack (pick designs in Live)",
    },
    image: "/images/products/charms-pack.jpg",
    imageWidth: 1200,
    imageHeight: 896,
    imageAlt: {
      ms: "Susunan charm resin kartun pastel comel termasuk beruang, reben, dan pencuci mulut di atas latar putih",
      en: "Studio flat-lay of assorted pastel resin cute charms including bears, bows, and mini desserts on white",
    },
    summary: {
      ms: "Koleksi charm resin watak comel dalam warna pastel untuk hiasan decoden, sarung telefon, klip rambut, dan projek keychain DIY. Masuk TikTok Live untuk lihat corak semasa dan buat belian.",
      en: "Assorted cute character resin flatback charms in soft pastel tones for decoden cases, hair clips, and DIY keychain builds. Join TikTok Live to inspect current designs and buy.",
    },
    details: {
      ms: [
        "Campuran watak comel, makanan mini, dan reben dalam satu pek",
        "Permukaan resin licin dengan warna terang yang kemas",
        "Sedia terus dilekatkan dengan gam kraf atau dipasang eye pin",
      ],
      en: [
        "Curated mix of cute characters, mini treats, and pastel bows per pack",
        "Smooth resin finish with clean painted details",
        "Ready for craft adhesive, decoden cream, or screw eye pins",
      ],
    },
    specs: {
      material: {
        ms: "Resin acuan dengan kemasan licin",
        en: "Smooth-finish molded resin",
      },
      minimumOrder: {
        ms: "1 pek di TikTok Live",
        en: "1 pack in TikTok Live",
      },
      suitableFor: {
        ms: "Decoden, hiasan casing, gelang, dan jualan semula crafter",
        en: "Decoden craft, phone cases, hairpins, and small craft businesses",
      },
    },
  },
  {
    id: "borong-charms-bundle",
    category: "charms",
    launchTag: {
      ms: "Pakej Borong",
      en: "Bulk Bundle",
    },
    name: {
      ms: "Pek Borong Charm Comel (50 / 100 / 200 pcs)",
      en: "Bulk Cute Charms Bundle (50 / 100 / 200 pcs)",
    },
    price: {
      ms: "Harga di TikTok Live",
      en: "Live Price on TikTok",
    },
    unit: {
      ms: "Pilihan pek 50 pcs, 100 pcs & 200 pcs di Live",
      en: "50 pcs, 100 pcs & 200 pcs packs in Live",
    },
    image: "/images/products/charms-pack.jpg",
    imageWidth: 1200,
    imageHeight: 896,
    imageAlt: {
      ms: "Pek borong charm resin comel pelbagai bentuk untuk stok crafter handmade",
      en: "Assorted bulk cute resin charms bundle arranged for handmade crafters",
    },
    summary: {
      ms: "Direka khas untuk crafter yang perlukan stok banyak. Pilihan campuran rawak pelbagai corak comel terus dari meja stok Bylianiesa semasa sesi TikTok Live.",
      en: "Built for active handmade crafters who need reliable charm stock. Random mix of cute designs packed straight from our studio stock during TikTok Live.",
    },
    details: {
      ms: [
        "Pilihan pek borong 50 pcs, 100 pcs, dan 200 pcs (campuran rawak)",
        "Tersedia juga pek kecil resin reben dan beruang (min. 10 pcs)",
        "Harga pek borong dan tawaran semasa diumumkan terus dalam TikTok Live",
      ],
      en: [
        "Available in 50 pcs, 100 pcs, and 200 pcs varied random mixes",
        "Smaller resin bow and bear mini packs also available (min. 10 pcs)",
        "Current bundle pricing and live offers are shared directly in TikTok Live",
      ],
    },
    specs: {
      material: {
        ms: "Resin & akrilik campuran corak",
        en: "Assorted resin and acrylic charms",
      },
      minimumOrder: {
        ms: "50 pcs per pek borong (min. 10 pcs pek kecil)",
        en: "50 pcs per bulk bundle (min. 10 pcs mini pack)",
      },
      suitableFor: {
        ms: "Peniaga keychain, bengkel kraf, dan stok DIY bulanan",
        en: "Keychain sellers, craft workshops, and studio restocks",
      },
    },
  },
  {
    id: "lobster-clasp-hook",
    category: "diy-hardware",
    name: {
      ms: "Lobster Clasp Hook Logam Pastel",
      en: "Pastel Coated Metal Lobster Clasp Hook",
    },
    price: {
      ms: "Harga di TikTok Live",
      en: "Live Price on TikTok",
    },
    unit: {
      ms: "Per unit (campur warna semasa Live)",
      en: "Per piece (mix colors in Live)",
    },
    image: "/images/products/lobster-clasps.jpg",
    imageWidth: 1200,
    imageHeight: 896,
    imageAlt: {
      ms: "Barisan cangkuk lobster clasp logam warna pastel merah jambu, biru, hijau pudina, ungu, kuning, dan hitam",
      en: "Three aligned rows of matte pastel coated metal lobster clasp hooks on white background",
    },
    summary: {
      ms: "Cangkuk keychain logam bersalut warna pastel dan matte yang kukuh serta mudah dipadankan dengan warna charm dan manik anda. Pilih warna kegemaran terus semasa TikTok Live.",
      en: "Sturdy metal swivel clasps finished in matte pastel and neutral coats to color-match your charms and beaded straps. Pick your favorite colors directly during TikTok Live.",
    },
    details: {
      ms: [
        "Pelbagai warna: merah jambu, biru lembut, hijau pudina, ungu, kuning, putih, dan hitam",
        "Spring cangkuk kemas dan mudah dibuka dengan satu tangan",
        "Gegelung putar 360 darjah mengelakkan tali manik terbelit",
      ],
      en: [
        "Available in blush, baby blue, mint, lilac, butter yellow, cream, and black",
        "Crisp spring-loaded trigger that stays secure on bags and zippers",
        "Swivel base prevents beaded strands from twisting",
      ],
    },
    specs: {
      material: {
        ms: "Aloi logam bersalut warna",
        en: "Color-coated metal alloy",
      },
      minimumOrder: {
        ms: "1 unit (boleh campur warna di Live)",
        en: "1 piece (mix and match colors in Live)",
      },
      suitableFor: {
        ms: "Keychain DIY, tali beg, charm telefon, dan lanyard",
        en: "DIY keychains, bag charms, phone straps, and lanyards",
      },
    },
  },
  {
    id: "diy-beads-hardware-set",
    category: "diy-hardware",
    name: {
      ms: "Manik Pastel, Manik Huruf & Aksesori DIY",
      en: "Pastel Beads, Letter Beads & DIY Findings",
    },
    price: {
      ms: "Harga di TikTok Live",
      en: "Live Price on TikTok",
    },
    unit: {
      ms: "Manik, ball chain, jump ring & spacer",
      en: "Beads, ball chains, jump rings & spacers",
    },
    image: "/images/products/diy-beads-kit.jpg",
    imageWidth: 1200,
    imageHeight: 896,
    imageAlt: {
      ms: "Bekas lutsinar berisi manik pastel, manik huruf, jump ring perak, rantai bebola, dan playar kraf",
      en: "Clear organizer tray with pastel beads, white alphabet letter beads, silver jump rings, ball chains, and pliers",
    },
    summary: {
      ms: "Lengkapkan projek handmade anda dengan manik huruf, manik bunga pastel, rantai bebola berwarna, dan komponen penyambung logam asas yang tersedia dalam sesi TikTok Live.",
      en: "Complete every handmade build with alphabet letter beads, pastel spacer beads, colored ball chains, and core metal findings featured in our TikTok Live sessions.",
    },
    details: {
      ms: [
        "Manik huruf A hingga Z untuk projek keychain nama",
        "Manik bulat pastel, manik bunga, dan rantai bebola padanan warna",
        "Boleh digabung bersama pek charm dan lobster clasp dalam satu belian Live",
      ],
      en: [
        "A-to-Z letter beads for custom name wristlets and bag tags",
        "Pastel round beads, floral spacers, and color-matched ball chains",
        "Combine with charms and lobster clasps in a single TikTok Live checkout",
      ],
    },
    specs: {
      material: {
        ms: "Akrilik pastel, kaca ringan, dan komponen logam",
        en: "Pastel acrylic, glass beads, and metal connectors",
      },
      minimumOrder: {
        ms: "Mengikut pek pilihan dalam TikTok Live",
        en: "By selected pack in TikTok Live",
      },
      suitableFor: {
        ms: "Pemula DIY, crafter sepenuh masa, dan set hadiah kraf",
        en: "DIY beginners, full-time crafters, and craft starter bundles",
      },
    },
  },
  {
    id: "keychain-comel-premium",
    category: "keychain",
    launchTag: {
      ms: "Sedia Dipakai",
      en: "Ready to Clip",
    },
    name: {
      ms: "Keychain Comel Siap Pasang",
      en: "Ready-Made Cute Keychains",
    },
    price: {
      ms: "Harga di TikTok Live",
      en: "Live Price on TikTok",
    },
    unit: {
      ms: "Siap dipasang dengan clasp atau ball chain",
      en: "Pre-assembled with clasp or ball chain",
    },
    image: "/images/products/craft-atelier.jpg",
    imageWidth: 1376,
    imageHeight: 768,
    imagePosition: "object-right",
    imageAlt: {
      ms: "Susunan keychain comel siap pasang bersama charm pastel dan rantai logam di meja studio putih",
      en: "Finished cute pastel keychains laid out with charms and metal chains on a clean white studio desk",
    },
    summary: {
      ms: "Keychain siap pasang dengan pilihan charm gitar comel, watak pastel, rantai bebola sewarna, dan cangkuk lobster clasp untuk terus dipakai di beg atau kunci. Pilih stok sedia ada semasa TikTok Live.",
      en: "Finished keychains pairing cute sculpted charms with color-matched ball chains and pastel clasps, ready to clip onto bags or keys. Pick ready stock during TikTok Live.",
    },
    details: {
      ms: [
        "Pilihan rantai bebola pastel atau cangkuk lobster clasp",
        "Rekaan bertema watak comel dalam kuantiti terhad setiap batch Live",
        "Boleh juga dipadankan dengan tag nama, memo pad, atau sticker sheet semasa Live",
      ],
      en: [
        "Available with pastel ball chains or matching metal lobster clasps",
        "Small-batch cute themes restocked for TikTok Live sessions",
        "Pair easily with a name tag, memo pad, or sticker sheet during Live",
      ],
    },
    specs: {
      material: {
        ms: "Resin bertema, rantai bebola bersalut, cangkuk logam",
        en: "Sculpted resin charm, coated ball chain, metal clasp",
      },
      minimumOrder: {
        ms: "1 unit di TikTok Live",
        en: "1 piece in TikTok Live",
      },
      suitableFor: {
        ms: "Hiasan beg, kunci harian, dan hadiah rakan",
        en: "Bag charms, daily keys, and thoughtful small gifts",
      },
    },
  },
];

export const PRODUCTS: ProductItem[] = LEGACY_PRODUCT_SEEDS.map((seed) =>
  migrateLegacyProduct(seed)
);
