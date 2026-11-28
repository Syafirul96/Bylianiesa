/**
 * Appends a `text` query parameter to a WhatsApp URL safely regardless of whether
 * the configured base URL uses `wa.me/<phone>` or `api.whatsapp.com/send?phone=...`.
 */
export function buildWhatsAppUrlWithText(baseUrl: string, text: string): string {
  try {
    const parsed = new URL(baseUrl.trim());
    parsed.searchParams.set("text", text);
    return parsed.toString();
  } catch {
    const separator = baseUrl.includes("?") ? "&" : "?";
    return `${baseUrl}${separator}text=${encodeURIComponent(text)}`;
  }
}

export function isExternalHttpUrl(href: string): boolean {
  return /^https?:\/\//i.test(href.trim());
}
