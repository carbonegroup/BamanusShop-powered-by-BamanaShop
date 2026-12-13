import { describe, expect, it } from "vitest";
import {
  canCollectCash,
  collectionAmount,
  deliveryStatusLabel,
  formatGnfAmount,
  isCashBlockingDelivery,
  maskPhone,
  nextCourierAction,
} from "../features/courier/cod";
import type { CourierMission } from "../features/courier/cod";

function mission(overrides: Partial<CourierMission> = {}): CourierMission {
  return {
    jobId: "job-1",
    orderId: "11111111-2222-3333-4444-555555555555",
    deliveryStatus: "in_transit",
    paymentMethod: "cod",
    paymentStatus: "cash_due",
    totalGnf: 125000,
    codAmountGnf: null,
    dropoffCommune: "Kaloum",
    dropoffQuartier: "Boulbinet",
    dropoffLandmark: "Près de la mosquée",
    dropoffPhone: "+224621000000",
    createdAt: "2026-12-13T10:00:00.000Z",
    ...overrides,
  };
}

describe("courier delivery flow", () => {
  it("advances sequentially and stops after delivery", () => {
    expect(nextCourierAction("assigned")?.status).toBe("accepted");
    expect(nextCourierAction("accepted")?.status).toBe("picked_up");
    expect(nextCourierAction("picked_up")?.status).toBe("in_transit");
    expect(nextCourierAction("in_transit")?.status).toBe("delivered");
    expect(nextCourierAction("delivered")).toBeNull();
    expect(nextCourierAction("failed")).toBeNull();
  });

  it("labels every delivery status in French", () => {
    expect(deliveryStatusLabel("assigned")).toBe("À accepter");
    expect(deliveryStatusLabel("in_transit")).toBe("En livraison");
    expect(deliveryStatusLabel("delivered")).toBe("Livrée");
  });
});

describe("cash on delivery rules", () => {
  it("allows collection only for a COD order in transit awaiting cash", () => {
    expect(canCollectCash(mission())).toEqual({
      allowed: true,
      amountGnf: 125000,
    });
  });

  it("prefers the mission cod amount when the server provides one", () => {
    expect(collectionAmount(mission({ codAmountGnf: 90000 }))).toBe(90000);
  });

  it("blocks collection before the delivery has started", () => {
    const check = canCollectCash(mission({ deliveryStatus: "picked_up" }));
    expect(check.allowed).toBe(false);
  });

  it("blocks collection when the order is already settled", () => {
    const check = canCollectCash(mission({ paymentStatus: "cash_collected" }));
    expect(check.allowed).toBe(false);
  });

  it("blocks collection for orders paid online", () => {
    const check = canCollectCash(
      mission({ paymentMethod: "orange_money", paymentStatus: "paid" }),
    );
    expect(check.allowed).toBe(false);
  });

  it("rejects a non positive or unsafe amount", () => {
    expect(canCollectCash(mission({ totalGnf: 0 })).allowed).toBe(false);
    expect(canCollectCash(mission({ totalGnf: Number.NaN })).allowed).toBe(
      false,
    );
  });

  it("blocks delivery while COD cash is still due", () => {
    expect(isCashBlockingDelivery(mission())).toBe(true);
    expect(isCashBlockingDelivery(mission({ paymentStatus: "paid" }))).toBe(
      false,
    );
  });
});

describe("courier display helpers", () => {
  it("formats GNF with grouped thousands", () => {
    expect(formatGnfAmount(125000)).toBe("125 000 GNF");
    expect(formatGnfAmount(50000)).toBe("50 000 GNF");
  });

  it("does not invent an amount for invalid input", () => {
    expect(formatGnfAmount(Number.NaN)).toBe("—");
  });

  it("masks the customer phone number", () => {
    expect(maskPhone("+224621000000")).toBe("+2246•••00");
    expect(maskPhone(null)).toBe("Numéro indisponible");
  });
});
