import type { PaymentStatus } from "@bamanashop/contracts";

/** Libellés français partagés par le reçu et le scanner. */
export function paymentStatusLabel(status: PaymentStatus): string {
  switch (status) {
    case "paid":
      return "Payé";
    case "failed":
      return "Échoué";
    case "cash_due":
      return "À payer à la livraison";
    case "cash_collected":
      return "Encaissé à la livraison";
    case "requires_action":
      return "Paiement en attente de confirmation";
    case "refunded":
      return "Remboursé";
    case "partially_refunded":
      return "Partiellement remboursé";
    case "under_review":
      return "En vérification";
    default:
      return "En attente";
  }
}

function pad(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

export function formatReceiptDate(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} à ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
