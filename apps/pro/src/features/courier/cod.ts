import type {
  DeliveryStatus,
  PaymentMethod,
  PaymentStatus,
} from "@bamanashop/contracts";

/** Mission telle qu'affichée au livreur (aucun montant inventé côté client). */
export interface CourierMission {
  jobId: string;
  orderId: string;
  deliveryStatus: DeliveryStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  /** Total de la commande, montant serveur à encaisser en COD. */
  totalGnf: number;
  codAmountGnf: number | null;
  dropoffCommune: string | null;
  dropoffQuartier: string | null;
  dropoffLandmark: string | null;
  dropoffPhone: string | null;
  createdAt: string;
}

export interface CourierAction {
  status: DeliveryStatus;
  label: string;
}

const ADVANCE_LABELS: Partial<Record<DeliveryStatus, CourierAction>> = {
  accepted: { status: "accepted", label: "Accepter la mission" },
  picked_up: { status: "picked_up", label: "Confirmer le retrait" },
  in_transit: { status: "in_transit", label: "Démarrer la livraison" },
  delivered: { status: "delivered", label: "Confirmer la livraison" },
};

/** Prochain statut logique à partir du statut courant, ou null si terminé. */
export function nextCourierAction(
  status: DeliveryStatus,
): CourierAction | null {
  switch (status) {
    case "assigned":
      return ADVANCE_LABELS.accepted ?? null;
    case "accepted":
      return ADVANCE_LABELS.picked_up ?? null;
    case "picked_up":
      return ADVANCE_LABELS.in_transit ?? null;
    case "in_transit":
      return ADVANCE_LABELS.delivered ?? null;
    default:
      return null;
  }
}

/**
 * Le montant à encaisser vient du serveur : `cod_amount_gnf` quand la
 * mission le porte, sinon le total de la commande (COD = total).
 */
export function collectionAmount(mission: CourierMission): number {
  return mission.codAmountGnf ?? mission.totalGnf;
}

export type CollectionBlock =
  | { allowed: true; amountGnf: number }
  | { allowed: false; reason: string };

/**
 * Décide si le bouton d'encaissement doit être proposé, et pourquoi pas.
 * Le serveur reste seul juge : ceci ne fait qu'éviter une action inutile.
 */
export function canCollectCash(mission: CourierMission): CollectionBlock {
  if (mission.paymentMethod !== "cod") {
    return {
      allowed: false,
      reason: "Paiement déjà réglé en ligne : aucun encaissement à faire.",
    };
  }
  if (mission.paymentStatus === "cash_collected") {
    return { allowed: false, reason: "Encaissement déjà confirmé." };
  }
  if (mission.paymentStatus === "paid") {
    return { allowed: false, reason: "Paiement déjà réglé." };
  }
  if (mission.paymentStatus !== "cash_due") {
    return {
      allowed: false,
      reason: "Le paiement n'est pas en attente d'encaissement.",
    };
  }
  if (mission.deliveryStatus !== "in_transit") {
    return {
      allowed: false,
      reason: "Démarrez la livraison avant d'encaisser.",
    };
  }
  const amountGnf = collectionAmount(mission);
  if (!Number.isSafeInteger(amountGnf) || amountGnf <= 0) {
    return { allowed: false, reason: "Montant à encaisser indisponible." };
  }
  return { allowed: true, amountGnf };
}

/** Un livreur ne clôture une livraison COD qu'après encaissement. */
export function isCashBlockingDelivery(mission: CourierMission): boolean {
  return (
    mission.paymentMethod === "cod" &&
    mission.deliveryStatus === "in_transit" &&
    mission.paymentStatus === "cash_due"
  );
}

export function deliveryStatusLabel(status: DeliveryStatus): string {
  switch (status) {
    case "unassigned":
      return "Non assignée";
    case "assigned":
      return "À accepter";
    case "accepted":
      return "Acceptée";
    case "picked_up":
      return "Colis récupéré";
    case "in_transit":
      return "En livraison";
    case "delivered":
      return "Livrée";
    case "failed":
      return "Échec";
    case "returned":
      return "Retournée";
    default:
      return "Inconnue";
  }
}

/** Formate un montant entier GNF sans dépendre d'un Intl complet. */
export function formatGnfAmount(amountGnf: number): string {
  if (!Number.isSafeInteger(amountGnf)) return "—";
  const grouped = String(amountGnf).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${grouped} GNF`;
}

/** Masque un numéro pour l'affichage d'écran. */
export function maskPhone(phone: string | null): string {
  if (!phone) return "Numéro indisponible";
  const digits = phone.replace(/[^\d+]/g, "");
  if (digits.length < 6) return digits;
  return `${digits.slice(0, 5)}•••${digits.slice(-2)}`;
}

export function missionAddress(mission: CourierMission): string {
  const parts = [
    mission.dropoffQuartier,
    mission.dropoffCommune,
    mission.dropoffLandmark,
  ].filter((part): part is string => Boolean(part && part.trim()));
  return parts.length > 0 ? parts.join(", ") : "Adresse non renseignée";
}

export function shortOrderRef(orderId: string): string {
  return `#${orderId.slice(0, 8).toUpperCase()}`;
}
