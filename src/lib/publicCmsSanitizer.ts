import type { BilingualText } from "../data/products";
import type { CmsContactChannel, CmsContent } from "./cmsTypes";

const ALLOWED_TIKTOK_HOSTS = new Set([
  "tiktok.com",
  "www.tiktok.com",
  "m.tiktok.com",
  "vm.tiktok.com",
  "vt.tiktok.com",
]);

const ALLOWED_WHATSAPP_HOSTS = new Set([
  "wa.me",
  "api.whatsapp.com",
  "chat.whatsapp.com",
  "www.whatsapp.com",
  "whatsapp.com",
]);

const TIKTOK_HANDLE_RE = /\s*\(?@[a-zA-Z0-9._-]{2,40}\)?/g;
const TIKTOK_URL_RE = /https?:\/\/(?:[a-z0-9-]+\.)?tiktok\.com\/\S*/gi;

export function isAllowedTikTokUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500 || /[\r\n\0]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "https:" &&
      ALLOWED_TIKTOK_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

export function isAllowedWhatsAppUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500 || /[\r\n\0]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "https:" &&
      ALLOWED_WHATSAPP_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

export function scrubTikTokHandleText(value: string, fallback: string): string {
  const cleaned = value
    .replace(TIKTOK_URL_RE, "")
    .replace(TIKTOK_HANDLE_RE, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!cleaned || /^tiktok$/i.test(cleaned)) {
    return fallback;
  }
  return cleaned;
}

export function scrubTikTokHandleBilingual(
  value: BilingualText,
  fallback: BilingualText
): BilingualText {
  return {
    ms: scrubTikTokHandleText(value.ms, fallback.ms),
    en: scrubTikTokHandleText(value.en, fallback.en),
  };
}

/**
 * Redacts private/internal fields from CMS content before serializing into public
 * storefront HTML/RSC Flight payloads:
 * - Never exposes TikTok @username handles or raw profile URLs publicly.
 * - Routes configured Contact TikTok links via server-side /go/tiktok redirect.
 * - Empties legacy archived manual QR bank account slots from public payloads.
 */
export function redactCmsForPublicPayload(content: CmsContent): CmsContent {
  const cloned = structuredClone(content);
  const hasConfiguredTikTok = isAllowedTikTokUrl(cloned.links.tiktokUrl);

  cloned.links = {
    ...cloned.links,
    tiktokUrl: hasConfiguredTikTok ? "/go/tiktok" : "",
  };

  cloned.siteCopy.contactPage = {
    ...cloned.siteCopy.contactPage,
    channels: cloned.siteCopy.contactPage.channels
      .map((ch) => {
        const isTikTokChannel =
          ch.id === "tiktok" || Boolean(ch.href && /tiktok\.com/i.test(ch.href));
        if (!isTikTokChannel) {
          return ch;
        }
        const channelHasTarget =
          hasConfiguredTikTok || Boolean(ch.href && isAllowedTikTokUrl(ch.href));
        if (!channelHasTarget) {
          return null;
        }
        return {
          ...ch,
          label: scrubTikTokHandleBilingual(ch.label, {
            ms: "Saluran Sosial Rasmi",
            en: "Official Social Channel",
          }),
          value: scrubTikTokHandleBilingual(ch.value, {
            ms: "TikTok Rasmi Bylianiesa",
            en: "Official Bylianiesa TikTok",
          }),
          note: scrubTikTokHandleBilingual(ch.note, ch.note),
          href: "/go/tiktok",
          actionLabel: ch.actionLabel
            ? scrubTikTokHandleBilingual(ch.actionLabel, {
                ms: "Lawati TikTok Rasmi",
                en: "Visit Official TikTok",
              })
            : {
                ms: "Lawati TikTok Rasmi",
                en: "Visit Official TikTok",
              },
        };
      })
      .filter((ch): ch is CmsContactChannel => ch !== null),
  };

  cloned.paymentQrSlots = [];
  return cloned;
}
