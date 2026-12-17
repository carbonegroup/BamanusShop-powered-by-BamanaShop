import { describe, expect, it } from "vitest";
import { validateClientConfig } from "@bamanashop/contracts";
import rawConfig from "../../../../config/client.config.json";
import { appName, brandColors, client, clientConfig } from "../config/client";

describe("client configuration", () => {
  it("matches the shared ClientConfig schema", () => {
    const result = validateClientConfig(rawConfig);
    expect(result.success).toBe(true);
  });

  it("declares the Bamanus demo identity", () => {
    expect(client).toMatchObject({
      id: "bamanus-demo",
      name: "Bamanus Shop",
      country: "GN",
      currency: "GNF",
      timezone: "Africa/Conakry",
    });
    expect(appName).toBe("Bamanus Shop");
    expect(brandColors.primary).toBe("#0B6E5F");
  });

  it("keeps Orange Money disabled and never contains secrets", () => {
    expect(clientConfig.features.payments.orangeMoney.enabled).toBe(false);
    const serialized = JSON.stringify(rawConfig);
    expect(serialized).not.toMatch(/service_role/i);
    expect(serialized).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/);
  });
});
