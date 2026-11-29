import type { BilingualText } from "@/data/products";
import type { CmsContent } from "@/lib/cmsTypes";

const TRANSLATE_ENDPOINT =
  "https://translate.googleapis.com/translate_a/single";
const TRANSLATE_TIMEOUT_MS = 4000;
const MAX_TRANSLATE_ITEMS = 40;
const TRANSLATE_CONCURRENCY = 4;

interface TranslationTarget {
  sourceText: string;
  apply: (resolved: { en: string; ms: string }) => void;
}

interface BilingualResolution {
  en: string;
  ms: string;
  detected: "ms" | "en" | "other";
  fallback: boolean;
}

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if ((a[i] ?? "").trim() !== (b[i] ?? "").trim()) return false;
  }
  return true;
}

function collectTextPair(
  next: BilingualText,
  prev: BilingualText | undefined,
  targets: TranslationTarget[]
): void {
  const nextEn = next.en.trim();
  const nextMs = next.ms.trim();
  const prevEn = prev?.en.trim() ?? "";
  const prevMs = prev?.ms.trim() ?? "";

  if (!nextEn && !nextMs) return;

  if (prev) {
    const enChanged = nextEn !== prevEn;
    const msChanged = nextMs !== prevMs;

    // Neither side changed: preserve existing curated EN + BM pair.
    if (!enChanged && !msChanged) {
      return;
    }

    // Both sides changed independently with distinct strings (e.g. bilingual JSON import): preserve both.
    if (enChanged && msChanged && nextEn && nextMs && nextEn !== nextMs) {
      return;
    }

    // Primary English Admin UI edit (admin may type English OR Bahasa Malaysia into the single field).
    const editedText = enChanged ? nextEn : nextMs;
    if (!editedText) return;

    targets.push({
      sourceText: editedText,
      apply: ({ en, ms }) => {
        next.en = en;
        next.ms = ms;
      },
    });
    return;
  }

  // Newly created item with distinct pre-translated EN & BM (e.g. JSON import): preserve both.
  if (nextEn && nextMs && nextEn !== nextMs) {
    return;
  }

  const starterText = nextEn || nextMs;
  if (!starterText) return;

  targets.push({
    sourceText: starterText,
    apply: ({ en, ms }) => {
      next.en = en;
      next.ms = ms;
    },
  });
}

function collectStringList(
  next: { ms: string[]; en: string[] },
  prev: { ms: string[]; en: string[] } | undefined,
  targets: TranslationTarget[]
): void {
  const prevEnList = prev?.en ?? [];
  const prevMsList = prev?.ms ?? [];
  const nextEnClean = next.en.map((s) => (s ?? "").trim()).filter(Boolean);
  const nextMsClean = next.ms.map((s) => (s ?? "").trim()).filter(Boolean);

  if (prev) {
    const enUnchanged = arraysEqual(nextEnClean, prevEnList);
    const msUnchanged = arraysEqual(nextMsClean, prevMsList);
    if (enUnchanged && msUnchanged) {
      return;
    }

    // Legacy / API caller edited only `ms` list.
    if (enUnchanged && !msUnchanged) {
      const alignedMs = new Array<string>(nextMsClean.length);
      const alignedEn = new Array<string>(nextMsClean.length);
      for (let i = 0; i < nextMsClean.length; i += 1) {
        const msItem = nextMsClean[i];
        const matchedPrevIdx = prevMsList.findIndex(
          (candidate) => candidate.trim() === msItem
        );
        if (matchedPrevIdx >= 0 && prevEnList[matchedPrevIdx]?.trim()) {
          alignedMs[i] = msItem;
          alignedEn[i] = prevEnList[matchedPrevIdx].trim();
          continue;
        }
        alignedMs[i] = msItem;
        alignedEn[i] = msItem;
        const idx = i;
        targets.push({
          sourceText: msItem,
          apply: ({ en, ms }) => {
            alignedEn[idx] = en;
            alignedMs[idx] = ms;
          },
        });
      }
      next.en = alignedEn;
      next.ms = alignedMs;
      return;
    }
  }

  // Standard path: English Admin UI edits `en` list (admin may type English OR Bahasa Malaysia).
  const sourceList = nextEnClean.length > 0 ? nextEnClean : nextMsClean;
  const alignedEn = new Array<string>(sourceList.length);
  const alignedMs = new Array<string>(sourceList.length);

  for (let i = 0; i < sourceList.length; i += 1) {
    const item = sourceList[i];
    const matchedPrevIdx = prev
      ? prevEnList.findIndex((candidate) => candidate.trim() === item)
      : -1;

    if (matchedPrevIdx >= 0 && prevMsList[matchedPrevIdx]?.trim()) {
      alignedEn[i] = item;
      alignedMs[i] = prevMsList[matchedPrevIdx].trim();
      continue;
    }

    // Preserve explicit bilingual import pairs when both arrays changed independently.
    const pairedMs = nextMsClean[i] ?? "";
    const prevMsAtIdx = prevMsList[i]?.trim() ?? "";
    if (
      pairedMs &&
      pairedMs !== item &&
      (!prev || pairedMs !== prevMsAtIdx)
    ) {
      alignedEn[i] = item;
      alignedMs[i] = pairedMs;
      continue;
    }

    alignedEn[i] = item;
    alignedMs[i] = item;
    const idx = i;
    targets.push({
      sourceText: item,
      apply: ({ en, ms }) => {
        alignedEn[idx] = en;
        alignedMs[idx] = ms;
      },
    });
  }

  next.en = alignedEn;
  next.ms = alignedMs;
}

