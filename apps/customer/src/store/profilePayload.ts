import type { Profile } from "@bamanashop/contracts";

export type ProfileUpdateInput = Partial<
  Pick<Profile, "full_name" | "preferred_language" | "avatar_url">
>;

export interface ProfileRpcPayload {
  p_full_name: string;
  p_preferred_language: "fr" | "en" | "ff";
  p_avatar_url: string | null;
}

const SUPPORTED_LANGUAGES = ["fr", "en", "ff"] as const;

/**
 * Builds the argument payload for `upsert_my_customer_profile`.
 *
 * The RPC derives the phone number server-side from the authenticated user, so
 * only user-editable profile fields are sent. Values missing from the update
 * fall back to the current profile to avoid wiping existing data.
 */
export function resolveProfileRpcPayload(
  updates: ProfileUpdateInput,
  current: Profile | null,
): ProfileRpcPayload {
  const fullName = (updates.full_name ?? current?.full_name ?? "").trim();
  if (fullName.length < 2) {
    throw new Error("Le nom complet doit contenir au moins 2 caractères.");
  }
  if (fullName.length > 120) {
    throw new Error("Le nom complet ne doit pas dépasser 120 caractères.");
  }

  const language =
    updates.preferred_language ?? current?.preferred_language ?? "fr";
  if (!SUPPORTED_LANGUAGES.includes(language)) {
    throw new Error("Langue non prise en charge.");
  }

  const avatarUrl =
    updates.avatar_url !== undefined
      ? updates.avatar_url
      : (current?.avatar_url ?? null);

  return {
    p_full_name: fullName,
    p_preferred_language: language,
    p_avatar_url: avatarUrl?.trim() ? avatarUrl.trim() : null,
  };
}
