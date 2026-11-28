import { SITE_COPY, TIKTOK_URL, WHATSAPP_URL } from "@/data/content";
import { PAYMENT_COPY, PAYMENT_QR_SLOTS } from "@/data/payment";
import { PRODUCTS } from "@/data/products";
import type { CmsContent } from "@/lib/cmsTypes";

/**
 * Canonical storefront baseline built from existing source data modules so
 * initial renders and resets preserve the exact original website content.
 */
export function buildDefaultCmsContent(): CmsContent {
  return structuredClone({
    version: 1,
    updatedAt: null,
    links: {
      tiktokUrl: TIKTOK_URL,
      whatsappUrl: WHATSAPP_URL,
      heroVideoUrl: "/video/hero-showcase.mp4?v=2",
      heroPosterUrl: "/images/hero-poster.jpg",
    },
    seo: {
      siteTitleDefault: {
        ms: "Bylianiesa | Beli Charm Comel, Keychain & Bahan DIY di TikTok Live",
        en: "Bylianiesa | Shop Cute Charms, Keychains & DIY Supplies on TikTok Live",
      },
      siteDescription: {
        ms: "Pilih charm resin comel, keychain custom nama, manik pastel, dan perkakasan DIY secara langsung dan beli terus di TikTok Live Bylianiesa.",
        en: "Inspect cute resin charms, custom name keychains, pastel beads, and DIY hardware up close on camera and buy directly in Bylianiesa TikTok Live.",
      },
      ogImage: "/images/products/tiktok-live-studio.jpg",
      ogImageAlt: {
        ms: "Meja studio TikTok Live Bylianiesa bersama charm resin pastel, lobster clasp, dan manik DIY",
        en: "Bylianiesa TikTok Live studio table with pastel resin charms, lobster clasps, and DIY beads",
      },
    },
    siteCopy: {
      ...SITE_COPY,
      hero: {
        ...SITE_COPY.hero,
        stages: SITE_COPY.hero.stages.map((s) => ({ ...s })),
      },
      highlights: {
        ...SITE_COPY.highlights,
        cards: SITE_COPY.highlights.cards.map((c) => ({ ...c })),
      },
      story: {
        ...SITE_COPY.story,
        paragraphs: {
          ms: [...SITE_COPY.story.paragraphs.ms],
          en: [...SITE_COPY.story.paragraphs.en],
        },
        image: "/images/products/tiktok-live-studio.jpg",
      },
      materials: {
        ...SITE_COPY.materials,
        tabs: SITE_COPY.materials.tabs.map((t) => ({
          ...t,
          points: {
            ms: [...t.points.ms],
            en: [...t.points.en],
          },
        })),
      },
      contactPage: {
        ...SITE_COPY.contactPage,
        channels: SITE_COPY.contactPage.channels.map((ch) => ({ ...ch })),
      },
    },
    products: PRODUCTS.map((p) => ({
      ...p,
      details: {
        ms: [...p.details.ms],
        en: [...p.details.en],
      },
    })),
    paymentQrSlots: PAYMENT_QR_SLOTS.map((slot) => ({ ...slot })),
    paymentCopy: {
      ...PAYMENT_COPY,
      purposes: PAYMENT_COPY.purposes.map((p) => ({ ...p })),
      receiptSection: {
        ...PAYMENT_COPY.receiptSection,
        checklist: {
          ms: [...PAYMENT_COPY.receiptSection.checklist.ms],
          en: [...PAYMENT_COPY.receiptSection.checklist.en],
        },
      },
    },
  });
}

export const DEFAULT_CMS_CONTENT: CmsContent = buildDefaultCmsContent();
