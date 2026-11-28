import type { BilingualText } from "@/data/products";
import type { CmsContent } from "@/lib/cmsTypes";

const TRANSLATE_ENDPOINT =
  "https://translate.googleapis.com/translate_a/single";
const TRANSLATE_TIMEOUT_MS = 4000;
const MAX_TRANSLATE_ITEMS = 40;
const TRANSLATE_CONCURRENCY = 4;

interface TranslationTarget {
  msText: string;
  apply: (translatedEn: string) => void;
}

function collectTextPair(
  next: BilingualText,
  prev: BilingualText | undefined,
  targets: TranslationTarget[]
): void {
  const nextMs = next.ms.trim();
  const prevMs = prev?.ms.trim();
  const prevEn = prev?.en.trim();
  const nextEn = next.en.trim();

  if (!nextMs) return;

  // Preserve existing curated English if Malay text did not change and English exists.
  if (prev && nextMs === prevMs && nextEn) {
    return;
  }

  // Preserve custom English supplied via bilingual JSON import if both MS and EN changed independently.
  if (prev && nextEn && nextEn !== prevEn && nextEn !== nextMs) {
    return;
  }

  if (!prev && nextEn && nextEn !== nextMs) {
    return;
  }

  targets.push({
    msText: nextMs,
    apply: (translatedEn) => {
      next.en = translatedEn;
    },
  });
}

function collectStringList(
  next: { ms: string[]; en: string[] },
  prev: { ms: string[]; en: string[] } | undefined,
  targets: TranslationTarget[]
): void {
  const prevMsList = prev?.ms ?? [];
  const prevEnList = prev?.en ?? [];
  const alignedEn = new Array<string>(next.ms.length);

  for (let i = 0; i < next.ms.length; i += 1) {
    const msItem = (next.ms[i] ?? "").trim();
    const matchedPrevIdx = prevMsList.findIndex(
      (candidate) => candidate.trim() === msItem
    );
    const prevMsItem =
      matchedPrevIdx >= 0
        ? prevMsList[matchedPrevIdx].trim()
        : (prevMsList[i] ?? "").trim();
    const prevEnItem =
      matchedPrevIdx >= 0
        ? (prevEnList[matchedPrevIdx] ?? "").trim()
        : (prevEnList[i] ?? "").trim();
    const nextEnItem = (next.en[i] ?? "").trim();

    if (prev && msItem === prevMsItem && prevEnItem) {
      alignedEn[i] = prevEnItem;
      continue;
    }

    if (nextEnItem && nextEnItem !== prevEnItem && nextEnItem !== msItem) {
      alignedEn[i] = nextEnItem;
      continue;
    }

    alignedEn[i] = msItem;
    const targetIdx = i;
    targets.push({
      msText: msItem,
      apply: (translatedEn) => {
        alignedEn[targetIdx] = translatedEn;
      },
    });
  }

  next.en = alignedEn;
}

async function fetchMalayToEnglish(text: string): Promise<string | null> {
  const trimmed = text.trim();
  if (!trimmed) return text;

  try {
    const url = new URL(TRANSLATE_ENDPOINT);
    url.searchParams.set("client", "gtx");
    url.searchParams.set("sl", "ms");
    url.searchParams.set("tl", "en");
    url.searchParams.set("dt", "t");
    url.searchParams.set("q", trimmed);

    const response = await fetch(url.toString(), {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(TRANSLATE_TIMEOUT_MS),
    });
    if (!response.ok) return null;

    const payload = (await response.json()) as unknown;
    if (!Array.isArray(payload) || !Array.isArray(payload[0])) {
      return null;
    }

    const translated = (payload[0] as unknown[])
      .map((chunk) => (Array.isArray(chunk) && typeof chunk[0] === "string" ? chunk[0] : ""))
      .join("")
      .trim();

    return translated || null;
  } catch {
    return null;
  }
}

/**
 * Keeps English storefront copy synchronized whenever an admin edits or adds
 * Bahasa Malaysia content in the single-language Admin Panel.
 * Unchanged fields preserve their curated English baseline.
 */
