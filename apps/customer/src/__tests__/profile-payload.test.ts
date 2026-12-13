import { describe, expect, it } from "vitest";
import type { Profile } from "@bamanashop/contracts";
import { resolveProfileRpcPayload } from "../store/profilePayload";

const currentProfile = {
  id: "11111111-1111-1111-1111-111111111111",
  phone: "+224620000000",
  full_name: "Aïssatou Diallo",
  avatar_url: "https://cdn.bamanashop.gn/avatar.png",
  preferred_language: "fr",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
} as unknown as Profile;

describe("resolveProfileRpcPayload", () => {
  it("sends the trimmed name and keeps untouched fields", () => {
    expect(
      resolveProfileRpcPayload(
        { full_name: "  Mamadou Camara  " },
        currentProfile,
      ),
    ).toEqual({
      p_full_name: "Mamadou Camara",
      p_preferred_language: "fr",
      p_avatar_url: "https://cdn.bamanashop.gn/avatar.png",
    });
  });

  it("defaults to French when no profile exists yet", () => {
    expect(resolveProfileRpcPayload({ full_name: "Fatou Bah" }, null)).toEqual({
      p_full_name: "Fatou Bah",
      p_preferred_language: "fr",
      p_avatar_url: null,
    });
  });

  it("rejects names shorter than two characters", () => {
    expect(() => resolveProfileRpcPayload({ full_name: " A " }, null)).toThrow(
      "au moins 2 caractères",
    );
  });

  it("rejects names longer than 120 characters", () => {
    expect(() =>
      resolveProfileRpcPayload({ full_name: "a".repeat(121) }, null),
    ).toThrow("120 caractères");
  });

  it("rejects unsupported languages", () => {
    expect(() =>
      resolveProfileRpcPayload(
        { full_name: "Fatou Bah", preferred_language: "es" as never },
        null,
      ),
    ).toThrow("Langue non prise en charge");
  });

  it("clears the avatar when an explicit null is provided", () => {
    expect(
      resolveProfileRpcPayload(
        { full_name: "Fatou Bah", avatar_url: null },
        currentProfile,
      ).p_avatar_url,
    ).toBeNull();
  });
});
