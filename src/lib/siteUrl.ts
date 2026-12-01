export const DEFAULT_PUBLIC_SITE_URL = "https://bylianiesa.vercel.app";

function isLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "0.0.0.0" ||
    lower === "[::1]" ||
    lower === "::1" ||
    lower.endsWith(".local")
  );
}

function normalizeOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "undefined" || trimmed === "null") return null;

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (
      process.env.NODE_ENV === "production" &&
      isLocalHostname(parsed.hostname)
    ) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Returns the explicitly configured public origin if set (and non-localhost in production),
 * or null when no site URL environment variable is configured.
 */
export function getSiteUrl(): string | null {
  const candidates = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_URL,
  ];
  for (const raw of candidates) {
    const origin = normalizeOrigin(raw);
    if (origin) return origin;
  }
  return null;
}

/**
 * Returns the canonical public origin for SEO metadata, sitemap, robots, and JSON-LD.
 * Uses NEXT_PUBLIC_SITE_URL first, then Vercel production/deployment URLs, then the
 * official production fallback domain. Never returns localhost in production.
 */
export function getCanonicalSiteUrl(): string {
  return getSiteUrl() || DEFAULT_PUBLIC_SITE_URL;
}

/**
 * Builds a clean absolute canonical URL for a pathname with no query params,
 * no hash fragments, no double slashes, and no trailing slash on non-root paths.
 */
export function buildCanonicalUrl(pathname: string, baseUrl?: string): string {
  const origin = normalizeOrigin(baseUrl) || getCanonicalSiteUrl();
  const withoutQueryOrHash = (pathname || "/").split(/[?#]/)[0] || "/";
  const collapsed = `/${withoutQueryOrHash}`.replace(/\/{2,}/g, "/");
  const normalizedPath = collapsed.replace(/\/+$/, "");
  return normalizedPath ? `${origin}${normalizedPath}` : origin;
}
