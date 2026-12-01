import { buildDefaultCmsContent } from "@/data/defaultCms";
import type { BilingualText } from "@/data/products";
import type { PaymentChannelId, PaymentPurposeId, PaymentQrSlot } from "@/data/payment";
import type {
  CmsContactChannel,
  CmsContent,
  CmsHeroStage,
  CmsHighlightCard,
  CmsMaterialTab,
} from "@/lib/cmsTypes";
import {
  sanitizeProductTikTokCopy,
  validateStructuredProductCatalog,
} from "@/lib/productEngine";

import {
  isAllowedTikTokUrl,
  isAllowedWhatsAppUrl,
  redactCmsForPublicPayload,
  scrubTikTokHandleBilingual,
} from "@/lib/publicCmsSanitizer";
export { isAllowedTikTokUrl, isAllowedWhatsAppUrl };

const VALID_CHANNELS = new Set<PaymentChannelId>(["maybank", "tng"]);
const VALID_PURPOSES = new Set<PaymentPurposeId>(["deposit", "pay-tepi", "live"]);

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

function validateRequiredUrl(
  val: unknown,
  fallback: string,
  fieldLabel: string
): { ok: true; value: string } | { ok: false; error: string } {
  if (val === undefined) {
    return { ok: true, value: fallback };
  }
  if (typeof val !== "string" || !isSafeLinkOrAssetUrl(val)) {
    return {
      ok: false,
      error: `Invalid link or asset path for "${fieldLabel}". Use a /... path or a valid https:// URL.`,
    };
  }
  return { ok: true, value: val.trim() };
}

function validateOptionalUrl(
  val: unknown,
  fallback: string | null,
  fieldLabel: string
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (val === undefined) {
    return { ok: true, value: fallback };
  }
  if (val === null) {
    return { ok: true, value: null };
  }
  if (typeof val !== "string") {
    return {
      ok: false,
      error: `Invalid link for "${fieldLabel}".`,
    };
  }
  const trimmed = val.trim();
  if (trimmed === "") {
    return { ok: true, value: null };
  }
  if (!isSafeLinkOrAssetUrl(trimmed)) {
    return {
      ok: false,
      error: `Invalid link or asset path for "${fieldLabel}". Use a /... path or a valid https:// URL.`,
    };
  }
  return { ok: true, value: trimmed };
}

function getMediaExtensionFromUrl(url: string | null): ".jpg" | ".png" | ".webp" {
  if (!url) return ".jpg";
  const clean = url.split("?")[0]?.split("#")[0]?.toLowerCase() ?? "";
  if (clean.endsWith(".png")) return ".png";
  if (clean.endsWith(".webp")) return ".webp";
  return ".jpg";
}

function readBilingual(
  val: unknown,
  fallback: BilingualText,
  maxLen = 2000
): BilingualText {
  if (!isRecord(val)) return { ...fallback };
  const rawMs =
    typeof val.ms === "string" ? val.ms.replace(/\u0000/g, "").trim() : "";
  const rawEn =
    typeof val.en === "string" ? val.en.replace(/\u0000/g, "").trim() : "";

  if (!rawMs && !rawEn) {
    return { ...fallback };
  }
  return {
    ms: (rawMs || rawEn).slice(0, maxLen),
    en: (rawEn || rawMs).slice(0, maxLen),
  };
}

function cleanStringArray(
  val: unknown,
  maxItems = 12,
  maxLen = 1000
): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === "string")
    .map((s) => s.replace(/\u0000/g, "").trim().slice(0, maxLen))
    .filter((s) => s.length > 0)
    .slice(0, maxItems);
}

