/**
 * POST /functions/v1/initiate-payment
 * Body: { orderId: string, phone: string }
 *
 * Sécurité :
 *  - JWT obligatoire : l'utilisateur ne peut initier que SA commande
 *    (vérifié par prepare_mobile_payment côté base).
 *  - Le montant et le statut viennent de la base, jamais du client.
 *  - Sans configuration prestataire, aucun paiement n'est marqué payé ;
 *    la réponse indique explicitement `configured: false`.
 */
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json, methodNotAllowed } from "../_shared/http.ts";
import {
  initiateOrangeMoneyPayment,
  readConfig,
} from "../_shared/orangeMoney.ts";

interface InitiateBody {
  orderId?: string;
  phone?: string;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") return methodNotAllowed();

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = request.headers.get("Authorization");

  if (!supabaseUrl || !anonKey || !serviceKey) {
    return json({ error: "server_not_configured" }, 500);
  }
  if (!authorization) {
    return json({ error: "unauthorized" }, 401);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });

  const {
    data: { user },
    error: userError,
  } = await userClient.auth.getUser();

  if (userError || !user) {
    return json({ error: "unauthorized" }, 401);
  }

  let body: InitiateBody;
  try {
    body = (await request.json()) as InitiateBody;
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  if (!body.orderId || !UUID_RE.test(body.orderId)) {
    return json({ error: "invalid_order_id" }, 400);
  }

  if (typeof body.phone !== "string" || body.phone.length > 24) {
    return json({ error: "invalid_phone" }, 400);
  }

  // Met le paiement en attente côté serveur et renvoie les montants autoritaires.
  const { data, error } = await userClient.rpc("prepare_mobile_payment", {
    p_order_id: body.orderId,
    p_payer_phone: body.phone,
  });

  if (error) {
    return json(
      { error: "payment_prepare_failed", message: error.message },
      400,
    );
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    return json({ error: "payment_not_found" }, 404);
  }

  const result = {
    configured: false,
    paymentId: row.o_payment_id as string,
    status: row.o_status as string,
    amountGnf: Number(row.o_amount_gnf),
    receiptCode: (row.o_receipt_code as string | null) ?? null,
    paymentUrl: null as string | null,
  };

  if (result.status === "paid") {
    return json({ ...result, configured: true });
  }

  if (Deno.env.get("ENABLE_ORANGE_MONEY") !== "true") {
    return json({
      ...result,
      message:
        "Le paiement Orange Money n'est pas encore activé sur cet environnement. Aucun montant n'a été débité.",
    });
  }

  const config = readConfig();
  if (!config) {
    return json({
      ...result,
      message:
        "Configuration Orange Money incomplète. Aucun montant n'a été débité.",
    });
  }

  try {
    const provider = await initiateOrangeMoneyPayment({
      config,
      amountGnf: result.amountGnf,
      orderId: body.orderId,
      paymentId: result.paymentId,
    });

    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false },
    });

    const { error: recordError } = await adminClient.rpc(
      "record_payment_provision",
      {
        p_payment_id: result.paymentId,
        p_external_reference: provider.payToken,
        p_provider_status: provider.providerStatus,
        p_provider_response: {
          ...provider.raw,
          payment_url: provider.paymentUrl,
          notif_token: provider.notifToken,
        },
      },
    );

    if (recordError) {
      return json(
        { error: "payment_provision_not_saved", message: recordError.message },
        500,
      );
    }

    return json({
      ...result,
      configured: true,
      paymentUrl: provider.paymentUrl,
      message: provider.paymentUrl
        ? "Confirmez le paiement dans l'application Orange Money, puis actualisez le statut."
        : "Paiement initié. Confirmez-le sur votre téléphone puis actualisez.",
    });
  } catch (providerError) {
    return json(
      {
        ...result,
        configured: true,
        error: "provider_unavailable",
        message:
          providerError instanceof Error
            ? providerError.message
            : "Prestataire indisponible",
      },
      502,
    );
  }
});
