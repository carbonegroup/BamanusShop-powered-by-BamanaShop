/**
 * Normalisation du numéro de paiement mobile (Guinée) et clé d'idempotence
 * de checkout. Aucun de ces helpers ne valide un paiement : ils préparent
 * seulement une requête que le serveur revalide.
 */

export const GUINEA_PHONE_PATTERN = /^\+224\d{9}$/;

/**
 * Accepte +224XXXXXXXXX, 00224XXXXXXXXX, 224XXXXXXXXX, 0XXXXXXXXX
 * ou 9 chiffres nus. Retourne null si le format n'est pas un mobile guinéen.
 */
export function normalizeGuineaPhone(input: string): string | null {
  if (typeof input !== "string") return null;

  const cleaned = input.trim().replace(/[^\d+]/g, "");
  if (cleaned.length === 0) return null;

  let digits: string | null = null;

  if (cleaned.startsWith("+")) {
    if (!cleaned.startsWith("+224")) return null;
    digits = cleaned.slice(4);
  } else if (cleaned.startsWith("00224")) {
    digits = cleaned.slice(5);
  } else if (cleaned.startsWith("224") && cleaned.length === 12) {
    digits = cleaned.slice(3);
  } else if (cleaned.length === 10 && cleaned.startsWith("0")) {
    digits = cleaned.slice(1);
  } else if (cleaned.length === 9) {
    digits = cleaned;
  }

  if (digits === null || !/^\d{9}$/.test(digits)) return null;

  const phone = `+224${digits}`;
  return GUINEA_PHONE_PATTERN.test(phone) ? phone : null;
}

/** Affichage masqué pour les écrans de statut : +224 6•• ••• •56 */
export function maskPhone(phone: string): string {
  const normalized = normalizeGuineaPhone(phone);
  if (!normalized) return "—";
  const digits = normalized.slice(4);
  return `+224 ${digits.slice(0, 1)}•• ••• •${digits.slice(-2)}`;
}

/**
 * Clé stable pour rendre un nouveau clic de checkout idempotent.
 * Elle n'est pas un secret : sa seule fonction est d'éviter les doublons.
 */
export function createIdempotencyKey(
  seed: string,
  now: number = Date.now(),
  random: number = Math.random(),
): string {
  const safeSeed =
    seed.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12) || "anon";
  const suffix = Math.floor(random * 36 ** 6)
    .toString(36)
    .padStart(6, "0")
    .slice(-6);

  return `co_${safeSeed}_${now.toString(36)}_${suffix}`;
}
