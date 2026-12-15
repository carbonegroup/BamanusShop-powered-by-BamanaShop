import { describe, expect, it } from "vitest";
import {
  createIdempotencyKey,
  maskPhone,
  normalizeGuineaPhone,
} from "../features/payments/mobileMoney";

describe("normalizeGuineaPhone", () => {
  it("accepts every common Guinean input shape", () => {
    expect(normalizeGuineaPhone("+224620123456")).toBe("+224620123456");
    expect(normalizeGuineaPhone("00224620123456")).toBe("+224620123456");
    expect(normalizeGuineaPhone("224620123456")).toBe("+224620123456");
    expect(normalizeGuineaPhone("0620123456")).toBe("+224620123456");
    expect(normalizeGuineaPhone("620 12 34 56")).toBe("+224620123456");
  });

  it("rejects foreign or malformed numbers", () => {
    expect(normalizeGuineaPhone("+221620123456")).toBeNull();
    expect(normalizeGuineaPhone("62012345")).toBeNull();
    expect(normalizeGuineaPhone("62012345678")).toBeNull();
    expect(normalizeGuineaPhone("")).toBeNull();
  });

  it("masks a valid number for status screens", () => {
    expect(maskPhone("+224620123456")).toBe("+224 6•• ••• •56");
    expect(maskPhone("invalid")).toBe("—");
  });
});

describe("createIdempotencyKey", () => {
  it("is deterministic for identical inputs and stays within DB limits", () => {
    const key = createIdempotencyKey(
      "11111111-1111-1111-1111-111111111111",
      1_760_000_000_000,
      0.42,
    );

    expect(key).toBe(
      createIdempotencyKey(
        "11111111-1111-1111-1111-111111111111",
        1_760_000_000_000,
        0.42,
      ),
    );
    expect(key.length).toBeGreaterThanOrEqual(8);
    expect(key.length).toBeLessThanOrEqual(80);
    expect(key.startsWith("co_")).toBe(true);
  });

  it("remains valid with an unsafe seed", () => {
    const key = createIdempotencyKey("  --  ", 1, 0.5);
    expect(key.startsWith("co_anon_")).toBe(true);
    expect(key.length).toBeLessThanOrEqual(80);
  });
});
