/**
 * POST /functions/v1/payment-webhook
 *
 * Callback prestataire. Le paiement n'est marqué payé que par confirm_payment,
 * qui est idempotent (payment_events unique sur provider_event_id) et
 * inaccessible aux clients (service_role uniquement).
 *
 * Vérification acceptée :
 *  1. Signature HMAC-SHA256 du corps brut dans `x-orange-signature`
 *     (ORANGE_MONEY_WEBHOOK_SECRET), ou
 *  2. `notif_token` identique à celui renvoyé à l'initiation du paiement.
 * Sans l'un des deux, la requête est rejetée.
 */
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  corsHeaders,
  json,
  methodNotAllowed,
  safeEqual,
} from "../_shared/http.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const PAID_STATUSES = new Set([
  "SUCCESS",
  "SUCCESSFUL",
  "COMPLETED",
  "PAID",
  "ACCEPTED",
]);

const FAILED_STATUSES = new Set([
  "FAILED",
  "FAILURE",
  "CANCELLED",
  "CANCELED",
  "EXPIRED",
  "REJECTED",
]);

async function hmacHex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payload),
  );
  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") return methodNotAllowed();

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return json({ error: "server_not_configured" }, 500);
  }

  const rawBody = await request.text();
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const reference =
    typeof payload.reference === "string" ? payload.reference : null;
  const notifToken =
    typeof payload.notif_token === "string" ? payload.notif_token : null;
  const status =
    typeof payload.status === "string" ? payload.status.toUpperCase() : "";

  if (!reference || !UUID_RE.test(reference)) {
    return json({ error: "invalid_reference" }, 400);
  }

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  const { data: payment, error: paymentError } = await adminClient
    .from("payments")
    .select("id, status, amount_gnf, provider_response")
    .eq("id", reference)
    .maybeSingle();

  if (paymentError || !payment) {
    return json({ error: "payment_not_found" }, 404);
  }

  // --- Authentification du callback -------------------------------------
  const webhookSecret = Deno.env.get("ORANGE_MONEY_WEBHOOK_SECRET");
  const signature = request.headers.get("x-orange-signature");
  let authenticated = false;

  if (webhookSecret && signature) {
    const expected = await hmacHex(webhookSecret, rawBody);
    authenticated = safeEqual(expected, signature.toLowerCase());
  }

  if (!authenticated && notifToken) {
    const stored = payment.provider_response as Record<string, unknown> | null;
    const storedToken =
      stored && typeof stored.notif_token === "string"
        ? stored.notif_token
        : null;
    authenticated = Boolean(storedToken) && safeEqual(storedToken!, notifToken);
  }

  if (!authenticated) {
    return json({ error: "invalid_signature" }, 401);
  }

  if (
    typeof payload.amount === "number" &&
    payload.amount !== payment.amount_gnf
  ) {
    return json({ error: "amount_mismatch" }, 422);
  }

  const providerEventId =
    (typeof payload.txnid === "string" && payload.txnid) ||
    (typeof payload.transaction_id === "string" && payload.transaction_id) ||
    `orange:${reference}:${status}`;

  if (PAID_STATUSES.has(status)) {
    const { error } = await adminClient.rpc("confirm_payment", {
      p_payment_id: reference,
      p_provider_event_id: providerEventId,
      p_provider_response: payload,
    });
    if (error) {
      return json({ error: "confirm_failed", message: error.message }, 500);
    }
    return json({ received: true, status: "paid" });
  }

  if (FAILED_STATUSES.has(status)) {
    const { error } = await adminClient.rpc("mark_payment_failed", {
      p_payment_id: reference,
      p_reason: `Prestataire: ${status}`,
    });
    if (error) {
      return json({ error: "fail_mark_failed", message: error.message }, 500);
    }
    return json({ received: true, status: "failed" });
  }

  // Statut intermédiaire : accusé de réception sans changement d'état.
  return json({ received: true, status: "ignored" });
});
