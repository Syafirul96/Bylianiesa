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

const WISHLIST_STORAGE_KEY = "bylianiesa_wishlist_v1";
const RECENTLY_VIEWED_STORAGE_KEY = "bylianiesa_recently_viewed_v1";
const MAX_WISHLIST_ITEMS = 60;
const MAX_RECENTLY_VIEWED = 12;

function parseIdList(raw: string | null, limit: number): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const clean: string[] = [];
    for (const item of parsed) {
      if (typeof item !== "string") continue;
      const id = item.trim();
      if (!id || id.length > 80 || seen.has(id)) continue;
      seen.add(id);
      clean.push(id);
      if (clean.length >= limit) break;
    }
    return clean;
  } catch {
    return [];
  }
}

interface StorefrontPrefsValue {
  hydrated: boolean;
  wishlistIds: string[];
  recentlyViewedIds: string[];
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (productId: string) => void;
  clearWishlist: () => void;
  recordRecentlyViewed: (productId: string) => void;
}

const StorefrontPrefsContext = createContext<StorefrontPrefsValue | null>(null);

export function StorefrontPrefsProvider({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      setWishlistIds(
        parseIdList(window.localStorage.getItem(WISHLIST_STORAGE_KEY), MAX_WISHLIST_ITEMS)
      );
      setRecentlyViewedIds(
        parseIdList(
          window.localStorage.getItem(RECENTLY_VIEWED_STORAGE_KEY),
          MAX_RECENTLY_VIEWED
        )
      );
    } catch {
      // Ignore storage read errors in private browsing modes.
    }
    setHydrated(true);

    const onStorage = (event: StorageEvent) => {
      if (event.key === WISHLIST_STORAGE_KEY) {
        setWishlistIds(parseIdList(event.newValue, MAX_WISHLIST_ITEMS));
      } else if (event.key === RECENTLY_VIEWED_STORAGE_KEY) {
        setRecentlyViewedIds(parseIdList(event.newValue, MAX_RECENTLY_VIEWED));
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const persistWishlist = useCallback((next: string[]) => {
    try {
      window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors.
    }
  }, []);

  const persistRecent = useCallback((next: string[]) => {
    try {
      window.localStorage.setItem(RECENTLY_VIEWED_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors.
    }
  }, []);

  const toggleWishlist = useCallback(
    (productId: string) => {
      const id = productId.trim();
      if (!id) return;
      setWishlistIds((prev) => {
        const exists = prev.includes(id);
        const next = exists
          ? prev.filter((item) => item !== id)
          : [id, ...prev].slice(0, MAX_WISHLIST_ITEMS);
        persistWishlist(next);
        return next;
      });
    },
    [persistWishlist]
  );

  const clearWishlist = useCallback(() => {
    setWishlistIds([]);
    persistWishlist([]);
  }, [persistWishlist]);

  const recordRecentlyViewed = useCallback(
    (productId: string) => {
      const id = productId.trim();
      if (!id) return;
      setRecentlyViewedIds((prev) => {
        const next = [id, ...prev.filter((item) => item !== id)].slice(
          0,
          MAX_RECENTLY_VIEWED
        );
        persistRecent(next);
        return next;
      });
    },
    [persistRecent]
  );

  const wishlistSet = useMemo(() => new Set(wishlistIds), [wishlistIds]);
  const isWishlisted = useCallback(
    (productId: string) => wishlistSet.has(productId),
    [wishlistSet]
  );

  const value = useMemo<StorefrontPrefsValue>(
    () => ({
      hydrated,
      wishlistIds,
      recentlyViewedIds,
      isWishlisted,
      toggleWishlist,
      clearWishlist,
      recordRecentlyViewed,
    }),
    [
      hydrated,
      wishlistIds,
      recentlyViewedIds,
      isWishlisted,
      toggleWishlist,
      clearWishlist,
      recordRecentlyViewed,
    ]
  );

  return (
    <StorefrontPrefsContext.Provider value={value}>
      {children}
    </StorefrontPrefsContext.Provider>
  );
}

export function useStorefrontPrefs(): StorefrontPrefsValue {
  const ctx = useContext(StorefrontPrefsContext);
  if (!ctx) {
    throw new Error("useStorefrontPrefs must be used inside StorefrontPrefsProvider.");
  }
  return ctx;
}
