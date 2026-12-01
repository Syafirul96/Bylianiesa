import { SITE_COPY, TIKTOK_URL, WHATSAPP_URL } from "@/data/content";
import { PAYMENT_COPY, PAYMENT_QR_SLOTS } from "@/data/payment";
import { PRODUCTS } from "@/data/products";
import type { CmsContent } from "@/lib/cmsTypes";

/**
 * Canonical storefront baseline built from existing source data modules so
 * initial renders and resets preserve the original Bylianiesa website structure.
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
        ms: "Bylianiesa | Charm Comel, Keychain Custom & Bahan DIY Malaysia",
        en: "Bylianiesa | Cute Charms, Custom Keychains & DIY Supplies Malaysia",
      },
      siteDescription: {
        ms: "Beli charm resin comel, keychain custom nama, manik pastel, dan perkakasan DIY terus dari kedai dalam talian Bylianiesa dengan penghantaran seluruh Malaysia dan checkout Bayarcash.",
        en: "Shop cute resin charms, custom name keychains, pastel beads, and DIY hardware directly from Bylianiesa's Malaysian online store with Bayarcash checkout.",
      },
      ogImage: "/images/products/craft-atelier.jpg",
      ogImageAlt: {
        ms: "Meja studio kraf Bylianiesa bersama keychain siap pasang, charm resin pastel, dan perkakasan DIY",
        en: "Bylianiesa craft studio desk with finished keychains, pastel resin charms, and DIY hardware",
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
        image: "/images/products/craft-atelier.jpg",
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