function readBilingualStringArray(
  val: unknown,
  fallback: { ms: string[]; en: string[] },
  maxItems = 12,
  maxLen = 1000
): { ms: string[]; en: string[] } {
  if (!isRecord(val)) {
    return { ms: [...fallback.ms], en: [...fallback.en] };
  }
  const en = cleanStringArray(val.en, maxItems, maxLen);
  const ms = cleanStringArray(val.ms, maxItems, maxLen);
  if (en.length === 0 && ms.length === 0) {
    return { ms: [...fallback.ms], en: [...fallback.en] };
  }
  return {
    en: en.length > 0 ? en : [...ms],
    ms: ms.length > 0 ? ms : [...en],
  };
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
    return { ok: false, error: "Content payload must be a JSON object." };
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

  // Links (strict URL & host allowlist check)
  if (rawLinks.tiktokUrl !== undefined) {
    if (typeof rawLinks.tiktokUrl !== "string") {
      return {
        ok: false,
        error: "Invalid tiktokUrl link. Use an https://www.tiktok.com/... URL or leave blank.",
      };
    }
    const trimmedTikTok = rawLinks.tiktokUrl.trim();
    if (trimmedTikTok !== "" && !isAllowedTikTokUrl(trimmedTikTok)) {
      return {
        ok: false,
        error: "Invalid tiktokUrl link. Use an https://www.tiktok.com/... URL or leave blank.",
      };
    }
    base.links.tiktokUrl = trimmedTikTok;
  }

  if (rawLinks.whatsappUrl !== undefined) {
    if (
      typeof rawLinks.whatsappUrl !== "string" ||
      !isAllowedWhatsAppUrl(rawLinks.whatsappUrl)
    ) {
      return {
        ok: false,
        error: "Invalid whatsappUrl link. Use a valid https://wa.me/... URL.",
      };
    }
    base.links.whatsappUrl = rawLinks.whatsappUrl.trim();
  }

  for (const [key, fallback] of [
    ["heroVideoUrl", base.links.heroVideoUrl],
    ["heroPosterUrl", base.links.heroPosterUrl],
  ] as const) {
    const candidate = rawLinks[key];
    if (candidate !== undefined) {
      if (typeof candidate !== "string" || !isSafeLinkOrAssetUrl(candidate)) {
        return {
          ok: false,
          error: `Invalid ${key} link. Use a valid https:// URL or /... path.`,
        };
      }
      base.links[key] = candidate.trim();
    } else {
      base.links[key] = fallback;
    }
  }

  // SEO
  const ogImageCheck = validateRequiredUrl(
    rawSeo.ogImage,
    base.seo.ogImage,
    "SEO OpenGraph image"
  );
  if (!ogImageCheck.ok) return ogImageCheck;

  base.seo = {
    siteTitleDefault: readBilingual(rawSeo.siteTitleDefault, base.seo.siteTitleDefault, 180),
    siteDescription: readBilingual(rawSeo.siteDescription, base.seo.siteDescription, 400),
    ogImage: ogImageCheck.value,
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
  const cards: CmsHighlightCard[] = [];
  for (let idx = 0; idx < base.siteCopy.highlights.cards.length; idx += 1) {
    const seedCard = base.siteCopy.highlights.cards[idx];
    const item = rawCards[idx];
    if (!isRecord(item)) {
      cards.push(seedCard);
      continue;
    }
    const hrefCheck = validateRequiredUrl(
      item.href,
      seedCard.href,
      `Highlight card #${idx + 1} link`
    );
    if (!hrefCheck.ok) return hrefCheck;
    const videoCheck = validateRequiredUrl(
      item.video,
      seedCard.video,
      `Highlight card #${idx + 1} video`
    );
    if (!videoCheck.ok) return videoCheck;
    const posterCheck = validateRequiredUrl(
      item.poster,
      seedCard.poster,
      `Highlight card #${idx + 1} poster`
    );
    if (!posterCheck.ok) return posterCheck;

    const dur =
      typeof item.durationMs === "number" &&
      Number.isFinite(item.durationMs) &&
      item.durationMs >= 2000 &&
      item.durationMs <= 30000
        ? Math.round(item.durationMs)
        : seedCard.durationMs;

    cards.push({
      id: sanitizeId(item.id, seedCard.id),
      href: hrefCheck.value,
      linkLabel: readBilingual(item.linkLabel, seedCard.linkLabel, 80),
      title: readBilingual(item.title, seedCard.title, 240),
      video: videoCheck.value,
      poster: posterCheck.value,
      durationMs: dur,
      mediaAlt: readBilingual(item.mediaAlt, seedCard.mediaAlt, 400),
    });
  }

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
  const storyImageCheck = validateRequiredUrl(
    rawStory.image,
    base.siteCopy.story.image,
    "Studio table image"
  );
  if (!storyImageCheck.ok) return storyImageCheck;

  base.siteCopy.story = {
    kicker: readBilingual(rawStory.kicker, base.siteCopy.story.kicker, 120),
    heading: readBilingual(rawStory.heading, base.siteCopy.story.heading, 240),
    paragraphs: readBilingualStringArray(
      rawStoryParagraphs,
      base.siteCopy.story.paragraphs,
      6,
      1000
    ),
    image: storyImageCheck.value,
    imageAlt: readBilingual(rawStory.imageAlt, base.siteCopy.story.imageAlt, 400),
    cta: readBilingual(rawStory.cta, base.siteCopy.story.cta, 80),
    secondaryCta: readBilingual(rawStory.secondaryCta, base.siteCopy.story.secondaryCta, 80),
  };

  // Materials tabs (1..6 tabs)
  const rawTabs = Array.isArray(rawMaterials.tabs) ? rawMaterials.tabs : [];
  const tabs: CmsMaterialTab[] = [];
  if (rawTabs.length > 0) {
    const slicedTabs = rawTabs.slice(0, 6);
    for (let idx = 0; idx < slicedTabs.length; idx += 1) {
      const item = slicedTabs[idx];
      const seedTab =
        base.siteCopy.materials.tabs[idx] ?? base.siteCopy.materials.tabs[0];
      if (!isRecord(item)) {
        tabs.push(seedTab);
        continue;
      }
      const tabImgCheck = validateRequiredUrl(
        item.image,
        seedTab.image,
        `Material tab #${idx + 1} image`
      );
      if (!tabImgCheck.ok) return tabImgCheck;
      const tabHrefCheck = validateRequiredUrl(
        item.href,
        seedTab.href,
        `Material tab #${idx + 1} primary URL`
      );
      if (!tabHrefCheck.ok) return tabHrefCheck;
      const tabSecHrefCheck = validateRequiredUrl(
        item.secondaryHref,
        seedTab.secondaryHref,
        `Material tab #${idx + 1} secondary URL`
      );
      if (!tabSecHrefCheck.ok) return tabSecHrefCheck;

      const rawPts = isRecord(item.points) ? item.points : {};
      tabs.push({
        id: sanitizeId(item.id, `${seedTab.id}-${idx + 1}`),
        label: readBilingual(item.label, seedTab.label, 80),
        headline: readBilingual(item.headline, seedTab.headline, 240),
        body: readBilingual(item.body, seedTab.body, 800),
        points: readBilingualStringArray(rawPts, seedTab.points, 8, 300),
        image: tabImgCheck.value,
        imageAlt: readBilingual(item.imageAlt, seedTab.imageAlt, 400),
        cta: readBilingual(item.cta, seedTab.cta, 80),
        href: tabHrefCheck.value,
        secondaryCta: readBilingual(item.secondaryCta, seedTab.secondaryCta, 80),
        secondaryHref: tabSecHrefCheck.value,
      });
    }
  } else {
    tabs.push(...base.siteCopy.materials.tabs);
  }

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
  const channels: CmsContactChannel[] = [];
  if (rawChannels.length > 0) {
    const slicedChannels = rawChannels.slice(0, 6);
    for (let idx = 0; idx < slicedChannels.length; idx += 1) {
      const item = slicedChannels[idx];
      const seedCh =
        base.siteCopy.contactPage.channels[idx] ??
        base.siteCopy.contactPage.channels[0];
      if (!isRecord(item)) {
        channels.push(seedCh);
        continue;
      }
      const chHrefCheck = validateOptionalUrl(
        item.href,
        seedCh.href,
        `Contact channel #${idx + 1} link`
      );
      if (!chHrefCheck.ok) return chHrefCheck;
      const href = chHrefCheck.value;
      const actionLabel =
        href === null || item.actionLabel === null
          ? null
          : readBilingual(
              item.actionLabel,
              seedCh.actionLabel ?? { ms: "Buka Pautan", en: "Open Link" },
              80
            );
      channels.push({
        id: sanitizeId(item.id, `${seedCh.id}-${idx + 1}`),
        primary: Boolean(item.primary),
        label: readBilingual(item.label, seedCh.label, 80),
        value: readBilingual(item.value, seedCh.value, 120),
        note: readBilingual(item.note, seedCh.note, 400),
        href,
        actionLabel,
      });
    }
  } else {
    channels.push(...base.siteCopy.contactPage.channels);
  }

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

  // Products (strict server-side structured catalog validation)
  if (input.products !== undefined) {
    const validatedProducts = validateStructuredProductCatalog(
      input.products,
      base.products
    );
    if (!validatedProducts.ok) {
      return validatedProducts;
    }
    base.products = validatedProducts.products;
  }

  // Payment QR slots
  if (Array.isArray(input.paymentQrSlots)) {
    const rawSlots = input.paymentQrSlots as unknown[];
    const slots: PaymentQrSlot[] = [];
    for (let idx = 0; idx < base.paymentQrSlots.length; idx += 1) {
      const seedSlot = base.paymentQrSlots[idx];
      const item = rawSlots[idx];
      if (!isRecord(item)) {
        slots.push(seedSlot);
        continue;
      }
      const slotId =
        typeof item.id === "string" && VALID_CHANNELS.has(item.id as PaymentChannelId)
          ? (item.id as PaymentChannelId)
          : seedSlot.id;

      const qrCheck = validateOptionalUrl(
        item.qrImage,
        seedSlot.qrImage,
        `${slotId.toUpperCase()} QR image`
      );
      if (!qrCheck.ok) return qrCheck;
      const qrImage = qrCheck.value;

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

      slots.push({
        ...seedSlot,
        id: slotId,
        slotTag: readBilingual(item.slotTag, seedSlot.slotTag, 60),
        name: readBilingual(item.name, seedSlot.name, 100),
        methodNote: readBilingual(item.methodNote, seedSlot.methodNote, 200),
        qrImage,
        downloadFilename:
          sanitizeId(
            typeof item.downloadFilename === "string"
              ? item.downloadFilename.replace(/\.[^.]+$/, "")
              : "",
            seedSlot.downloadFilename.replace(/\.[^.]+$/, "")
          ) + getMediaExtensionFromUrl(qrImage),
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
      });
    }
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
      checklist: readBilingualStringArray(
        rawChecklist,
        base.paymentCopy.receiptSection.checklist,
        8,
        240
      ),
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

  return { ok: true, data: sanitizeNonContactTikTokContent(base) };
}

const LEGACY_TIKTOK_TEXT_RE = /tiktok/i;
const LEGACY_TIKTOK_ASSET_RE = /tiktok-live-studio/i;

function scrubLegacyText(value: string, fallback: string): string {
  return LEGACY_TIKTOK_TEXT_RE.test(value) ? fallback : value;
}

function scrubLegacyBilingual(
  value: BilingualText,
  fallback: BilingualText
): BilingualText {
  return {
    ms: scrubLegacyText(value.ms, fallback.ms),
    en: scrubLegacyText(value.en, fallback.en),
  };
}

function scrubLegacyBilingualList(
  value: { ms: string[]; en: string[] },
  fallback: { ms: string[]; en: string[] }
): { ms: string[]; en: string[] } {
  const hasTikTokMs = value.ms.some((line) => LEGACY_TIKTOK_TEXT_RE.test(line));
  const hasTikTokEn = value.en.some((line) => LEGACY_TIKTOK_TEXT_RE.test(line));
  return {
    ms: hasTikTokMs ? [...fallback.ms] : value.ms,
    en: hasTikTokEn ? [...fallback.en] : value.en,
  };
}

function scrubLegacyNonContactUrl(value: string, fallback: string): string {
  if (LEGACY_TIKTOK_TEXT_RE.test(value) || LEGACY_TIKTOK_ASSET_RE.test(value)) {
    return fallback;
  }
  return value;
}

/**
 * Ensures legacy TikTok Live promotional copy, links, and assets stored in older CMS documents
 * never render outside the Contact page while preserving admin-managed settings cleanly.
 */
export function sanitizeNonContactTikTokContent(content: CmsContent): CmsContent {
  const defaults = buildDefaultCmsContent();

  content.seo = {
    siteTitleDefault: scrubLegacyBilingual(
      content.seo.siteTitleDefault,
      defaults.seo.siteTitleDefault
    ),
    siteDescription: scrubLegacyBilingual(
      content.seo.siteDescription,
      defaults.seo.siteDescription
    ),
    ogImage: scrubLegacyNonContactUrl(content.seo.ogImage, defaults.seo.ogImage),
    ogImageAlt: scrubLegacyBilingual(content.seo.ogImageAlt, defaults.seo.ogImageAlt),
  };

  content.siteCopy.nav.primaryCta = scrubLegacyBilingual(
    content.siteCopy.nav.primaryCta,
    defaults.siteCopy.nav.primaryCta
  );

  content.siteCopy.hero = {
    ...content.siteCopy.hero,
    kicker: scrubLegacyBilingual(content.siteCopy.hero.kicker, defaults.siteCopy.hero.kicker),
    headline: scrubLegacyBilingual(
      content.siteCopy.hero.headline,
      defaults.siteCopy.hero.headline
    ),
    subheadline: scrubLegacyBilingual(
      content.siteCopy.hero.subheadline,
      defaults.siteCopy.hero.subheadline
    ),
    primaryCta: scrubLegacyBilingual(
      content.siteCopy.hero.primaryCta,
      defaults.siteCopy.hero.primaryCta
    ),
    secondaryCta: scrubLegacyBilingual(
      content.siteCopy.hero.secondaryCta,
      defaults.siteCopy.hero.secondaryCta
    ),
    stages: content.siteCopy.hero.stages.map((stage, idx) => {
      const fallbackStage = defaults.siteCopy.hero.stages[idx] ?? defaults.siteCopy.hero.stages[0];
      return {
        ...stage,
        tag: scrubLegacyBilingual(stage.tag, fallbackStage.tag),
        title: scrubLegacyBilingual(stage.title, fallbackStage.title),
        body: scrubLegacyBilingual(stage.body, fallbackStage.body),
      };
    }),
  };

  content.siteCopy.highlights = {
    ...content.siteCopy.highlights,
    heading: scrubLegacyBilingual(
      content.siteCopy.highlights.heading,
      defaults.siteCopy.highlights.heading
    ),
    linkLabel: scrubLegacyBilingual(
      content.siteCopy.highlights.linkLabel,
      defaults.siteCopy.highlights.linkLabel
    ),
    cards: content.siteCopy.highlights.cards.map((card, idx) => {
      const fallbackCard =
        defaults.siteCopy.highlights.cards[idx] ?? defaults.siteCopy.highlights.cards[0];
      return {
        ...card,
        href: scrubLegacyNonContactUrl(card.href, fallbackCard.href),
        linkLabel: scrubLegacyBilingual(card.linkLabel, fallbackCard.linkLabel),
        title: scrubLegacyBilingual(card.title, fallbackCard.title),
        mediaAlt: scrubLegacyBilingual(card.mediaAlt, fallbackCard.mediaAlt),
      };
    }),
  };

  content.siteCopy.story = {
    kicker: scrubLegacyBilingual(content.siteCopy.story.kicker, defaults.siteCopy.story.kicker),
    heading: scrubLegacyBilingual(
      content.siteCopy.story.heading,
      defaults.siteCopy.story.heading
    ),
    paragraphs: scrubLegacyBilingualList(
      content.siteCopy.story.paragraphs,
      defaults.siteCopy.story.paragraphs
    ),
    image: scrubLegacyNonContactUrl(content.siteCopy.story.image, defaults.siteCopy.story.image),
    imageAlt: scrubLegacyBilingual(
      content.siteCopy.story.imageAlt,
      defaults.siteCopy.story.imageAlt
    ),
    cta: scrubLegacyBilingual(content.siteCopy.story.cta, defaults.siteCopy.story.cta),
    secondaryCta: scrubLegacyBilingual(
      content.siteCopy.story.secondaryCta,
      defaults.siteCopy.story.secondaryCta
    ),
  };

  content.siteCopy.materials = {
    heading: scrubLegacyBilingual(
      content.siteCopy.materials.heading,
      defaults.siteCopy.materials.heading
    ),
    subtitle: scrubLegacyBilingual(
      content.siteCopy.materials.subtitle,
      defaults.siteCopy.materials.subtitle
    ),
    tabs: content.siteCopy.materials.tabs.map((tab, idx) => {
      const fallbackTab =
        defaults.siteCopy.materials.tabs[idx] ?? defaults.siteCopy.materials.tabs[0];
      return {
        ...tab,
        label: scrubLegacyBilingual(tab.label, fallbackTab.label),
        headline: scrubLegacyBilingual(tab.headline, fallbackTab.headline),
        body: scrubLegacyBilingual(tab.body, fallbackTab.body),
        points: scrubLegacyBilingualList(tab.points, fallbackTab.points),
        image: scrubLegacyNonContactUrl(tab.image, fallbackTab.image),
        imageAlt: scrubLegacyBilingual(tab.imageAlt, fallbackTab.imageAlt),
        cta: scrubLegacyBilingual(tab.cta, fallbackTab.cta),
        href: scrubLegacyNonContactUrl(tab.href, fallbackTab.href),
        secondaryCta: scrubLegacyBilingual(tab.secondaryCta, fallbackTab.secondaryCta),
        secondaryHref: scrubLegacyNonContactUrl(tab.secondaryHref, fallbackTab.secondaryHref),
      };
    }),
  };

  content.siteCopy.closing = {
    kicker: scrubLegacyBilingual(
      content.siteCopy.closing.kicker,
      defaults.siteCopy.closing.kicker
    ),
    heading: scrubLegacyBilingual(
      content.siteCopy.closing.heading,
      defaults.siteCopy.closing.heading
    ),
    body: scrubLegacyBilingual(content.siteCopy.closing.body, defaults.siteCopy.closing.body),
    primaryCta: scrubLegacyBilingual(
      content.siteCopy.closing.primaryCta,
      defaults.siteCopy.closing.primaryCta
    ),
    secondaryCta: scrubLegacyBilingual(
      content.siteCopy.closing.secondaryCta,
      defaults.siteCopy.closing.secondaryCta
    ),
  };

  content.siteCopy.productsPage = {
    ...content.siteCopy.productsPage,
    kicker: scrubLegacyBilingual(
      content.siteCopy.productsPage.kicker,
      defaults.siteCopy.productsPage.kicker
    ),
    intro: scrubLegacyBilingual(
      content.siteCopy.productsPage.intro,
      defaults.siteCopy.productsPage.intro
    ),
    postageNote: scrubLegacyBilingual(
      content.siteCopy.productsPage.postageNote,
      defaults.siteCopy.productsPage.postageNote
    ),
    buyLiveButton: scrubLegacyBilingual(
      content.siteCopy.productsPage.buyLiveButton,
      defaults.siteCopy.productsPage.buyLiveButton
    ),
    states: {
      ...content.siteCopy.productsPage.states,
      errorBody: scrubLegacyBilingual(
        content.siteCopy.productsPage.states.errorBody,
        defaults.siteCopy.productsPage.states.errorBody
      ),
    },
  };

  content.siteCopy.footer = {
    ...content.siteCopy.footer,
    tagline: scrubLegacyBilingual(
      content.siteCopy.footer.tagline,
      defaults.siteCopy.footer.tagline
    ),
    studioHeading: scrubLegacyBilingual(
      content.siteCopy.footer.studioHeading,
      defaults.siteCopy.footer.studioHeading
    ),
    liveNote: scrubLegacyBilingual(
      content.siteCopy.footer.liveNote,
      defaults.siteCopy.footer.liveNote
    ),
  };

  // Contact page retains TikTok strictly as an official social channel (never a purchasing channel)
  content.siteCopy.contactPage = {
    ...content.siteCopy.contactPage,
    kicker: scrubLegacyBilingual(
      content.siteCopy.contactPage.kicker,
      defaults.siteCopy.contactPage.kicker
    ),
    heading: scrubLegacyBilingual(
      content.siteCopy.contactPage.heading,
      defaults.siteCopy.contactPage.heading
    ),
    intro: scrubLegacyBilingual(
      content.siteCopy.contactPage.intro,
      defaults.siteCopy.contactPage.intro
    ),
    channels: content.siteCopy.contactPage.channels.map((ch) => {
      if (ch.id === "tiktok" || (ch.href && /tiktok\.com/i.test(ch.href))) {
        const isLegacyShoppingCopy =
          /pembelian|shopping|live/i.test(ch.label.ms) ||
          /pembelian|shopping|live/i.test(ch.label.en) ||
          /live/i.test(ch.value.ms) ||
          /live/i.test(ch.value.en) ||
          /pembelian|purchases/i.test(ch.note.ms) ||
          /pembelian|purchases/i.test(ch.note.en);
        const defaultTikTok = defaults.siteCopy.contactPage.channels.find(
          (item) => item.id === "tiktok"
        );
        const baseChannel =
          isLegacyShoppingCopy && defaultTikTok
            ? {
                ...defaultTikTok,
                href: ch.href || content.links.tiktokUrl || null,
              }
            : ch;
        const fallbackValue = defaultTikTok?.value ?? {
          ms: "TikTok Rasmi Bylianiesa",
          en: "Official Bylianiesa TikTok",
        };
        return {
          ...baseChannel,
          label: scrubTikTokHandleBilingual(
            baseChannel.label,
            defaultTikTok?.label ?? baseChannel.label
          ),
          value: scrubTikTokHandleBilingual(baseChannel.value, fallbackValue),
          note: scrubTikTokHandleBilingual(
            baseChannel.note,
            defaultTikTok?.note ?? baseChannel.note
          ),
          actionLabel: baseChannel.actionLabel
            ? scrubTikTokHandleBilingual(
                baseChannel.actionLabel,
                defaultTikTok?.actionLabel ?? baseChannel.actionLabel
              )
            : null,
        };
      }
      const fallbackChannel =
        defaults.siteCopy.contactPage.channels.find((item) => item.id === ch.id) ?? ch;
      return {
        ...ch,
        label: scrubLegacyBilingual(ch.label, fallbackChannel.label),
        value: scrubLegacyBilingual(ch.value, fallbackChannel.value),
        note: scrubLegacyBilingual(ch.note, fallbackChannel.note),
      };
    }),
    form: {
      ...content.siteCopy.contactPage.form,
      topics: {
        custom: scrubLegacyBilingual(
          content.siteCopy.contactPage.form.topics.custom,
          defaults.siteCopy.contactPage.form.topics.custom
        ),
        bulk: scrubLegacyBilingual(
          content.siteCopy.contactPage.form.topics.bulk,
          defaults.siteCopy.contactPage.form.topics.bulk
        ),
        diy: scrubLegacyBilingual(
          content.siteCopy.contactPage.form.topics.diy,
          defaults.siteCopy.contactPage.form.topics.diy
        ),
        other: scrubLegacyBilingual(
          content.siteCopy.contactPage.form.topics.other,
          defaults.siteCopy.contactPage.form.topics.other
        ),
      },
      messageLabel: scrubLegacyBilingual(
        content.siteCopy.contactPage.form.messageLabel,
        defaults.siteCopy.contactPage.form.messageLabel
      ),
      messagePlaceholder: scrubLegacyBilingual(
        content.siteCopy.contactPage.form.messagePlaceholder,
        defaults.siteCopy.contactPage.form.messagePlaceholder
      ),
      successBody: scrubLegacyBilingual(
        content.siteCopy.contactPage.form.successBody,
        defaults.siteCopy.contactPage.form.successBody
      ),
    },
  };

  // Scrub legacy TikTok Live / manual QR wording from stored paymentCopy
  const rawPaymentCopySerialized = JSON.stringify(content.paymentCopy);
  if (
    LEGACY_TIKTOK_TEXT_RE.test(rawPaymentCopySerialized) ||
    /pay tepi|saluran qr|maybank qr|tng qr/i.test(rawPaymentCopySerialized)
  ) {
    content.paymentCopy = structuredClone(defaults.paymentCopy);
  }

  const seedById = new Map(defaults.products.map((item) => [item.id, item]));
  content.products = content.products.map((product) =>
    sanitizeProductTikTokCopy(product, seedById.get(product.id))
  );

  return content;
}

/**
 * Produces a public-safe storefront copy of CMS content before serializing into
 * RSC Flight payloads or public client state:
 * - Never exposes TikTok @username handles or raw profile URLs in public HTML/JSON.
 * - Routes configured Contact TikTok links through server-side /go/tiktok redirect.
 * - Strips legacy archived manual QR/personal bank account records from public payloads.
 */
export function sanitizeCmsForPublicStorefront(content: CmsContent): CmsContent {
  const sanitized = sanitizeNonContactTikTokContent(structuredClone(content));
  return redactCmsForPublicPayload(sanitized);
}
