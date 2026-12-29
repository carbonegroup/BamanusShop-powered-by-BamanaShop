/**
 * Bamanus Shop — Cart Store
 * Global cart state with persistence
 */

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Product } from "@bamanashop/contracts";
import { client } from "@/config/client";

interface CartItem {
  product: Product;
  quantity: number;
}

/** Server cap in place_order (migration 0009): quantity 1..99 per line. */
export const MAX_QUANTITY_PER_LINE = 99;

function clampQuantity(quantity: number): number {
  if (!Number.isFinite(quantity)) return 1;
  return Math.min(MAX_QUANTITY_PER_LINE, Math.max(1, Math.floor(quantity)));
}

interface CartState {
  items: CartItem[];
  /**
   * Adds a product. Returns false without changing the cart when it already
   * holds products from another store: checkout is single-seller per order
   * and place_order rejects cross-store carts, so the UI must ask the user
   * before clearing the current cart.
   */
  addItem: (product: Product, quantity?: number) => boolean;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
  getTotalItems: () => number;
  getTotalPrice: () => number;
  getStoreId: () => string | null;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],

      addItem: (product: Product, quantity = 1) => {
        const currentStoreId = get().getStoreId();
        if (currentStoreId !== null && currentStoreId !== product.store_id) {
          return false;
        }
        set((state) => {
          const existingIndex = state.items.findIndex(
            (i) => i.product.id === product.id,
          );
          if (existingIndex >= 0) {
            const newItems = [...state.items];
            newItems[existingIndex] = {
              ...newItems[existingIndex],
              quantity: clampQuantity(
                newItems[existingIndex].quantity + quantity,
              ),
            };
            return { items: newItems };
          }
          return {
            items: [
              ...state.items,
              { product, quantity: clampQuantity(quantity) },
            ],
          };
        });
        return true;
      },

      updateQuantity: (productId: string, quantity: number) => {
        if (quantity <= 0) {
          get().removeItem(productId);
          return;
        }
        set((state) => ({
          items: state.items.map((i) =>
            i.product.id === productId
              ? { ...i, quantity: clampQuantity(quantity) }
              : i,
          ),
        }));
      },

      removeItem: (productId: string) => {
        set((state) => ({
          items: state.items.filter((i) => i.product.id !== productId),
        }));
      },

      clearCart: () => {
        set({ items: [] });
      },

      getTotalItems: () => {
        return get().items.reduce((sum, item) => sum + item.quantity, 0);
      },

      getTotalPrice: () => {
        return get().items.reduce(
          (sum, item) => sum + item.product.price_gnf * item.quantity,
          0,
        );
      },

      getStoreId: () => {
        const items = get().items;
        if (items.length === 0) return null;
        return items[0].product.store_id;
      },
    }),
    {
      name: `${client.id}-cart`,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ items: state.items }),
    },
  ),
);
