"use client";

import type { ApplyPromotionResult, Product } from "@lhu-mini-mart/shared-types";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  computeCartTotals,
  groupCartByVendor,
  type CartLineItem,
  type CartTotals,
  type VendorCartGroup,
} from "@/features/cart/cart-logic";

const CART_STORAGE_KEY = "lhu_customer_cart_v1";
const CAMPUS_STORAGE_KEY = "lhu_customer_campus_id_v1";

interface CartContextValue {
  items: CartLineItem[];
  vendorGroups: VendorCartGroup[];
  totals: CartTotals;
  appliedPromo: ApplyPromotionResult | null;
  selectedCampusId: string | null;
  setSelectedCampusId: (campusId: string | null) => void;
  addItem: (product: Product, qty?: number, note?: string) => void;
  updateQty: (productId: string, qty: number) => void;
  updateNote: (productId: string, note: string) => void;
  replaceItems: (nextItems: CartLineItem[]) => void;
  clearCart: () => void;
  setAppliedPromo: (promo: ApplyPromotionResult | null) => void;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  openCart: () => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartLineItem[]>([]);
  const [appliedPromo, setAppliedPromo] = useState<ApplyPromotionResult | null>(null);
  const [selectedCampusId, setSelectedCampusId] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CartLineItem[];
        if (Array.isArray(parsed)) {
          setItems(parsed);
        }
      }
      const savedCampus = window.localStorage.getItem(CAMPUS_STORAGE_KEY);
      if (savedCampus && savedCampus.trim()) {
        setSelectedCampusId(savedCampus.trim());
      }
    } catch {
      // Bỏ qua nếu storage bị hỏng
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      if (selectedCampusId) {
        window.localStorage.setItem(CAMPUS_STORAGE_KEY, selectedCampusId);
      } else {
        window.localStorage.removeItem(CAMPUS_STORAGE_KEY);
      }
    } catch {
      // Bỏ qua lỗi quota
    }
  }, [selectedCampusId, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Bỏ qua lỗi quota
    }
  }, [items, hydrated]);

  const addItem = useCallback((product: Product, qty = 1, note?: string) => {
    const cleanNote = note?.trim().slice(0, 200);
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        const updated = [...prev];
        const nextQty = Math.min(20, updated[idx].qty + qty);
        updated[idx] = {
          ...updated[idx],
          qty: nextQty,
          customer_note: cleanNote ?? updated[idx].customer_note,
        };
        return updated;
      }
      return [
        ...prev,
        {
          product,
          qty: Math.min(20, Math.max(1, qty)),
          customer_note: cleanNote || undefined,
        },
      ];
    });
  }, []);

  const updateQty = useCallback((productId: string, qty: number) => {
    setItems((prev) => {
      if (qty <= 0) {
        return prev.filter((i) => i.product.id !== productId);
      }
      return prev.map((i) =>
        i.product.id === productId ? { ...i, qty: Math.min(20, qty) } : i
      );
    });
  }, []);

  const updateNote = useCallback((productId: string, note: string) => {
    setItems((prev) =>
      prev.map((i) =>
        i.product.id === productId ? { ...i, customer_note: note.slice(0, 200) } : i
      )
    );
  }, []);

  const replaceItems = useCallback((nextItems: CartLineItem[]) => {
    setItems(nextItems);
    setAppliedPromo(null);
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    setAppliedPromo(null);
  }, []);

  const openCart = useCallback(() => {
    setCartOpen(true);
  }, []);

  const vendorGroups = useMemo(() => groupCartByVendor(items), [items]);
  const totals = useMemo(
    () => computeCartTotals(items, appliedPromo?.applied ? appliedPromo.discount_vnd : 0),
    [items, appliedPromo]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      vendorGroups,
      totals,
      appliedPromo,
      selectedCampusId,
      setSelectedCampusId,
      addItem,
      updateQty,
      updateNote,
      replaceItems,
      clearCart,
      setAppliedPromo,
      cartOpen,
      setCartOpen,
      openCart,
      searchQuery,
      setSearchQuery,
    }),
    [
      items,
      vendorGroups,
      totals,
      appliedPromo,
      selectedCampusId,
      addItem,
      updateQty,
      updateNote,
      replaceItems,
      clearCart,
      cartOpen,
      openCart,
      searchQuery,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used inside CartProvider");
  }
  return ctx;
}
