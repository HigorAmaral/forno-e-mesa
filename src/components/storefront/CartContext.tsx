"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ProductDto, SelectedModifierSnapshot } from "@/lib/types";
import { roundMoney } from "@/lib/domain";

export interface CartItem {
  lineKey: string;
  productId: number;
  productName: string;
  imageUrl: string | null;
  sector: string;
  unitPrice: number;
  modifiersTotal: number;
  qty: number;
  notes: string;
  selectedOptionIds: number[];
  selectedModifiers: SelectedModifierSnapshot[];
}

interface CartContextValue {
  items: CartItem[];
  count: number;
  subtotal: number;
  mode: "DELIVERY" | "RETIRADA";
  setMode: (mode: "DELIVERY" | "RETIRADA") => void;
  selectedZoneId: number | null;
  setSelectedZoneId: (id: number | null) => void;
  bagOpen: boolean;
  setBagOpen: (open: boolean) => void;
  addItem: (params: {
    product: ProductDto;
    qty: number;
    notes?: string;
    selectedModifiers?: SelectedModifierSnapshot[];
  }) => void;
  updateQty: (lineKey: string, nextQty: number) => void;
  removeItem: (lineKey: string) => void;
  clearCart: () => void;
}

const STORAGE_KEY = "fm_cart_v2";

const CartContext = createContext<CartContextValue | null>(null);

function makeLineKey(productId: number, optionIds: number[], notes: string): string {
  const sorted = [...optionIds].sort((a, b) => a - b).join(",");
  return `${productId}|${sorted}|${notes.trim().toLowerCase()}`;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [mode, setMode] = useState<"DELIVERY" | "RETIRADA">("DELIVERY");
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);
  const [bagOpen, setBagOpen] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as {
          items?: CartItem[];
          mode?: "DELIVERY" | "RETIRADA";
          zoneId?: number | null;
        };
        if (Array.isArray(parsed.items)) setItems(parsed.items);
        if (parsed.mode === "DELIVERY" || parsed.mode === "RETIRADA") setMode(parsed.mode);
        if (typeof parsed.zoneId === "number") setSelectedZoneId(parsed.zoneId);
      } catch {
        // ignore storage errors
      }
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ items, mode, zoneId: selectedZoneId }),
      );
    } catch {
      // ignore storage errors
    }
  }, [items, mode, selectedZoneId]);

  const addItem = useCallback(
    (params: {
      product: ProductDto;
      qty: number;
      notes?: string;
      selectedModifiers?: SelectedModifierSnapshot[];
    }) => {
      const mods = params.selectedModifiers ?? [];
      const optionIds = mods.map((m) => m.optionId);
      const modifiersTotal = roundMoney(mods.reduce((s, m) => s + m.priceDelta, 0));
      const notes = (params.notes ?? "").trim();
      const lineKey = makeLineKey(params.product.id, optionIds, notes);

      setItems((prev) => {
        const existing = prev.find((it) => it.lineKey === lineKey);
        if (existing) {
          return prev.map((it) =>
            it.lineKey === lineKey ? { ...it, qty: roundMoney(it.qty + params.qty) } : it,
          );
        }
        return [
          ...prev,
          {
            lineKey,
            productId: params.product.id,
            productName: params.product.name,
            imageUrl: params.product.imageUrl,
            sector: params.product.category?.sector ?? "RESTAURANTE",
            unitPrice: params.product.price,
            modifiersTotal,
            qty: params.qty,
            notes,
            selectedOptionIds: optionIds,
            selectedModifiers: mods,
          },
        ];
      });
    },
    [],
  );

  const updateQty = useCallback((lineKey: string, nextQty: number) => {
    if (nextQty <= 0) {
      setItems((prev) => prev.filter((it) => it.lineKey !== lineKey));
      return;
    }
    setItems((prev) =>
      prev.map((it) => (it.lineKey === lineKey ? { ...it, qty: roundMoney(nextQty) } : it)),
    );
  }, []);

  const removeItem = useCallback((lineKey: string) => {
    setItems((prev) => prev.filter((it) => it.lineKey !== lineKey));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const value = useMemo<CartContextValue>(() => {
    const count = items.reduce((s, it) => s + Math.ceil(it.qty), 0);
    const subtotal = roundMoney(
      items.reduce((s, it) => s + (it.unitPrice + it.modifiersTotal) * it.qty, 0),
    );
    return {
      items,
      count,
      subtotal,
      mode,
      setMode,
      selectedZoneId,
      setSelectedZoneId,
      bagOpen,
      setBagOpen,
      addItem,
      updateQty,
      removeItem,
      clearCart,
    };
  }, [items, mode, selectedZoneId, bagOpen, addItem, updateQty, removeItem, clearCart]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
