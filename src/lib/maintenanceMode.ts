const BYPASS_PREFIXES = [
  "/maintenance",
  "/admin",
  "/api/",
  "/_next/",
  "/images/",
  "/video/",
] as const;

const BYPASS_EXACT = new Set([
  "/favicon.ico",
  "/icon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
  "/apple-touch-icon-precomposed.png",
  "/manifest.json",
  "/robots.txt",
  "/sitemap.xml",
]);

export function isMaintenanceModeEnabled(
  envValue: string | undefined = process.env.MAINTENANCE_MODE
): boolean {
  return (envValue || "").trim().toLowerCase() === "true";
}

export function shouldBypassMaintenance(pathname: string): boolean {
  if (!pathname) return true;
  if (BYPASS_EXACT.has(pathname)) return true;
  for (const prefix of BYPASS_PREFIXES) {
    if (
      pathname === prefix ||
      (prefix.endsWith("/")
        ? pathname.startsWith(prefix)
        : pathname.startsWith(`${prefix}/`))
    ) {
      return true;
    }
  }
  return false;
}
