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
import type { Locale } from "@/data/products";

interface LanguageContextValue {
  lang: Locale;
  setLang: (next: Locale) => void;
}

const STORAGE_KEY = "bylianiesa-locale-v3";

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [lang, setLangState] = useState<Locale>("ms");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "ms" || saved === "en") {
        setLangState(saved);
      }
    } catch {
      // Storage unavailable; keep default Bahasa Malaysia locale.
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = pathname?.startsWith("/admin")
      ? "ms"
      : lang;
  }, [lang, pathname]);

  const setLang = useCallback((next: Locale) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors in restricted contexts.
    }
  }, []);

  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);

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