async function fetchTranslation(
  text: string,
  sourceLang: "auto" | "en" | "ms",
  targetLang: "en" | "ms"
): Promise<{ translated: string; detectedLang: string | null } | null> {
  const trimmed = text.trim();
  if (!trimmed) return { translated: text, detectedLang: null };

  try {
    const url = new URL(TRANSLATE_ENDPOINT);
    url.searchParams.set("client", "gtx");
    url.searchParams.set("sl", sourceLang);
    url.searchParams.set("tl", targetLang);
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
      .map((chunk) =>
        Array.isArray(chunk) && typeof chunk[0] === "string" ? chunk[0] : ""
      )
      .join("")
      .trim();

    const detectedLang =
      typeof payload[2] === "string" ? payload[2].trim().toLowerCase() : null;

    if (!translated) return null;
    return { translated, detectedLang };
  } catch {
    return null;
  }
}

/**
 * Auto-detects whether an admin typed Bahasa Malaysia or English and produces
 * both `en` and `ms` variants cleanly:
 * - Malay (`ms` or closely related `id` detection) -> keeps exact Malay text in `ms`, translates to `en`.
 * - English (`en`) -> keeps exact English text in `en`, translates to `ms`.
 * - Other/ambiguous -> resolves both `en` and `ms` with graceful original fallback.
 */
async function resolveAutoBilingual(text: string): Promise<BilingualResolution> {
  const trimmed = text.trim();
  if (!trimmed) {
    return { en: text, ms: text, detected: "other", fallback: false };
  }

  const toEn = await fetchTranslation(trimmed, "auto", "en");
  if (!toEn) {
    return { en: trimmed, ms: trimmed, detected: "other", fallback: true };
  }

  const detected = toEn.detectedLang ?? "";

  // Google GTX frequently tags Malay retail phrases as `ms` or `id`.
  if (detected === "ms" || detected === "id") {
    return {
      en: toEn.translated || trimmed,
      ms: trimmed,
      detected: "ms",
      fallback: false,
    };
  }

  if (detected === "en") {
    const toMs = await fetchTranslation(trimmed, "en", "ms");
    if (!toMs) {
      return { en: trimmed, ms: trimmed, detected: "en", fallback: true };
    }
    return {
      en: trimmed,
      ms: toMs.translated || trimmed,
      detected: "en",
      fallback: false,
    };
  }

  const toMs = await fetchTranslation(trimmed, "auto", "ms");
  return {
    en: toEn.translated || trimmed,
    ms: toMs?.translated || trimmed,
    detected: "other",
    fallback: !toMs,
  };
}

/**
 * Keeps English and Bahasa Malaysia storefront copy synchronized whenever an admin
 * edits or adds content in either language inside the Admin Panel.
 * Unchanged fields preserve their existing curated bilingual text.
 */
