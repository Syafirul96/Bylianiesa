import type { BilingualText, ProductCategory, ProductItem } from "@/data/products";
import type { PaymentPurposeId, PaymentQrSlot } from "@/data/payment";

export interface CmsLinks {
  tiktokUrl: string;
  whatsappUrl: string;
  heroVideoUrl: string;
  heroPosterUrl: string;
}

export interface CmsSeoSettings {
  siteTitleDefault: BilingualText;
  siteDescription: BilingualText;
  ogImage: string;
  ogImageAlt: BilingualText;
}

export interface CmsHeroStage {
  id: string;
  tag: BilingualText;
  title: BilingualText;
  body: BilingualText;
}

export interface CmsHighlightCard {
  id: string;
  href: string;
  linkLabel: BilingualText;
  title: BilingualText;
  video: string;
  poster: string;
  durationMs: number;
  mediaAlt: BilingualText;
}

export interface CmsMaterialTab {
  id: string;
  label: BilingualText;
  headline: BilingualText;
  body: BilingualText;
  points: {
    ms: string[];
    en: string[];
  };
  image: string;
  imageAlt: BilingualText;
  cta: BilingualText;
  href: string;
  secondaryCta: BilingualText;
  secondaryHref: string;
}

export interface CmsContactChannel {
  id: string;
  primary: boolean;
  label: BilingualText;
  value: BilingualText;
  note: BilingualText;
  href: string | null;
  actionLabel: BilingualText | null;
}

export interface CmsSiteCopy {
  nav: {
    skipToContent: BilingualText;
    home: BilingualText;
    products: BilingualText;
    payment: BilingualText;
    contact: BilingualText;
    primaryCta: BilingualText;
    menuOpen: BilingualText;
    menuClose: BilingualText;
  };
  hero: {
    kicker: BilingualText;
    headline: BilingualText;
    subheadline: BilingualText;
    primaryCta: BilingualText;
    secondaryCta: BilingualText;
    scrollHint: BilingualText;
    stages: CmsHeroStage[];
  };
  highlights: {
    heading: BilingualText;
    linkLabel: BilingualText;
    pauseLabel: BilingualText;
    playLabel: BilingualText;
    slideAriaPrefix: BilingualText;
    cards: CmsHighlightCard[];
  };
  story: {
    kicker: BilingualText;
    heading: BilingualText;
    paragraphs: {
      ms: string[];
      en: string[];
    };
    image: string;
    imageAlt: BilingualText;
    cta: BilingualText;
    secondaryCta: BilingualText;
  };
  materials: {
    heading: BilingualText;
    subtitle: BilingualText;
    tabs: CmsMaterialTab[];
  };
  closing: {
    kicker: BilingualText;
    heading: BilingualText;
    body: BilingualText;
    primaryCta: BilingualText;
    secondaryCta: BilingualText;
  };
  productsPage: {
    kicker: BilingualText;
    heading: BilingualText;
    intro: BilingualText;
    postageNote: BilingualText;
    searchLabel: BilingualText;
    searchPlaceholder: BilingualText;
    clearSearch: BilingualText;
    categories: Record<"all" | ProductCategory, BilingualText>;
    resultsCount: BilingualText;
    inspectButton: BilingualText;
    buyLiveButton: BilingualText;
    closeModal: BilingualText;
    specsLabels: {
      material: BilingualText;
      minimumOrder: BilingualText;
      suitableFor: BilingualText;
    };
    states: {
      loading: BilingualText;
      emptyTitle: BilingualText;
      emptyBody: BilingualText;
      emptyReset: BilingualText;
      errorTitle: BilingualText;
      errorBody: BilingualText;
      errorRetry: BilingualText;
    };
  };
  contactPage: {
    kicker: BilingualText;
    heading: BilingualText;
    intro: BilingualText;
    channelsHeading: BilingualText;
    channels: CmsContactChannel[];
    form: {
      heading: BilingualText;
      nameLabel: BilingualText;
      namePlaceholder: BilingualText;
      contactLabel: BilingualText;
      contactPlaceholder: BilingualText;
      topicLabel: BilingualText;
      topics: Record<"custom" | "bulk" | "diy" | "other", BilingualText>;
      productLabel: BilingualText;
      productPlaceholder: BilingualText;
      quantityLabel: BilingualText;
      quantityPlaceholder: BilingualText;
      messageLabel: BilingualText;
      messagePlaceholder: BilingualText;
      submitIdle: BilingualText;
      submitBusy: BilingualText;
      sendWhatsApp: BilingualText;
      copyBrief: BilingualText;
      copiedBrief: BilingualText;
      copyFailed: BilingualText;
      sendAnother: BilingualText;
      successTitle: BilingualText;
      successBody: BilingualText;
      errors: {
        summaryPrefix: BilingualText;
        nameRequired: BilingualText;
        contactRequired: BilingualText;
        messageRequired: BilingualText;
      };
    };
  };
  footer: {
    tagline: BilingualText;
    pagesHeading: BilingualText;
    studioHeading: BilingualText;
    liveNote: BilingualText;
    whatsappNote: BilingualText;
    postageNote: BilingualText;
    copyright: BilingualText;
  };
}