export async function syncAndTranslateCmsBilingual(
  nextInput: CmsContent,
  prev: CmsContent
): Promise<{ content: CmsContent; translatedCount: number; fallbackCount: number }> {
  const next = structuredClone(nextInput);
  const targets: TranslationTarget[] = [];

  // SEO
  collectTextPair(next.seo.siteTitleDefault, prev.seo.siteTitleDefault, targets);
  collectTextPair(next.seo.siteDescription, prev.seo.siteDescription, targets);
  collectTextPair(next.seo.ogImageAlt, prev.seo.ogImageAlt, targets);

  // Nav
  collectTextPair(next.siteCopy.nav.skipToContent, prev.siteCopy.nav.skipToContent, targets);
  collectTextPair(next.siteCopy.nav.home, prev.siteCopy.nav.home, targets);
  collectTextPair(next.siteCopy.nav.products, prev.siteCopy.nav.products, targets);
  collectTextPair(next.siteCopy.nav.payment, prev.siteCopy.nav.payment, targets);
  collectTextPair(next.siteCopy.nav.contact, prev.siteCopy.nav.contact, targets);
  collectTextPair(next.siteCopy.nav.primaryCta, prev.siteCopy.nav.primaryCta, targets);
  collectTextPair(next.siteCopy.nav.menuOpen, prev.siteCopy.nav.menuOpen, targets);
  collectTextPair(next.siteCopy.nav.menuClose, prev.siteCopy.nav.menuClose, targets);

  // Hero
  collectTextPair(next.siteCopy.hero.kicker, prev.siteCopy.hero.kicker, targets);
  collectTextPair(next.siteCopy.hero.headline, prev.siteCopy.hero.headline, targets);
  collectTextPair(next.siteCopy.hero.subheadline, prev.siteCopy.hero.subheadline, targets);
  collectTextPair(next.siteCopy.hero.primaryCta, prev.siteCopy.hero.primaryCta, targets);
  collectTextPair(next.siteCopy.hero.secondaryCta, prev.siteCopy.hero.secondaryCta, targets);
  collectTextPair(next.siteCopy.hero.scrollHint, prev.siteCopy.hero.scrollHint, targets);
  next.siteCopy.hero.stages.forEach((stage, idx) => {
    const prevStage = prev.siteCopy.hero.stages[idx];
    collectTextPair(stage.tag, prevStage?.tag, targets);
    collectTextPair(stage.title, prevStage?.title, targets);
    collectTextPair(stage.body, prevStage?.body, targets);
  });

  // Highlights
  collectTextPair(next.siteCopy.highlights.heading, prev.siteCopy.highlights.heading, targets);
  collectTextPair(next.siteCopy.highlights.linkLabel, prev.siteCopy.highlights.linkLabel, targets);
  collectTextPair(next.siteCopy.highlights.pauseLabel, prev.siteCopy.highlights.pauseLabel, targets);
  collectTextPair(next.siteCopy.highlights.playLabel, prev.siteCopy.highlights.playLabel, targets);
  collectTextPair(
    next.siteCopy.highlights.slideAriaPrefix,
    prev.siteCopy.highlights.slideAriaPrefix,
    targets
  );
  next.siteCopy.highlights.cards.forEach((card, idx) => {
    const prevCard = prev.siteCopy.highlights.cards[idx];
    collectTextPair(card.linkLabel, prevCard?.linkLabel, targets);
    collectTextPair(card.title, prevCard?.title, targets);
    collectTextPair(card.mediaAlt, prevCard?.mediaAlt, targets);
  });

  // Story
  collectTextPair(next.siteCopy.story.kicker, prev.siteCopy.story.kicker, targets);
  collectTextPair(next.siteCopy.story.heading, prev.siteCopy.story.heading, targets);
  collectStringList(next.siteCopy.story.paragraphs, prev.siteCopy.story.paragraphs, targets);
  collectTextPair(next.siteCopy.story.imageAlt, prev.siteCopy.story.imageAlt, targets);
  collectTextPair(next.siteCopy.story.cta, prev.siteCopy.story.cta, targets);
  collectTextPair(next.siteCopy.story.secondaryCta, prev.siteCopy.story.secondaryCta, targets);

  // Materials
  collectTextPair(next.siteCopy.materials.heading, prev.siteCopy.materials.heading, targets);
  collectTextPair(next.siteCopy.materials.subtitle, prev.siteCopy.materials.subtitle, targets);
  const prevTabMap = new Map(prev.siteCopy.materials.tabs.map((t) => [t.id, t]));
  next.siteCopy.materials.tabs.forEach((tab, idx) => {
    const prevTab = prevTabMap.get(tab.id) ?? prev.siteCopy.materials.tabs[idx];
    collectTextPair(tab.label, prevTab?.label, targets);
    collectTextPair(tab.headline, prevTab?.headline, targets);
    collectTextPair(tab.body, prevTab?.body, targets);
    collectStringList(tab.points, prevTab?.points, targets);
    collectTextPair(tab.imageAlt, prevTab?.imageAlt, targets);
    collectTextPair(tab.cta, prevTab?.cta, targets);
    collectTextPair(tab.secondaryCta, prevTab?.secondaryCta, targets);
  });

  // Closing
  collectTextPair(next.siteCopy.closing.kicker, prev.siteCopy.closing.kicker, targets);
  collectTextPair(next.siteCopy.closing.heading, prev.siteCopy.closing.heading, targets);
  collectTextPair(next.siteCopy.closing.body, prev.siteCopy.closing.body, targets);
  collectTextPair(next.siteCopy.closing.primaryCta, prev.siteCopy.closing.primaryCta, targets);
  collectTextPair(next.siteCopy.closing.secondaryCta, prev.siteCopy.closing.secondaryCta, targets);

  // Products page
  const pp = next.siteCopy.productsPage;
  const prevPp = prev.siteCopy.productsPage;
  collectTextPair(pp.kicker, prevPp.kicker, targets);
  collectTextPair(pp.heading, prevPp.heading, targets);
  collectTextPair(pp.intro, prevPp.intro, targets);
  collectTextPair(pp.postageNote, prevPp.postageNote, targets);
  collectTextPair(pp.searchLabel, prevPp.searchLabel, targets);
  collectTextPair(pp.searchPlaceholder, prevPp.searchPlaceholder, targets);
  collectTextPair(pp.clearSearch, prevPp.clearSearch, targets);
  for (const catKey of ["all", "charms", "keychain", "diy-hardware", "custom"] as const) {
    collectTextPair(pp.categories[catKey], prevPp.categories[catKey], targets);
  }
  collectTextPair(pp.resultsCount, prevPp.resultsCount, targets);
  collectTextPair(pp.inspectButton, prevPp.inspectButton, targets);
  collectTextPair(pp.buyLiveButton, prevPp.buyLiveButton, targets);
  collectTextPair(pp.closeModal, prevPp.closeModal, targets);
  collectTextPair(pp.specsLabels.material, prevPp.specsLabels.material, targets);
  collectTextPair(pp.specsLabels.minimumOrder, prevPp.specsLabels.minimumOrder, targets);
  collectTextPair(pp.specsLabels.suitableFor, prevPp.specsLabels.suitableFor, targets);
  collectTextPair(pp.states.loading, prevPp.states.loading, targets);
  collectTextPair(pp.states.emptyTitle, prevPp.states.emptyTitle, targets);
  collectTextPair(pp.states.emptyBody, prevPp.states.emptyBody, targets);
  collectTextPair(pp.states.emptyReset, prevPp.states.emptyReset, targets);
  collectTextPair(pp.states.errorTitle, prevPp.states.errorTitle, targets);
  collectTextPair(pp.states.errorBody, prevPp.states.errorBody, targets);
  collectTextPair(pp.states.errorRetry, prevPp.states.errorRetry, targets);

  // Contact page
  const cp = next.siteCopy.contactPage;
  const prevCp = prev.siteCopy.contactPage;
  collectTextPair(cp.kicker, prevCp.kicker, targets);
  collectTextPair(cp.heading, prevCp.heading, targets);
  collectTextPair(cp.intro, prevCp.intro, targets);
  collectTextPair(cp.channelsHeading, prevCp.channelsHeading, targets);
  const prevChannelMap = new Map(prevCp.channels.map((c) => [c.id, c]));
  cp.channels.forEach((ch, idx) => {
    const prevCh = prevChannelMap.get(ch.id) ?? prevCp.channels[idx];
    collectTextPair(ch.label, prevCh?.label, targets);
    collectTextPair(ch.value, prevCh?.value, targets);
    collectTextPair(ch.note, prevCh?.note, targets);
    if (ch.actionLabel) {
      collectTextPair(ch.actionLabel, prevCh?.actionLabel ?? undefined, targets);
    }
  });
  collectTextPair(cp.form.heading, prevCp.form.heading, targets);
  collectTextPair(cp.form.submitIdle, prevCp.form.submitIdle, targets);
  collectTextPair(cp.form.sendWhatsApp, prevCp.form.sendWhatsApp, targets);

  // Footer
  collectTextPair(next.siteCopy.footer.tagline, prev.siteCopy.footer.tagline, targets);
  collectTextPair(next.siteCopy.footer.pagesHeading, prev.siteCopy.footer.pagesHeading, targets);
  collectTextPair(next.siteCopy.footer.studioHeading, prev.siteCopy.footer.studioHeading, targets);
  collectTextPair(next.siteCopy.footer.liveNote, prev.siteCopy.footer.liveNote, targets);
  collectTextPair(next.siteCopy.footer.whatsappNote, prev.siteCopy.footer.whatsappNote, targets);
  collectTextPair(next.siteCopy.footer.postageNote, prev.siteCopy.footer.postageNote, targets);
  collectTextPair(next.siteCopy.footer.copyright, prev.siteCopy.footer.copyright, targets);

  // Products
  const prevProdMap = new Map(prev.products.map((p) => [p.id, p]));
  next.products.forEach((prod, idx) => {
    const prevProd = prevProdMap.get(prod.id) ?? prev.products[idx];
    if (prod.launchTag) {
      collectTextPair(prod.launchTag, prevProd?.launchTag, targets);
    }
    collectTextPair(prod.name, prevProd?.name, targets);
    collectTextPair(prod.price, prevProd?.price, targets);
    collectTextPair(prod.unit, prevProd?.unit, targets);
    collectTextPair(prod.imageAlt, prevProd?.imageAlt, targets);
    collectTextPair(prod.summary, prevProd?.summary, targets);
    collectStringList(prod.details, prevProd?.details, targets);
    collectTextPair(prod.specs.material, prevProd?.specs.material, targets);
    collectTextPair(prod.specs.minimumOrder, prevProd?.specs.minimumOrder, targets);
    collectTextPair(prod.specs.suitableFor, prevProd?.specs.suitableFor, targets);
  });

  // Payment QR slots
  const prevSlotMap = new Map(prev.paymentQrSlots.map((s) => [s.id, s]));
  next.paymentQrSlots.forEach((slot) => {
    const prevSlot = prevSlotMap.get(slot.id);
    collectTextPair(slot.slotTag, prevSlot?.slotTag, targets);
    collectTextPair(slot.name, prevSlot?.name, targets);
    collectTextPair(slot.methodNote, prevSlot?.methodNote, targets);
    collectTextPair(slot.qrAlt, prevSlot?.qrAlt, targets);
    if (slot.channelDetail) {
      collectTextPair(slot.channelDetail, prevSlot?.channelDetail ?? undefined, targets);
    }
    collectTextPair(slot.unavailableTitle, prevSlot?.unavailableTitle, targets);
    collectTextPair(slot.unavailableBody, prevSlot?.unavailableBody, targets);
    collectTextPair(slot.requestQrLabel, prevSlot?.requestQrLabel, targets);
    collectTextPair(slot.requestQrMessage, prevSlot?.requestQrMessage, targets);
  });

  // Payment copy
  const pay = next.paymentCopy;
  const prevPay = prev.paymentCopy;
  collectTextPair(pay.kicker, prevPay.kicker, targets);
  collectTextPair(pay.heading, prevPay.heading, targets);
  collectTextPair(pay.scopeNoticeTitle, prevPay.scopeNoticeTitle, targets);
  collectTextPair(pay.scopeNoticeBody, prevPay.scopeNoticeBody, targets);
  collectTextPair(pay.shopInsteadCta, prevPay.shopInsteadCta, targets);
  pay.purposes.forEach((purpose, idx) => {
    const prevPurpose = prevPay.purposes[idx];
    collectTextPair(purpose.title, prevPurpose?.title, targets);
    collectTextPair(purpose.description, prevPurpose?.description, targets);
  });
  collectTextPair(pay.slotsHeading, prevPay.slotsHeading, targets);
  collectTextPair(pay.slotsIntro, prevPay.slotsIntro, targets);
  collectTextPair(pay.mobileScanTip, prevPay.mobileScanTip, targets);
  collectTextPair(pay.receiptSection.heading, prevPay.receiptSection.heading, targets);
  collectTextPair(pay.receiptSection.intro, prevPay.receiptSection.intro, targets);
  collectStringList(pay.receiptSection.checklist, prevPay.receiptSection.checklist, targets);

  if (targets.length === 0) {
    return { content: next, translatedCount: 0, fallbackCount: 0 };
  }

  // Deduplicate identical changed Malay strings before calling translator.
  const uniqueTexts = Array.from(new Set(targets.map((t) => t.msText))).slice(
    0,
    MAX_TRANSLATE_ITEMS
  );
  const translatedMap = new Map<string, string | null>();

  let cursor = 0;
  const workers = Array.from(
    { length: Math.min(TRANSLATE_CONCURRENCY, uniqueTexts.length) },
    async () => {
      while (cursor < uniqueTexts.length) {
        const index = cursor;
        cursor += 1;
        const source = uniqueTexts[index];
        translatedMap.set(source, await fetchMalayToEnglish(source));
      }
    }
  );
  await Promise.all(workers);

  let translatedCount = 0;
  let fallbackCount = 0;
  for (const target of targets) {
    const result = translatedMap.get(target.msText);
    if (typeof result === "string" && result.trim()) {
      target.apply(result.trim());
      translatedCount += 1;
    } else {
      target.apply(target.msText);
      fallbackCount += 1;
    }
  }

  return { content: next, translatedCount, fallbackCount };
}
