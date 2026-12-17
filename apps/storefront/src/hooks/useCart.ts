"use client";

import { useCallback, useEffect, useState } from "react";
import { client } from "@/config/client";

export interface CartItem {
  productId: string;
  name: string;
  priceGnf: number;
  quantity: number;
}

const STORAGE_KEY = `${client.id}:cart`;

function readCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as CartItem[]) : [];
  } catch {
    return [];
  }
}

function writeCart(items: CartItem[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

export function useCart() {
  const [items, setItems] = useState<CartItem[]>([]);

  useEffect(() => {
    setItems(readCart());
  }, []);

  const addItem = useCallback(
    (item: Omit<CartItem, "quantity">, quantity = 1) => {
      setItems((prev) => {
        const idx = prev.findIndex((i) => i.productId === item.productId);
        let next: CartItem[];
        if (idx >= 0) {
          next = prev.map((i, j) =>
            j === idx ? { ...i, quantity: i.quantity + quantity } : i,
          );
        } else {
          next = [...prev, { ...item, quantity }];
        }
        writeCart(next);
        return next;
      });
    },
    [],
  );

  const updateQuantity = useCallback((productId: string, quantity: number) => {
    setItems((prev) => {
      const next =
        quantity <= 0
          ? prev.filter((i) => i.productId !== productId)
          : prev.map((i) =>
              i.productId === productId ? { ...i, quantity } : i,
            );
      writeCart(next);
      return next;
    });
  }, []);

  const removeItem = useCallback((productId: string) => {
    setItems((prev) => {
      const next = prev.filter((i) => i.productId !== productId);
      writeCart(next);
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setItems([]);
    writeCart([]);
  }, []);

  const totalGnf = items.reduce((s, i) => s + i.priceGnf * i.quantity, 0);

  return { items, addItem, updateQuantity, removeItem, clear, totalGnf };
}
