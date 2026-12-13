import { describe, expect, it } from "vitest";
import {
  buildReceiptQrPayload,
  isReceiptCode,
  normalizeReceiptCode,
  parseReceiptQrPayload,
} from "../features/receipts/receiptPayload";

describe("normalizeReceiptCode", () => {
  it("normalizes lower case with spaces", () => {
    expect(normalizeReceiptCode("  bs-ab12-cd34 ")).toBe("BS-AB12-CD34");
  });

  it("accepts a compact code without dashes", () => {
    expect(normalizeReceiptCode("BSAB12CD34")).toBe("BS-AB12-CD34");
  });

  it("extracts the code from a QR payload", () => {
    expect(normalizeReceiptCode("BS1|BS-AB12-CD34|125000")).toBe(
      "BS-AB12-CD34",
    );
  });

  it("rejects non-hex characters and invalid lengths", () => {
    expect(normalizeReceiptCode("BS-ZZZZ-1234")).toBeNull();
    expect(normalizeReceiptCode("BS-AB12-CD3")).toBeNull();
    expect(normalizeReceiptCode("")).toBeNull();
  });
});

describe("receipt QR payload", () => {
  it("builds and parses a canonical payload", () => {
    const payload = buildReceiptQrPayload({
      code: "bs-ab12-cd34",
      totalGnf: 125000,
    });

    expect(payload).toBe("BS1|BS-AB12-CD34|125000");
    expect(parseReceiptQrPayload(payload!)).toEqual({
      code: "BS-AB12-CD34",
      totalGnf: 125000,
      raw: "BS1|BS-AB12-CD34|125000",
    });
  });

  it("refuses to build a payload with a negative or fractional total", () => {
    expect(
      buildReceiptQrPayload({ code: "BS-AB12-CD34", totalGnf: -1 }),
    ).toBeNull();
    expect(
      buildReceiptQrPayload({ code: "BS-AB12-CD34", totalGnf: 12.5 }),
    ).toBeNull();
  });

  it("keeps totalGnf null for a plain code", () => {
    expect(parseReceiptQrPayload("BS-AB12-CD34")).toEqual({
      code: "BS-AB12-CD34",
      totalGnf: null,
      raw: "BS-AB12-CD34",
    });
  });

  it("reports validity through isReceiptCode", () => {
    expect(isReceiptCode("BS-AB12-CD34")).toBe(true);
    expect(isReceiptCode("invoice-1234")).toBe(false);
  });
});
