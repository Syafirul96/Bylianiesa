export type Locale = "en" | "ms";

export type LocaleSource = "cookie" | "storage" | "browser" | "default";

/**
 * English is the permanent single source language for Bylianiesa across
 * storefront defaults, SEO metadata, admin UI, emails, and system messages.
 */
export const SOURCE_LOCALE: Locale = "en";

export const SUPPORTED_LOCALES: readonly Locale[] = ["en", "ms"] as const;

export const LOCALE_COOKIE_NAME = "bylianiesa_locale";

export const LOCALE_STORAGE_KEY = "bylianiesa-locale-v4";

export const LEGACY_LOCALE_STORAGE_KEY = "bylianiesa-locale-v3";

/**
 * Business identifiers and technical codes that must never be translated.
 */
export const NON_TRANSLATABLE_FIELDS = [
  "sku",
  "productId",
  "orderNumber",
  "merchantReference",
  "trackingNumber",
  "transactionId",
  "apiStatusCode",
  "databaseField",
] as const;

export function isSupportedLocale(value: unknown): value is Locale {
  return value === "en" || value === "ms";
}

export function normalizeLanguageTag(rawTag: string | null | undefined): Locale | null {
  if (!rawTag) return null;
  const cleaned = rawTag.trim().toLowerCase().replace(/_/g, "-");
  if (!cleaned) return null;

  const primary = cleaned.split("-")[0];
  if (primary === "en") return "en";
  if (primary === "ms") return "ms";
  return null;
}

/**
 * Parses an HTTP Accept-Language header (RFC 4647 / RFC 9110) respecting q-values.
 * Falls back cleanly to English ("en") when no supported language matches.
 */
export function resolveLocaleFromAcceptLanguage(
  header: string | null | undefined
): Locale {
  if (!header || !header.trim()) return SOURCE_LOCALE;

  const parsed = header
    .split(",")
    .map((part, index) => {
      const segments = part.trim().split(";");
      const tag = segments[0]?.trim() ?? "";
      let q = 1.0;
      for (let i = 1; i < segments.length; i += 1) {
        const kv = segments[i].trim().split("=");
        if (kv[0]?.trim().toLowerCase() === "q" && kv[1]) {
          const parsedQ = Number(kv[1].trim());
          if (Number.isFinite(parsedQ) && parsedQ >= 0 && parsedQ <= 1) {
            q = parsedQ;
          }
        }
      }
      return { tag, q, index };
    })
    .filter((entry) => entry.tag.length > 0 && entry.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);

  for (const entry of parsed) {
    if (entry.tag === "*") return SOURCE_LOCALE;
    const matched = normalizeLanguageTag(entry.tag);
    if (matched) return matched;
  }

  return SOURCE_LOCALE;
}

/**
 * Detects the preferred supported locale from browser navigator languages.
 * Falls back to English ("en") for any unsupported language.
 */
export function resolveLocaleFromNavigator(
  languages?: readonly string[] | null,
  fallbackLanguage?: string | null
): Locale {
  if (Array.isArray(languages)) {
    for (const candidate of languages) {
      const matched = normalizeLanguageTag(candidate);
      if (matched) return matched;
    }
  }

  if (fallbackLanguage) {
    const matched = normalizeLanguageTag(fallbackLanguage);
    if (matched) return matched;
  }

  return SOURCE_LOCALE;
}

/**
 * Server-side locale resolution priority:
 * 1. Explicit customer preference cookie (if valid supported locale)
 * 2. Browser Accept-Language header match against supported locales
 * 3. Permanent English ("en") fallback
 */
export function resolveInitialLocale(input: {
  cookieLocale?: string | null;
  acceptLanguageHeader?: string | null;
}): { locale: Locale; source: LocaleSource } {
  if (isSupportedLocale(input.cookieLocale)) {
    return { locale: input.cookieLocale, source: "cookie" };
  }

  if (input.acceptLanguageHeader && input.acceptLanguageHeader.trim()) {
    const detected = resolveLocaleFromAcceptLanguage(input.acceptLanguageHeader);
    const hasExplicitSupportedTag = input.acceptLanguageHeader
      .split(",")
      .some((part) => normalizeLanguageTag(part.split(";")[0]) !== null);
    return {
      locale: detected,
      source: hasExplicitSupportedTag ? "browser" : "default",
    };
  }

  return { locale: SOURCE_LOCALE, source: "default" };
}

/**
 * Picks localized copy while keeping English as the permanent fallback source.
 */
export function pickLocalizedText(
  text: { en?: string | null; ms?: string | null },
  locale: Locale
): string {
  const en = (text.en ?? "").trim();
  const ms = (text.ms ?? "").trim();
  if (locale === "ms") {
    return ms || en;
  }
  return en || ms;
}

/**
 * Centralized WhatsApp Customer Service CTA label.
 * WhatsApp is strictly for customer service and never for purchasing or checkout.
 */
export function getCustomerSupportLabel(locale: Locale): string {
  return locale === "ms"
    ? "Hubungi Khidmat Pelanggan"
    : "Contact Customer Service";
}