export interface CmsPaymentCopy {
  kicker: BilingualText;
  heading: BilingualText;
  scopeNoticeTitle: BilingualText;
  scopeNoticeBody: BilingualText;
  shopInsteadCta: BilingualText;
  purposes: Array<{
    id: PaymentPurposeId;
    title: BilingualText;
    description: BilingualText;
  }>;
  slotsHeading: BilingualText;
  slotsIntro: BilingualText;
  mobileScanTip: BilingualText;
  accountHolderLabel: BilingualText;
  accountNumberLabel: BilingualText;
  channelDetailLabel: BilingualText;
  copyAccountButton: BilingualText;
  copiedAccountButton: BilingualText;
  accountCopiedAnnouncement: BilingualText;
  accountCopyFailed: BilingualText;
  zoomQrButton: BilingualText;
  downloadQrButton: BilingualText;
  closeModal: BilingualText;
  sendReceiptShort: BilingualText;
  receiptSection: {
    kicker: BilingualText;
    heading: BilingualText;
    intro: BilingualText;
    checklist: {
      ms: string[];
      en: string[];
    };
    contactCrossLink: BilingualText;
    helperHeading: BilingualText;
    purposeLabel: BilingualText;
    channelLabel: BilingualText;
    nameLabel: BilingualText;
    namePlaceholder: BilingualText;
    amountLabel: BilingualText;
    amountPlaceholder: BilingualText;
    sendWhatsAppCta: BilingualText;
    copyNoteCta: BilingualText;
    copiedNoteCta: BilingualText;
    copyFailed: BilingualText;
  };
}

export interface CmsContent {
  version: number;
  updatedAt: string | null;
  links: CmsLinks;
  seo: CmsSeoSettings;
  siteCopy: CmsSiteCopy;
  products: ProductItem[];
  paymentQrSlots: PaymentQrSlot[];
  paymentCopy: CmsPaymentCopy;
}

export type CmsStorageBackend =
  | "neon+kv"
  | "neon"
  | "kv"
  | "local-file"
  | "read-only";

export interface StorageProviderHealth {
  configured: boolean;
  connected: boolean;
  writable: boolean;
  role: "primary" | "cache" | "unused";
  source?: string;
  host?: string;
  latencyMs?: number;
  hasCustomData: boolean;
  updatedAt: string | null;
  error?: string;
}

export interface CmsStorageStatus {
  backend: CmsStorageBackend;
  writable: boolean;
  updatedAt: string | null;
  hasCustomSavedData: boolean;
  connectionError?: string;
  syncWarning?: string;
  inSync?: boolean;
  neon: StorageProviderHealth;
  upstash: StorageProviderHealth;
}
