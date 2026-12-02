"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import {
  LEGACY_LOCALE_STORAGE_KEY,
  LOCALE_COOKIE_NAME,
  LOCALE_STORAGE_KEY,
  SOURCE_LOCALE,
  isSupportedLocale,
  resolveLocaleFromNavigator,
  type Locale,
  type LocaleSource,
} from "@/lib/i18n";

interface LanguageContextValue {
  lang: Locale;
  setLang: (next: Locale) => void;
  localeSource: LocaleSource;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function writeLocaleCookie(locale: Locale): void {
  if (typeof document === "undefined") return;
  const secure =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `${LOCALE_COOKIE_NAME}=${locale}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

function readLocaleCookie(): Locale | null {
  if (typeof document === "undefined") return null;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const [rawKey, rawVal] = part.trim().split("=");
    if (rawKey === LOCALE_COOKIE_NAME && isSupportedLocale(rawVal)) {
      return rawVal;
    }
  }
  return null;
}

export function LanguageProvider({
  children,
  initialLocale = SOURCE_LOCALE,
  initialSource = "default",
}: {
  children: ReactNode;
  initialLocale?: Locale;
  initialSource?: LocaleSource;
}) {
  const pathname = usePathname();
  const [lang, setLangState] = useState<Locale>(
    isSupportedLocale(initialLocale) ? initialLocale : SOURCE_LOCALE
  );
  const [localeSource, setLocaleSource] = useState<LocaleSource>(initialSource);

  useEffect(() => {
    // Admin dashboard remains English by default.
    if (pathname?.startsWith("/admin")) {
      return;
    }

    try {
      const cookieLocale = readLocaleCookie();
      if (cookieLocale) {
        setLangState(cookieLocale);
        setLocaleSource("cookie");
        return;
      }

      const saved =
        window.localStorage.getItem(LOCALE_STORAGE_KEY) ??
        window.localStorage.getItem(LEGACY_LOCALE_STORAGE_KEY);
      if (isSupportedLocale(saved)) {
        setLangState(saved);
        setLocaleSource("storage");
        writeLocaleCookie(saved);
        return;
      }

      // Automatic visitor browser language detection with English fallback.
      const detected = resolveLocaleFromNavigator(
        window.navigator.languages,
        window.navigator.language
      );
      setLangState(detected);
      setLocaleSource("browser");
    } catch {
      // Storage unavailable; keep server-resolved or English source locale.
    }
  }, [pathname]);

  useEffect(() => {
    document.documentElement.lang = pathname?.startsWith("/admin")
      ? SOURCE_LOCALE
      : lang;
  }, [lang, pathname]);

  const setLang = useCallback((next: Locale) => {
    const safeNext: Locale = isSupportedLocale(next) ? next : SOURCE_LOCALE;
    setLangState(safeNext);
    setLocaleSource("storage");
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, safeNext);
    } catch {
      // Ignore storage write errors in restricted contexts.
    }
    writeLocaleCookie(safeNext);
  }, []);

  const value = useMemo(
    () => ({ lang, setLang, localeSource }),
    [lang, setLang, localeSource]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used inside LanguageProvider");
  }
  return ctx;
}
