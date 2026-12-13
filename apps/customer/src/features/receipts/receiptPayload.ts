/**
 * Format du reçu BamanaShop.
 *
 * Le code seul (BS-XXXX-XXXX) est imprimé/lisible à voix haute.
 * Le QR contient un payload compact : BS1|<code>|<total_gnf>.
 * La validité est toujours confirmée côté serveur : ce module ne fait que
 * normaliser et extraire, il n'authentifie jamais un reçu.
 */

export const RECEIPT_QR_PREFIX = "BS1";
export const RECEIPT_CODE_PATTERN = /^BS-[0-9A-F]{4}-[0-9A-F]{4}$/;

const COMPACT_CODE_PATTERN = /^BS[0-9A-F]{8}$/;

export interface ParsedReceiptQr {
  code: string;
  /** Total annoncé par le QR, à comparer au total serveur. */
  totalGnf: number | null;
  raw: string;
}

/** Accepte "bs-ab12-cd34", "BSAB12CD34" ou "BS1|BS-AB12-CD34|125000". */
export function normalizeReceiptCode(input: string): string | null {
  if (typeof input !== "string") return null;

  const compact = input.trim().toUpperCase().replace(/\s+/g, "");
  if (compact.length === 0 || compact.length > 200) return null;

  const candidate = compact.startsWith(`${RECEIPT_QR_PREFIX}|`)
    ? (compact.split("|")[1] ?? "")
    : compact;

  const stripped = candidate.replace(/-/g, "");

  if (!COMPACT_CODE_PATTERN.test(stripped)) return null;

  return `BS-${stripped.slice(2, 6)}-${stripped.slice(6, 10)}`;
}

export function isReceiptCode(input: string): boolean {
  return normalizeReceiptCode(input) !== null;
}

export function buildReceiptQrPayload(params: {
  code: string;
  totalGnf: number;
}): string | null {
  const code = normalizeReceiptCode(params.code);
  if (!code) return null;
  if (
    !Number.isSafeInteger(params.totalGnf) ||
    params.totalGnf < 0
  ) {
    return null;
  }
  return `${RECEIPT_QR_PREFIX}|${code}|${params.totalGnf}`;
}

export function parseReceiptQrPayload(input: string): ParsedReceiptQr | null {
  const code = normalizeReceiptCode(input);
  if (!code) return null;

  let totalGnf: number | null = null;
  const value = input.trim();

  if (value.toUpperCase().startsWith(`${RECEIPT_QR_PREFIX}|`)) {
    const total = Number(value.split("|")[2]);
    if (Number.isSafeInteger(total) && total >= 0) {
      totalGnf = total;
    }
  }

  return { code, totalGnf, raw: value };
}
