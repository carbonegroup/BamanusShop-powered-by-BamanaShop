import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Product } from "@bamanashop/contracts";

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn(async () => null),
    setItem: vi.fn(async () => undefined),
    removeItem: vi.fn(async () => undefined),
  },
}));

vi.mock("@/config/client", () => ({
  client: { id: "bamanus-test" },
}));

import { MAX_QUANTITY_PER_LINE, useCartStore } from "../store/cartStore";

function product(id: string, storeId: string): Product {
  return {
    id,
    store_id: storeId,
    name: `Produit ${id}`,
    price_gnf: 10_000,
  } as Product;
}

describe("cart store single-seller rule", () => {
  beforeEach(() => {
    useCartStore.getState().clearCart();
  });

  it("rejects a product from another store without changing the cart", () => {
    const { addItem } = useCartStore.getState();
    expect(addItem(product("p1", "store-a"), 1)).toBe(true);
    expect(addItem(product("p2", "store-b"), 1)).toBe(false);

    const items = useCartStore.getState().items;
    expect(items).toHaveLength(1);
    expect(items[0].product.id).toBe("p1");
    expect(useCartStore.getState().getStoreId()).toBe("store-a");
  });

  it("accepts several products from the same store", () => {
    const { addItem } = useCartStore.getState();
    expect(addItem(product("p1", "store-a"), 1)).toBe(true);
    expect(addItem(product("p2", "store-a"), 2)).toBe(true);
    expect(useCartStore.getState().items).toHaveLength(2);
  });

  it("clamps quantities to the server cap of 99 per line", () => {
    const { addItem, updateQuantity } = useCartStore.getState();
    addItem(product("p1", "store-a"), 150);
    expect(useCartStore.getState().items[0].quantity).toBe(
      MAX_QUANTITY_PER_LINE,
    );

    addItem(product("p1", "store-a"), 10);
    expect(useCartStore.getState().items[0].quantity).toBe(
      MAX_QUANTITY_PER_LINE,
    );

    updateQuantity("p1", 500);
    expect(useCartStore.getState().items[0].quantity).toBe(
      MAX_QUANTITY_PER_LINE,
    );
  });
});
