import { buildDefaultCmsContent } from "@/data/defaultCms";
import type { BilingualText, ProductCategory, ProductItem } from "@/data/products";
import type { PaymentChannelId, PaymentPurposeId, PaymentQrSlot } from "@/data/payment";
import type {
  CmsContactChannel,
  CmsContent,
  CmsHeroStage,
  CmsHighlightCard,
  CmsMaterialTab,
} from "@/lib/cmsTypes";

const VALID_CATEGORIES = new Set<ProductCategory>([
  "charms",
  "keychain",
  "diy-hardware",
  "custom",
]);

const VALID_CHANNELS = new Set<PaymentChannelId>(["maybank", "tng"]);
const VALID_PURPOSES = new Set<PaymentPurposeId>(["deposit", "pay-tepi", "live"]);

const ALLOWED_IMAGE_POSITIONS = new Set([
  "object-center",
  "object-top",
  "object-bottom",
  "object-left",
  "object-right",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Allows only safe https/http URLs or root-relative paths (blocking protocol-relative
 * //evil.com, javascript:, data:, vbscript:).
 */
export function isSafeLinkOrAssetUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//") && !/[\r\n\0]/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function readSafeString(
  val: unknown,
  fallback: string,
  opts?: { maxLen?: number; allowEmpty?: boolean }
): string {
  if (typeof val !== "string") return fallback;
  const maxLen = opts?.maxLen ?? 4000;
  const cleaned = val.replace(/\u0000/g, "").trim();
  if (!opts?.allowEmpty && cleaned.length === 0) return fallback;
  return cleaned.slice(0, maxLen);
}

function readSafeUrl(val: unknown, fallback: string): string {
  if (typeof val !== "string") return fallback;
  const trimmed = val.trim();
  return isSafeLinkOrAssetUrl(trimmed) ? trimmed : fallback;
}

function readBilingual(
  val: unknown,
  fallback: BilingualText,
  maxLen = 2000
): BilingualText {
  if (!isRecord(val)) return { ...fallback };
  return {
    ms: readSafeString(val.ms, fallback.ms, { maxLen }),
    en: readSafeString(val.en, fallback.en, { maxLen }),
  };
}

function readStringArray(
  val: unknown,
  fallback: string[],
  maxItems = 12,
  maxLen = 1000
): string[] {
  if (!Array.isArray(val)) return [...fallback];
  const cleaned = val
    .filter((item): item is string => typeof item === "string")
    .map((s) => s.replace(/\u0000/g, "").trim().slice(0, maxLen))
    .filter((s) => s.length > 0)
    .slice(0, maxItems);
  return cleaned.length > 0 ? cleaned : [...fallback];
}

function sanitizeId(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const normalized = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return normalized || fallback;
}

function sanitizeProduct(
  raw: unknown,
  fallbackIndex: number,
  defaults: CmsContent
): ProductItem | null {
  if (!isRecord(raw)) return null;
  const seed = defaults.products[fallbackIndex] ?? defaults.products[0];

  const category: ProductCategory =
    typeof raw.category === "string" &&
    VALID_CATEGORIES.has(raw.category as ProductCategory)
      ? (raw.category as ProductCategory)
      : seed.category;

  const id = sanitizeId(raw.id, `product-${fallbackIndex + 1}`);
  const image = readSafeUrl(raw.image, seed.image);
  const imageWidth =
    typeof raw.imageWidth === "number" &&
    Number.isFinite(raw.imageWidth) &&
    raw.imageWidth >= 100 &&
    raw.imageWidth <= 4096
      ? Math.round(raw.imageWidth)
      : 1200;
  const imageHeight =
    typeof raw.imageHeight === "number" &&
    Number.isFinite(raw.imageHeight) &&
    raw.imageHeight >= 100 &&
    raw.imageHeight <= 4096
      ? Math.round(raw.imageHeight)
      : 896;

  const imagePosition =
    typeof raw.imagePosition === "string" &&
    ALLOWED_IMAGE_POSITIONS.has(raw.imagePosition)
      ? raw.imagePosition
      : undefined;

  let launchTag: BilingualText | undefined;
  if (isRecord(raw.launchTag)) {
    const msTag = typeof raw.launchTag.ms === "string" ? raw.launchTag.ms.trim().slice(0, 80) : "";
    const enTag = typeof raw.launchTag.en === "string" ? raw.launchTag.en.trim().slice(0, 80) : "";
    if (msTag || enTag) {
      launchTag = {
        ms: msTag || enTag,
        en: enTag || msTag,
      };
    }
  }

  const rawDetails = isRecord(raw.details) ? raw.details : {};
  const rawSpecs = isRecord(raw.specs) ? raw.specs : {};

  return {
    id,
    category,
    featured: Boolean(raw.featured),
    ...(launchTag ? { launchTag } : {}),
    name: readBilingual(raw.name, seed.name, 180),
    price: readBilingual(raw.price, seed.price, 120),
    unit: readBilingual(raw.unit, seed.unit, 160),
    image,
    imageWidth,
    imageHeight,
    ...(imagePosition ? { imagePosition } : {}),
    imageAlt: readBilingual(raw.imageAlt, seed.imageAlt, 400),
    summary: readBilingual(raw.summary, seed.summary, 1200),
    details: {
      ms: readStringArray(rawDetails.ms, seed.details.ms, 10, 400),
      en: readStringArray(rawDetails.en, seed.details.en, 10, 400),
    },
    specs: {
      material: readBilingual(rawSpecs.material, seed.specs.material, 240),
      minimumOrder: readBilingual(
        rawSpecs.minimumOrder,
        seed.specs.minimumOrder,
        240
      ),
      suitableFor: readBilingual(
        rawSpecs.suitableFor,
        seed.specs.suitableFor,
        240
      ),
    },
  };
}

/**
 * Validates and merges any candidate CMS payload against the canonical baseline.
 * Preserves all structural invariants required by existing animations and routes.
 */
export function normalizeCmsContent(input: unknown): {
  ok: true;
  data: CmsContent;
} | {
  ok: false;
  error: string;
} {
  if (!isRecord(input)) {
    return { ok: false, error: "Payload kandungan mesti berbentuk objek JSON." };
  }

  const base = buildDefaultCmsContent();
  const rawLinks = isRecord(input.links) ? input.links : {};
  const rawSeo = isRecord(input.seo) ? input.seo : {};
  const rawSite = isRecord(input.siteCopy) ? input.siteCopy : {};
  const rawNav = isRecord(rawSite.nav) ? rawSite.nav : {};
  const rawHero = isRecord(rawSite.hero) ? rawSite.hero : {};
  const rawHighlights = isRecord(rawSite.highlights) ? rawSite.highlights : {};
  const rawStory = isRecord(rawSite.story) ? rawSite.story : {};
  const rawMaterials = isRecord(rawSite.materials) ? rawSite.materials : {};
  const rawClosing = isRecord(rawSite.closing) ? rawSite.closing : {};
  const rawProductsPage = isRecord(rawSite.productsPage) ? rawSite.productsPage : {};
  const rawContactPage = isRecord(rawSite.contactPage) ? rawSite.contactPage : {};
  const rawFooter = isRecord(rawSite.footer) ? rawSite.footer : {};
  const rawPayCopy = isRecord(input.paymentCopy) ? input.paymentCopy : {};

  // Links (strict URL check)
  for (const [key, fallback] of [
    ["tiktokUrl", base.links.tiktokUrl],
    ["whatsappUrl", base.links.whatsappUrl],
    ["heroVideoUrl", base.links.heroVideoUrl],
    ["heroPosterUrl", base.links.heroPosterUrl],
  ] as const) {
    const candidate = rawLinks[key];
    if (candidate !== undefined) {
      if (typeof candidate !== "string" || !isSafeLinkOrAssetUrl(candidate)) {
        return {
          ok: false,
          error: `Pautan ${key} tidak sah. Gunakan URL https:// atau laluan / yang sah.`,
        };
      }
      base.links[key] = candidate.trim();
    } else {
      base.links[key] = fallback;
    }
  }

  // SEO
  base.seo = {
    siteTitleDefault: readBilingual(rawSeo.siteTitleDefault, base.seo.siteTitleDefault, 180),
    siteDescription: readBilingual(rawSeo.siteDescription, base.seo.siteDescription, 400),
    ogImage: readSafeUrl(rawSeo.ogImage, base.seo.ogImage),
    ogImageAlt: readBilingual(rawSeo.ogImageAlt, base.seo.ogImageAlt, 300),
  };

  // Nav
  base.siteCopy.nav = {
    skipToContent: readBilingual(rawNav.skipToContent, base.siteCopy.nav.skipToContent, 120),
    home: readBilingual(rawNav.home, base.siteCopy.nav.home, 60),
    products: readBilingual(rawNav.products, base.siteCopy.nav.products, 60),
    payment: readBilingual(rawNav.payment, base.siteCopy.nav.payment, 60),
    contact: readBilingual(rawNav.contact, base.siteCopy.nav.contact, 60),
    primaryCta: readBilingual(rawNav.primaryCta, base.siteCopy.nav.primaryCta, 80),
    menuOpen: readBilingual(rawNav.menuOpen, base.siteCopy.nav.menuOpen, 40),
    menuClose: readBilingual(rawNav.menuClose, base.siteCopy.nav.menuClose, 40),
  };

  // Hero (preserve 3 scroll chapters for HeroVideoSequence)
  const rawStages = Array.isArray(rawHero.stages) ? rawHero.stages : [];
  const stages: CmsHeroStage[] = base.siteCopy.hero.stages.map((seedStage, idx) => {
    const item = rawStages[idx];
    if (!isRecord(item)) return seedStage;
    return {
      id: sanitizeId(item.id, seedStage.id),
      tag: readBilingual(item.tag, seedStage.tag, 80),
      title: readBilingual(item.title, seedStage.title, 220),
      body: readBilingual(item.body, seedStage.body, 500),
    };
  });

  base.siteCopy.hero = {
    kicker: readBilingual(rawHero.kicker, base.siteCopy.hero.kicker, 120),
    headline: readBilingual(rawHero.headline, base.siteCopy.hero.headline, 240),
    subheadline: readBilingual(rawHero.subheadline, base.siteCopy.hero.subheadline, 600),
    primaryCta: readBilingual(rawHero.primaryCta, base.siteCopy.hero.primaryCta, 80),
    secondaryCta: readBilingual(rawHero.secondaryCta, base.siteCopy.hero.secondaryCta, 80),
    scrollHint: readBilingual(rawHero.scrollHint, base.siteCopy.hero.scrollHint, 160),
    stages,
  };

  // Highlights (preserve 3 circular slides for HighlightsCarousel)
  const rawCards = Array.isArray(rawHighlights.cards) ? rawHighlights.cards : [];
  const cards: CmsHighlightCard[] = base.siteCopy.highlights.cards.map((seedCard, idx) => {
    const item = rawCards[idx];
    if (!isRecord(item)) return seedCard;
    const dur =
      typeof item.durationMs === "number" &&
      Number.isFinite(item.durationMs) &&
      item.durationMs >= 2000 &&
      item.durationMs <= 30000
        ? Math.round(item.durationMs)
        : seedCard.durationMs;

    return {
      id: sanitizeId(item.id, seedCard.id),
      href: readSafeUrl(item.href, seedCard.href),
      linkLabel: readBilingual(item.linkLabel, seedCard.linkLabel, 80),
      title: readBilingual(item.title, seedCard.title, 240),
      video: readSafeUrl(item.video, seedCard.video),
      poster: readSafeUrl(item.poster, seedCard.poster),
      durationMs: dur,
      mediaAlt: readBilingual(item.mediaAlt, seedCard.mediaAlt, 400),
    };
  });

  base.siteCopy.highlights = {
    heading: readBilingual(rawHighlights.heading, base.siteCopy.highlights.heading, 200),
    linkLabel: readBilingual(rawHighlights.linkLabel, base.siteCopy.highlights.linkLabel, 80),
    pauseLabel: readBilingual(rawHighlights.pauseLabel, base.siteCopy.highlights.pauseLabel, 120),
    playLabel: readBilingual(rawHighlights.playLabel, base.siteCopy.highlights.playLabel, 120),
    slideAriaPrefix: readBilingual(
      rawHighlights.slideAriaPrefix,
      base.siteCopy.highlights.slideAriaPrefix,
      80
    ),
    cards,
  };

  // Story
  const rawStoryParagraphs = isRecord(rawStory.paragraphs) ? rawStory.paragraphs : {};
  base.siteCopy.story = {
    kicker: readBilingual(rawStory.kicker, base.siteCopy.story.kicker, 120),
    heading: readBilingual(rawStory.heading, base.siteCopy.story.heading, 240),
    paragraphs: {
      ms: readStringArray(rawStoryParagraphs.ms, base.siteCopy.story.paragraphs.ms, 6, 1000),
      en: readStringArray(rawStoryParagraphs.en, base.siteCopy.story.paragraphs.en, 6, 1000),
    },
    image: readSafeUrl(rawStory.image, base.siteCopy.story.image),
    imageAlt: readBilingual(rawStory.imageAlt, base.siteCopy.story.imageAlt, 400),
    cta: readBilingual(rawStory.cta, base.siteCopy.story.cta, 80),
    secondaryCta: readBilingual(rawStory.secondaryCta, base.siteCopy.story.secondaryCta, 80),
  };

  // Materials tabs (1..6 tabs)
  const rawTabs = Array.isArray(rawMaterials.tabs) ? rawMaterials.tabs : [];
  const tabs: CmsMaterialTab[] =
    rawTabs.length > 0
      ? rawTabs
          .slice(0, 6)
          .map((item, idx) => {
            const seedTab =
              base.siteCopy.materials.tabs[idx] ?? base.siteCopy.materials.tabs[0];
            if (!isRecord(item)) return seedTab;
            const rawPts = isRecord(item.points) ? item.points : {};
            return {
              id: sanitizeId(item.id, `${seedTab.id}-${idx + 1}`),
              label: readBilingual(item.label, seedTab.label, 80),
              headline: readBilingual(item.headline, seedTab.headline, 240),
              body: readBilingual(item.body, seedTab.body, 800),
              points: {
                ms: readStringArray(rawPts.ms, seedTab.points.ms, 8, 300),
                en: readStringArray(rawPts.en, seedTab.points.en, 8, 300),
              },
              image: readSafeUrl(item.image, seedTab.image),
              imageAlt: readBilingual(item.imageAlt, seedTab.imageAlt, 400),
              cta: readBilingual(item.cta, seedTab.cta, 80),
              href: readSafeUrl(item.href, seedTab.href),
              secondaryCta: readBilingual(item.secondaryCta, seedTab.secondaryCta, 80),
              secondaryHref: readSafeUrl(item.secondaryHref, seedTab.secondaryHref),
            };
          })
      : base.siteCopy.materials.tabs;

  base.siteCopy.materials = {
    heading: readBilingual(rawMaterials.heading, base.siteCopy.materials.heading, 200),
    subtitle: readBilingual(rawMaterials.subtitle, base.siteCopy.materials.subtitle, 500),
    tabs,
  };

  // Closing
  base.siteCopy.closing = {
    kicker: readBilingual(rawClosing.kicker, base.siteCopy.closing.kicker, 120),
    heading: readBilingual(rawClosing.heading, base.siteCopy.closing.heading, 240),
    body: readBilingual(rawClosing.body, base.siteCopy.closing.body, 600),
    primaryCta: readBilingual(rawClosing.primaryCta, base.siteCopy.closing.primaryCta, 80),
    secondaryCta: readBilingual(rawClosing.secondaryCta, base.siteCopy.closing.secondaryCta, 80),
  };

  // Products page copy
  const rawCatMap = isRecord(rawProductsPage.categories) ? rawProductsPage.categories : {};
  const rawSpecsLabels = isRecord(rawProductsPage.specsLabels)
    ? rawProductsPage.specsLabels
    : {};
  const rawStates = isRecord(rawProductsPage.states) ? rawProductsPage.states : {};
  base.siteCopy.productsPage = {
    kicker: readBilingual(rawProductsPage.kicker, base.siteCopy.productsPage.kicker, 120),
    heading: readBilingual(rawProductsPage.heading, base.siteCopy.productsPage.heading, 220),
    intro: readBilingual(rawProductsPage.intro, base.siteCopy.productsPage.intro, 600),
    postageNote: readBilingual(
      rawProductsPage.postageNote,
      base.siteCopy.productsPage.postageNote,
      160
    ),
    searchLabel: readBilingual(
      rawProductsPage.searchLabel,
      base.siteCopy.productsPage.searchLabel,
      100
    ),
    searchPlaceholder: readBilingual(
      rawProductsPage.searchPlaceholder,
      base.siteCopy.productsPage.searchPlaceholder,
      140
    ),
    clearSearch: readBilingual(
      rawProductsPage.clearSearch,
      base.siteCopy.productsPage.clearSearch,
      80
    ),
    categories: {
      all: readBilingual(rawCatMap.all, base.siteCopy.productsPage.categories.all, 60),
      charms: readBilingual(rawCatMap.charms, base.siteCopy.productsPage.categories.charms, 60),
      keychain: readBilingual(
        rawCatMap.keychain,
        base.siteCopy.productsPage.categories.keychain,
        60
      ),
      "diy-hardware": readBilingual(
        rawCatMap["diy-hardware"],
        base.siteCopy.productsPage.categories["diy-hardware"],
        60
      ),
      custom: readBilingual(rawCatMap.custom, base.siteCopy.productsPage.categories.custom, 60),
    },
    resultsCount: readBilingual(
      rawProductsPage.resultsCount,
      base.siteCopy.productsPage.resultsCount,
      80
    ),
    inspectButton: readBilingual(
      rawProductsPage.inspectButton,
      base.siteCopy.productsPage.inspectButton,
      60
    ),
    buyLiveButton: readBilingual(
      rawProductsPage.buyLiveButton,
      base.siteCopy.productsPage.buyLiveButton,
      80
    ),
    closeModal: readBilingual(
      rawProductsPage.closeModal,
      base.siteCopy.productsPage.closeModal,
      60
    ),
    specsLabels: {
      material: readBilingual(
        rawSpecsLabels.material,
        base.siteCopy.productsPage.specsLabels.material,
        60
      ),
      minimumOrder: readBilingual(
        rawSpecsLabels.minimumOrder,
        base.siteCopy.productsPage.specsLabels.minimumOrder,
        60
      ),
      suitableFor: readBilingual(
        rawSpecsLabels.suitableFor,
        base.siteCopy.productsPage.specsLabels.suitableFor,
        60
      ),
    },
    states: {
      loading: readBilingual(rawStates.loading, base.siteCopy.productsPage.states.loading, 120),
      emptyTitle: readBilingual(
        rawStates.emptyTitle,
        base.siteCopy.productsPage.states.emptyTitle,
        160
      ),
      emptyBody: readBilingual(
        rawStates.emptyBody,
        base.siteCopy.productsPage.states.emptyBody,
        300
      ),
      emptyReset: readBilingual(
        rawStates.emptyReset,
        base.siteCopy.productsPage.states.emptyReset,
        80
      ),
      errorTitle: readBilingual(
        rawStates.errorTitle,
        base.siteCopy.productsPage.states.errorTitle,
        160
      ),
      errorBody: readBilingual(
        rawStates.errorBody,
        base.siteCopy.productsPage.states.errorBody,
        300
      ),
      errorRetry: readBilingual(
        rawStates.errorRetry,
        base.siteCopy.productsPage.states.errorRetry,
        80
      ),
    },
  };

  // Contact page copy
  const rawChannels = Array.isArray(rawContactPage.channels)
    ? rawContactPage.channels
    : [];
  const channels: CmsContactChannel[] =
    rawChannels.length > 0
      ? rawChannels.slice(0, 6).map((item, idx) => {
          const seedCh =
            base.siteCopy.contactPage.channels[idx] ??
            base.siteCopy.contactPage.channels[0];
          if (!isRecord(item)) return seedCh;
          const href =
            item.href === null || item.href === ""
              ? null
              : typeof item.href === "string" && isSafeLinkOrAssetUrl(item.href)
                ? item.href.trim()
                : seedCh.href;
          const actionLabel =
            href === null || item.actionLabel === null
              ? null
              : readBilingual(
                  item.actionLabel,
                  seedCh.actionLabel ?? { ms: "Buka", en: "Open" },
                  80
                );
          return {
            id: sanitizeId(item.id, `${seedCh.id}-${idx + 1}`),
            primary: Boolean(item.primary),
            label: readBilingual(item.label, seedCh.label, 80),
            value: readBilingual(item.value, seedCh.value, 120),
            note: readBilingual(item.note, seedCh.note, 400),
            href,
            actionLabel,
          };
        })
      : base.siteCopy.contactPage.channels;

  const rawForm = isRecord(rawContactPage.form) ? rawContactPage.form : {};
  const rawTopics = isRecord(rawForm.topics) ? rawForm.topics : {};
  const rawErrors = isRecord(rawForm.errors) ? rawForm.errors : {};

  base.siteCopy.contactPage = {
    kicker: readBilingual(rawContactPage.kicker, base.siteCopy.contactPage.kicker, 120),
    heading: readBilingual(rawContactPage.heading, base.siteCopy.contactPage.heading, 220),
    intro: readBilingual(rawContactPage.intro, base.siteCopy.contactPage.intro, 600),
    channelsHeading: readBilingual(
      rawContactPage.channelsHeading,
      base.siteCopy.contactPage.channelsHeading,
      120
    ),
    channels,
    form: {
      heading: readBilingual(rawForm.heading, base.siteCopy.contactPage.form.heading, 140),
      nameLabel: readBilingual(rawForm.nameLabel, base.siteCopy.contactPage.form.nameLabel, 80),
      namePlaceholder: readBilingual(
        rawForm.namePlaceholder,
        base.siteCopy.contactPage.form.namePlaceholder,
        120
      ),
      contactLabel: readBilingual(
        rawForm.contactLabel,
        base.siteCopy.contactPage.form.contactLabel,
        80
      ),
      contactPlaceholder: readBilingual(
        rawForm.contactPlaceholder,
        base.siteCopy.contactPage.form.contactPlaceholder,
        140
      ),
      topicLabel: readBilingual(rawForm.topicLabel, base.siteCopy.contactPage.form.topicLabel, 80),
      topics: {
        custom: readBilingual(rawTopics.custom, base.siteCopy.contactPage.form.topics.custom, 140),
        bulk: readBilingual(rawTopics.bulk, base.siteCopy.contactPage.form.topics.bulk, 140),
        diy: readBilingual(rawTopics.diy, base.siteCopy.contactPage.form.topics.diy, 140),
        other: readBilingual(rawTopics.other, base.siteCopy.contactPage.form.topics.other, 140),
      },
      productLabel: readBilingual(
        rawForm.productLabel,
        base.siteCopy.contactPage.form.productLabel,
        100
      ),
      productPlaceholder: readBilingual(
        rawForm.productPlaceholder,
        base.siteCopy.contactPage.form.productPlaceholder,
        140
      ),
      quantityLabel: readBilingual(
        rawForm.quantityLabel,
        base.siteCopy.contactPage.form.quantityLabel,
        100
      ),
      quantityPlaceholder: readBilingual(
        rawForm.quantityPlaceholder,
        base.siteCopy.contactPage.form.quantityPlaceholder,
        140
      ),
      messageLabel: readBilingual(
        rawForm.messageLabel,
        base.siteCopy.contactPage.form.messageLabel,
        140
      ),
      messagePlaceholder: readBilingual(
        rawForm.messagePlaceholder,
        base.siteCopy.contactPage.form.messagePlaceholder,
        240
      ),
      submitIdle: readBilingual(rawForm.submitIdle, base.siteCopy.contactPage.form.submitIdle, 80),
      submitBusy: readBilingual(rawForm.submitBusy, base.siteCopy.contactPage.form.submitBusy, 80),
      sendWhatsApp: readBilingual(
        rawForm.sendWhatsApp,
        base.siteCopy.contactPage.form.sendWhatsApp,
        80
      ),
      copyBrief: readBilingual(rawForm.copyBrief, base.siteCopy.contactPage.form.copyBrief, 80),
      copiedBrief: readBilingual(
        rawForm.copiedBrief,
        base.siteCopy.contactPage.form.copiedBrief,
        80
      ),
      copyFailed: readBilingual(rawForm.copyFailed, base.siteCopy.contactPage.form.copyFailed, 240),
      sendAnother: readBilingual(
        rawForm.sendAnother,
        base.siteCopy.contactPage.form.sendAnother,
        80
      ),
      successTitle: readBilingual(
        rawForm.successTitle,
        base.siteCopy.contactPage.form.successTitle,
        160
      ),
      successBody: readBilingual(
        rawForm.successBody,
        base.siteCopy.contactPage.form.successBody,
        400
      ),
      errors: {
        summaryPrefix: readBilingual(
          rawErrors.summaryPrefix,
          base.siteCopy.contactPage.form.errors.summaryPrefix,
          160
        ),
        nameRequired: readBilingual(
          rawErrors.nameRequired,
          base.siteCopy.contactPage.form.errors.nameRequired,
          200
        ),
        contactRequired: readBilingual(
          rawErrors.contactRequired,
          base.siteCopy.contactPage.form.errors.contactRequired,
          200
        ),
        messageRequired: readBilingual(
          rawErrors.messageRequired,
          base.siteCopy.contactPage.form.errors.messageRequired,
          200
        ),
      },
    },
  };

  // Footer
  base.siteCopy.footer = {
    tagline: readBilingual(rawFooter.tagline, base.siteCopy.footer.tagline, 400),
    pagesHeading: readBilingual(rawFooter.pagesHeading, base.siteCopy.footer.pagesHeading, 80),
    studioHeading: readBilingual(rawFooter.studioHeading, base.siteCopy.footer.studioHeading, 80),
    liveNote: readBilingual(rawFooter.liveNote, base.siteCopy.footer.liveNote, 80),
    whatsappNote: readBilingual(rawFooter.whatsappNote, base.siteCopy.footer.whatsappNote, 80),
    postageNote: readBilingual(rawFooter.postageNote, base.siteCopy.footer.postageNote, 120),
    copyright: readBilingual(rawFooter.copyright, base.siteCopy.footer.copyright, 160),
  };

  // Products
  if (Array.isArray(input.products)) {
    if (input.products.length > 80) {
      return { ok: false, error: "Maksimum 80 produk dibenarkan." };
    }
    const sanitizedProducts: ProductItem[] = [];
    const seenIds = new Set<string>();
    for (let i = 0; i < input.products.length; i += 1) {
      const p = sanitizeProduct(input.products[i], i, base);
      if (p) {
        let uniqueId = p.id;
        let suffix = 2;
        while (seenIds.has(uniqueId)) {
          uniqueId = `${p.id}-${suffix}`;
          suffix += 1;
        }
        seenIds.add(uniqueId);
        sanitizedProducts.push({ ...p, id: uniqueId });
      }
    }
    base.products = sanitizedProducts;
  }

  // Payment QR slots
  if (Array.isArray(input.paymentQrSlots)) {
    const rawSlots = input.paymentQrSlots as unknown[];
    const slots: PaymentQrSlot[] = base.paymentQrSlots.map((seedSlot, idx) => {
      const item = rawSlots[idx];
      if (!isRecord(item)) return seedSlot;
      const slotId =
        typeof item.id === "string" && VALID_CHANNELS.has(item.id as PaymentChannelId)
          ? (item.id as PaymentChannelId)
          : seedSlot.id;

      const qrImage =
        item.qrImage === null || item.qrImage === ""
          ? null
          : typeof item.qrImage === "string" && isSafeLinkOrAssetUrl(item.qrImage)
            ? item.qrImage.trim()
            : seedSlot.qrImage;

      const accountHolder =
        item.accountHolder === null || item.accountHolder === ""
          ? null
          : readSafeString(item.accountHolder, seedSlot.accountHolder ?? "", {
              maxLen: 120,
              allowEmpty: true,
            }) || null;

      const accountNumber =
        item.accountNumber === null || item.accountNumber === ""
          ? null
          : readSafeString(item.accountNumber, seedSlot.accountNumber ?? "", {
              maxLen: 60,
              allowEmpty: true,
            }) || null;

      const channelDetail =
        item.channelDetail === null
          ? null
          : isRecord(item.channelDetail)
            ? readBilingual(
                item.channelDetail,
                seedSlot.channelDetail ?? { ms: "DuitNow QR", en: "DuitNow QR" },
                120
              )
            : seedSlot.channelDetail;

      return {
        ...seedSlot,
        id: slotId,
        slotTag: readBilingual(item.slotTag, seedSlot.slotTag, 60),
        name: readBilingual(item.name, seedSlot.name, 100),
        methodNote: readBilingual(item.methodNote, seedSlot.methodNote, 200),
        qrImage,
        downloadFilename: sanitizeId(
          typeof item.downloadFilename === "string"
            ? item.downloadFilename.replace(/\.[^.]+$/, "")
            : "",
          seedSlot.downloadFilename.replace(/\.[^.]+$/, "")
        ) + ".jpg",
        qrWidth:
          typeof item.qrWidth === "number" &&
          Number.isFinite(item.qrWidth) &&
          item.qrWidth >= 100 &&
          item.qrWidth <= 4096
            ? Math.round(item.qrWidth)
            : seedSlot.qrWidth,
        qrHeight:
          typeof item.qrHeight === "number" &&
          Number.isFinite(item.qrHeight) &&
          item.qrHeight >= 100 &&
          item.qrHeight <= 4096
            ? Math.round(item.qrHeight)
            : seedSlot.qrHeight,
        qrAlt: readBilingual(item.qrAlt, seedSlot.qrAlt, 400),
        accountHolder,
        accountNumber,
        channelDetail,
        unavailableTitle: readBilingual(item.unavailableTitle, seedSlot.unavailableTitle, 100),
        unavailableBody: readBilingual(item.unavailableBody, seedSlot.unavailableBody, 400),
        requestQrLabel: readBilingual(item.requestQrLabel, seedSlot.requestQrLabel, 100),
        requestQrMessage: readBilingual(item.requestQrMessage, seedSlot.requestQrMessage, 300),
      };
    });
    base.paymentQrSlots = slots;
  }

  // Payment Copy
  const rawPurposes = Array.isArray(rawPayCopy.purposes) ? rawPayCopy.purposes : [];
  const rawReceipt = isRecord(rawPayCopy.receiptSection) ? rawPayCopy.receiptSection : {};
  const rawChecklist = isRecord(rawReceipt.checklist) ? rawReceipt.checklist : {};

  base.paymentCopy = {
    kicker: readBilingual(rawPayCopy.kicker, base.paymentCopy.kicker, 120),
    heading: readBilingual(rawPayCopy.heading, base.paymentCopy.heading, 220),
    scopeNoticeTitle: readBilingual(
      rawPayCopy.scopeNoticeTitle,
      base.paymentCopy.scopeNoticeTitle,
      140
    ),
    scopeNoticeBody: readBilingual(
      rawPayCopy.scopeNoticeBody,
      base.paymentCopy.scopeNoticeBody,
      500
    ),
    shopInsteadCta: readBilingual(
      rawPayCopy.shopInsteadCta,
      base.paymentCopy.shopInsteadCta,
      120
    ),
    purposes: base.paymentCopy.purposes.map((seedPurpose, idx) => {
      const item = rawPurposes[idx];
      if (!isRecord(item)) return seedPurpose;
      const pid =
        typeof item.id === "string" && VALID_PURPOSES.has(item.id as PaymentPurposeId)
          ? (item.id as PaymentPurposeId)
          : seedPurpose.id;
      return {
        id: pid,
        title: readBilingual(item.title, seedPurpose.title, 80),
        description: readBilingual(item.description, seedPurpose.description, 320),
      };
    }),
    slotsHeading: readBilingual(rawPayCopy.slotsHeading, base.paymentCopy.slotsHeading, 180),
    slotsIntro: readBilingual(rawPayCopy.slotsIntro, base.paymentCopy.slotsIntro, 400),
    mobileScanTip: readBilingual(rawPayCopy.mobileScanTip, base.paymentCopy.mobileScanTip, 400),
    accountHolderLabel: readBilingual(
      rawPayCopy.accountHolderLabel,
      base.paymentCopy.accountHolderLabel,
      80
    ),
    accountNumberLabel: readBilingual(
      rawPayCopy.accountNumberLabel,
      base.paymentCopy.accountNumberLabel,
      80
    ),
    channelDetailLabel: readBilingual(
      rawPayCopy.channelDetailLabel,
      base.paymentCopy.channelDetailLabel,
      80
    ),
    copyAccountButton: readBilingual(
      rawPayCopy.copyAccountButton,
      base.paymentCopy.copyAccountButton,
      40
    ),
    copiedAccountButton: readBilingual(
      rawPayCopy.copiedAccountButton,
      base.paymentCopy.copiedAccountButton,
      40
    ),
    accountCopiedAnnouncement: readBilingual(
      rawPayCopy.accountCopiedAnnouncement,
      base.paymentCopy.accountCopiedAnnouncement,
      100
    ),
    accountCopyFailed: readBilingual(
      rawPayCopy.accountCopyFailed,
      base.paymentCopy.accountCopyFailed,
      180
    ),
    zoomQrButton: readBilingual(rawPayCopy.zoomQrButton, base.paymentCopy.zoomQrButton, 60),
    downloadQrButton: readBilingual(
      rawPayCopy.downloadQrButton,
      base.paymentCopy.downloadQrButton,
      60
    ),
    closeModal: readBilingual(rawPayCopy.closeModal, base.paymentCopy.closeModal, 60),
    sendReceiptShort: readBilingual(
      rawPayCopy.sendReceiptShort,
      base.paymentCopy.sendReceiptShort,
      80
    ),
    receiptSection: {
      kicker: readBilingual(
        rawReceipt.kicker,
        base.paymentCopy.receiptSection.kicker,
        100
      ),
      heading: readBilingual(
        rawReceipt.heading,
        base.paymentCopy.receiptSection.heading,
        220
      ),
      intro: readBilingual(
        rawReceipt.intro,
        base.paymentCopy.receiptSection.intro,
        400
      ),
      checklist: {
        ms: readStringArray(
          rawChecklist.ms,
          base.paymentCopy.receiptSection.checklist.ms,
          8,
          240
        ),
        en: readStringArray(
          rawChecklist.en,
          base.paymentCopy.receiptSection.checklist.en,
          8,
          240
        ),
      },
      contactCrossLink: readBilingual(
        rawReceipt.contactCrossLink,
        base.paymentCopy.receiptSection.contactCrossLink,
        120
      ),
      helperHeading: readBilingual(
        rawReceipt.helperHeading,
        base.paymentCopy.receiptSection.helperHeading,
        140
      ),
      purposeLabel: readBilingual(
        rawReceipt.purposeLabel,
        base.paymentCopy.receiptSection.purposeLabel,
        80
      ),
      channelLabel: readBilingual(
        rawReceipt.channelLabel,
        base.paymentCopy.receiptSection.channelLabel,
        80
      ),
      nameLabel: readBilingual(
        rawReceipt.nameLabel,
        base.paymentCopy.receiptSection.nameLabel,
        100
      ),
      namePlaceholder: readBilingual(
        rawReceipt.namePlaceholder,
        base.paymentCopy.receiptSection.namePlaceholder,
        120
      ),
      amountLabel: readBilingual(
        rawReceipt.amountLabel,
        base.paymentCopy.receiptSection.amountLabel,
        100
      ),
      amountPlaceholder: readBilingual(
        rawReceipt.amountPlaceholder,
        base.paymentCopy.receiptSection.amountPlaceholder,
        80
      ),
      sendWhatsAppCta: readBilingual(
        rawReceipt.sendWhatsAppCta,
        base.paymentCopy.receiptSection.sendWhatsAppCta,
        80
      ),
      copyNoteCta: readBilingual(
        rawReceipt.copyNoteCta,
        base.paymentCopy.receiptSection.copyNoteCta,
        80
      ),
      copiedNoteCta: readBilingual(
        rawReceipt.copiedNoteCta,
        base.paymentCopy.receiptSection.copiedNoteCta,
        80
      ),
      copyFailed: readBilingual(
        rawReceipt.copyFailed,
        base.paymentCopy.receiptSection.copyFailed,
        240
      ),
    },
  };

  base.updatedAt =
    typeof input.updatedAt === "string" ? input.updatedAt : new Date().toISOString();

  return { ok: true, data: base };
}