export async function syncAndTranslateCmsBilingual(
  nextInput: CmsContent,
  prev: CmsContent
): Promise<{
  content: CmsContent;
  translatedCount: number;
  toEnglishCount: number;
  toMalayCount: number;
  fallbackCount: number;
}> {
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

  // Products (including structured variants, custom options, and gallery alts)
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

    const prevVariantMap = new Map(
      (prevProd?.variants ?? []).map((v) => [v.variantId, v])
    );
    prod.variants.forEach((variant) => {
      const prevVar = prevVariantMap.get(variant.variantId);
      const pair: BilingualText = {
        ms: variant.variantNameMs,
        en: variant.variantNameEn,
      };
      const prevPair = prevVar
        ? { ms: prevVar.variantNameMs, en: prevVar.variantNameEn }
        : undefined;
      const beforeVarCount = targets.length;
      collectTextPair(pair, prevPair, targets);
      if (targets.length > beforeVarCount) {
        const lastTarget = targets[targets.length - 1];
        const origApply = lastTarget.apply;
        lastTarget.apply = (resolved) => {
          origApply(resolved);
          variant.variantNameEn = resolved.en;
          variant.variantNameMs = resolved.ms;
        };
      }
    });

    const prevOptMap = new Map(
      (prevProd?.customOptions ?? []).map((o) => [o.optionId, o])
    );
    prod.customOptions.forEach((opt) => {
      const prevOpt = prevOptMap.get(opt.optionId);
      const labelPair: BilingualText = { ms: opt.labelMs, en: opt.labelEn };
      const prevLabel = prevOpt
        ? { ms: prevOpt.labelMs, en: prevOpt.labelEn }
        : undefined;
      const beforeLabelCount = targets.length;
      collectTextPair(labelPair, prevLabel, targets);
      if (targets.length > beforeLabelCount) {
        const t = targets[targets.length - 1];
        const origApply = t.apply;
        t.apply = (resolved) => {
          origApply(resolved);
          opt.labelEn = resolved.en;
          opt.labelMs = resolved.ms;
        };
      }

      if (opt.placeholderEn || opt.placeholderMs) {
        const phPair: BilingualText = {
          ms: opt.placeholderMs,
          en: opt.placeholderEn,
        };
        const prevPh = prevOpt
          ? { ms: prevOpt.placeholderMs, en: prevOpt.placeholderEn }
          : undefined;
        const beforePhCount = targets.length;
        collectTextPair(phPair, prevPh, targets);
        if (targets.length > beforePhCount) {
          const t = targets[targets.length - 1];
          const origApply = t.apply;
          t.apply = (resolved) => {
            origApply(resolved);
            opt.placeholderEn = resolved.en;
            opt.placeholderMs = resolved.ms;
          };
        }
      }
    });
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
    return {
      content: next,
      translatedCount: 0,
      toEnglishCount: 0,
      toMalayCount: 0,
      fallbackCount: 0,
    };
  }

  const uniqueTexts = Array.from(new Set(targets.map((t) => t.sourceText))).slice(
    0,
    MAX_TRANSLATE_ITEMS
  );
  const resolvedMap = new Map<string, BilingualResolution>();

  let cursor = 0;
  const workers = Array.from(
    { length: Math.min(TRANSLATE_CONCURRENCY, uniqueTexts.length) },
    async () => {
      while (cursor < uniqueTexts.length) {
        const index = cursor;
        cursor += 1;
        const source = uniqueTexts[index];
        resolvedMap.set(source, await resolveAutoBilingual(source));
      }
    }
  );
  await Promise.all(workers);

  let translatedCount = 0;
  let toEnglishCount = 0;
  let toMalayCount = 0;
  let fallbackCount = 0;

  for (const target of targets) {
    const result = resolvedMap.get(target.sourceText);
    if (result && !result.fallback) {
      target.apply({ en: result.en, ms: result.ms });
      translatedCount += 1;
      if (result.detected === "ms") toEnglishCount += 1;
      else if (result.detected === "en") toMalayCount += 1;
    } else if (result) {
      target.apply({ en: result.en, ms: result.ms });
      fallbackCount += 1;
    } else {
      target.apply({ en: target.sourceText, ms: target.sourceText });
      fallbackCount += 1;
    }
  }

  // Keep structured product fields synced with translated bilingual aliases
  for (const prod of next.products) {
    prod.nameMs = prod.name.ms;
    prod.nameEn = prod.name.en;
    prod.descriptionMs = prod.summary.ms;
    prod.descriptionEn = prod.summary.en;
    if (prod.images.length > 0) {
      prod.images[0].altMs = prod.imageAlt.ms;
      prod.images[0].altEn = prod.imageAlt.en;
    }
  }

  return {
    content: next,
    translatedCount,
    toEnglishCount,
    toMalayCount,
    fallbackCount,
  };
}
