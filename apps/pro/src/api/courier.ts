import type { DeliveryStatus } from "@bamanashop/contracts";
import { getSupabaseClient, isSupabaseConfigured } from "@/utils/supabase";
import type { CourierMission } from "@/features/courier/cod";

const supabase = getSupabaseClient();

export const isBackendConfigured = isSupabaseConfigured;

const ACTIVE_DELIVERY_STATUSES: DeliveryStatus[] = [
  "assigned",
  "accepted",
  "picked_up",
  "in_transit",
];

interface RawJob {
  id: string;
  order_id: string;
  status: string;
  cod_amount_gnf: number | null;
  dropoff_address: unknown;
  created_at: string;
}

interface RawOrder {
  id: string;
  total_gnf: number;
  payment_method: string;
  payment_status: string;
  delivery_status: string;
  delivery_address_snapshot: unknown;
  created_at: string;
}

interface AddressLike {
  commune?: unknown;
  quartier?: unknown;
  landmark?: unknown;
  phone?: unknown;
}

function readString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

function addressField(address: unknown, key: keyof AddressLike): string | null {
  if (!address || typeof address !== "object") return null;
  return readString((address as AddressLike)[key]);
}

/** Construit une mission affichable sans jamais inventer de données. */
export function toCourierMission(
  job: RawJob,
  order: RawOrder,
): CourierMission {
  return {
    jobId: job.id,
    orderId: job.order_id,
    deliveryStatus: job.status as DeliveryStatus,
    paymentMethod: order.payment_method === "cod" ? "cod" : "orange_money",
    paymentStatus: order.payment_status as CourierMission["paymentStatus"],
    totalGnf: Number(order.total_gnf),
    codAmountGnf:
      job.cod_amount_gnf === null ? null : Number(job.cod_amount_gnf),
    dropoffCommune: addressField(job.dropoff_address, "commune"),
    dropoffQuartier: addressField(job.dropoff_address, "quartier"),
    dropoffLandmark: addressField(job.dropoff_address, "landmark"),
    dropoffPhone: addressField(job.dropoff_address, "phone"),
    createdAt: job.created_at,
  };
}

export function buildMissions(
  jobs: RawJob[],
  orders: RawOrder[],
): CourierMission[] {
  const ordersById = new Map(orders.map((order) => [order.id, order]));
  return jobs.flatMap((job) => {
    const order = ordersById.get(job.order_id);
    return order ? [toCourierMission(job, order)] : [];
  });
}

function describeError(error: unknown, fallback: string): string {
  const message = (error as { message?: unknown } | null)?.message;
  if (typeof message === "string" && message.trim().length > 0) {
    return message;
  }
  return fallback;
}

/**
 * Missions du livreur connecté. Les policies RLS limitent déjà les lignes
 * à ses affectations : aucun filtre côté client n'est utilisé comme sécurité.
 */
export async function fetchAssignedMissions(): Promise<CourierMission[]> {
  if (!isBackendConfigured) {
    throw new Error("Backend non configuré.");
  }

  const { data: jobData, error: jobError } = await supabase
    .from("delivery_jobs")
    .select("id, order_id, status, cod_amount_gnf, dropoff_address, created_at")
    .in("status", ACTIVE_DELIVERY_STATUSES)
    .order("created_at", { ascending: true });

  if (jobError) {
    throw new Error(describeError(jobError, "Missions indisponibles."));
  }

  const jobs = (jobData ?? []) as RawJob[];
  if (jobs.length === 0) return [];

  const { data: orderData, error: orderError } = await supabase
    .from("orders")
    .select(
      "id, total_gnf, payment_method, payment_status, delivery_status, delivery_address_snapshot, created_at",
    )
    .in(
      "id",
      jobs.map((job) => job.order_id),
    );

  if (orderError) {
    throw new Error(describeError(orderError, "Commandes indisponibles."));
  }

  return buildMissions(jobs, (orderData ?? []) as RawOrder[]);
}

export async function advanceDelivery(
  jobId: string,
  status: DeliveryStatus,
  note?: string,
): Promise<void> {
  if (!isBackendConfigured) {
    throw new Error("Backend non configuré.");
  }

  const { error } = await supabase.rpc("courier_advance_delivery", {
    p_job_id: jobId,
    p_status: status,
    p_note: note ?? null,
  });

  if (error) {
    throw new Error(describeError(error, "Mise à jour impossible."));
  }
}

export interface CashCollectionResult {
  orderId: string;
  collectedGnf: number;
  paymentStatus: string;
  orderStatus: string;
  reference: string | null;
  alreadyConfirmed: boolean;
}

/** Encaissement COD confirmé par le serveur, jamais par l'écran seul. */
export async function confirmCashCollection(
  jobId: string,
  collectedGnf: number,
): Promise<CashCollectionResult> {
  if (!isBackendConfigured) {
    throw new Error("Backend non configuré.");
  }

  const { data, error } = await supabase.rpc("confirm_cash_collection", {
    p_job_id: jobId,
    p_collected_gnf: collectedGnf,
  });

  if (error) {
    throw new Error(describeError(error, "Encaissement impossible."));
  }

  const payload = (data ?? {}) as Record<string, unknown>;
  return {
    orderId: String(payload.order_id ?? ""),
    collectedGnf: Number(payload.collected_gnf ?? collectedGnf),
    paymentStatus: String(payload.payment_status ?? "cash_collected"),
    orderStatus: String(payload.order_status ?? "completed"),
    reference:
      typeof payload.reference === "string" ? payload.reference : null,
    alreadyConfirmed: payload.already_confirmed === true,
  };
}
