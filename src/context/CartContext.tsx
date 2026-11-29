"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  addOrMergeCartItem,
  CART_STORAGE_KEY,
  parseStoredCartJson,
  removeCartItem,
  serializeStoredCart,
  updateCartItemQuantity,
  type CartValidationResult,
  type StoredCartItem,
} from "@/lib/cartEngine";

interface AddToCartInput {
  productId: string;
  variantId?: string | null;
  customOptions?: Record<string, string>;
  quantity?: number;
  maxStock?: number;
}

interface CartContextValue {
  storedItems: StoredCartItem[];
  validatedCart: CartValidationResult | null;
  hydrated: boolean;
  validating: boolean;
  validationError: string | null;
  drawerOpen: boolean;
  totalQuantity: number;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (input: AddToCartInput) => { itemKey: string; clamped: boolean };
  updateQuantity: (itemKey: string, nextQty: number, maxStock?: number) => void;
  removeItem: (itemKey: string) => void;
  clearCart: () => void;
  refreshValidation: () => Promise<void>;
}

const EMPTY_VALIDATED_CART: CartValidationResult = {
  valid: true,
  items: [],
  validItemCount: 0,
  totalQuantity: 0,
  subtotalSen: 0,
  currency: "MYR",
  hasInvalidItems: false,
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [storedItems, setStoredItems] = useState<StoredCartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [validatedCart, setValidatedCart] = useState<CartValidationResult | null>(
    EMPTY_VALIDATED_CART
  );
  const [validating, setValidating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const storedItemsRef = useRef<StoredCartItem[]>(storedItems);
  storedItemsRef.current = storedItems;

  // Hydrate stored cart identifiers from localStorage on mount + listen to cross-tab updates
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CART_STORAGE_KEY);
      setStoredItems(parseStoredCartJson(saved));
    } catch {
      setStoredItems([]);
    }
    setHydrated(true);

    const onStorage = (event: StorageEvent) => {
      if (event.key !== CART_STORAGE_KEY) return;
      setStoredItems(parseStoredCartJson(event.newValue));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Persist ONLY identifiers, options, and quantities to localStorage (never prices or totals)
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        CART_STORAGE_KEY,
        serializeStoredCart(storedItems)
      );
    } catch {
      // Ignore storage quota / privacy mode write errors gracefully.
    }
  }, [storedItems, hydrated]);

  const validateItems = useCallback(async (itemsToValidate: StoredCartItem[]) => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }

    if (itemsToValidate.length === 0) {
      setValidatedCart(EMPTY_VALIDATED_CART);
      setValidationError(null);
      setValidating(false);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setValidating(true);
    setValidationError(null);

    try {
      const response = await fetch("/api/cart/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: itemsToValidate }),
        cache: "no-store",
        signal: controller.signal,
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        cart?: CartValidationResult;
        error?: string;
      };

      if (controller.signal.aborted) return;

      if (!response.ok || !payload.ok || !payload.cart) {
        setValidationError(
          payload.error || "Unable to verify cart items right now."
        );
        return;
      }

      setValidatedCart(payload.cart);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setValidationError(
        "Network error while verifying live prices and stock."
      );
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setValidating(false);
    }
  }, []);

  // Automatically revalidate against authoritative server whenever stored items change
  useEffect(() => {
    if (!hydrated) return;
    void validateItems(storedItems);
  }, [storedItems, hydrated, validateItems]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const openDrawer = useCallback(() => {
    setDrawerOpen(true);
    if (storedItemsRef.current.length > 0) {
      void validateItems(storedItemsRef.current);
    }
  }, [validateItems]);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
  }, []);

  const addItem = useCallback((input: AddToCartInput) => {
    const result = addOrMergeCartItem(storedItemsRef.current, input);
    setStoredItems(result.items);
    return { itemKey: result.itemKey, clamped: result.clamped };
  }, []);

  const updateQuantity = useCallback(
    (itemKey: string, nextQty: number, maxStock?: number) => {
      setStoredItems((prev) =>
        updateCartItemQuantity(prev, itemKey, nextQty, maxStock)
      );
    },
    []
  );

  const removeItem = useCallback((itemKey: string) => {
    setStoredItems((prev) => removeCartItem(prev, itemKey));
  }, []);

  const clearCart = useCallback(() => {
    setStoredItems([]);
  }, []);

  const refreshValidation = useCallback(async () => {
    await validateItems(storedItemsRef.current);
  }, [validateItems]);

  const totalQuantity = useMemo(
    () => storedItems.reduce((sum, item) => sum + item.quantity, 0),
    [storedItems]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      storedItems,
      validatedCart,
      hydrated,
      validating,
      validationError,
      drawerOpen,
      totalQuantity,
      openDrawer,
      closeDrawer,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      refreshValidation,
    }),
    [
      storedItems,
      validatedCart,
      hydrated,
      validating,
      validationError,
      drawerOpen,
      totalQuantity,
      openDrawer,
      closeDrawer,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      refreshValidation,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return ctx;
}
