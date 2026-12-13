/**
 * Adaptateur Orange Money Webpay.
 *
 * IMPORTANT — statut de vérification :
 *   Ce code n'a PAS été exécuté contre l'API Orange Money (pas d'accès
 *   marchand ni de sandbox à ce jour). Les noms de champs suivent la
 *   documentation publique Webpay, mais l'endpoint et le contrat exacts
 *   doivent être confirmés avec Orange Guinée avant activation réelle.
 *
 *   Tant que ENABLE_ORANGE_MONEY != "true" et que les identifiants ne sont
 *   pas fournis, aucun appel réseau n'est effectué et aucun paiement n'est
 *   marqué payé. Le client affiche un état « non activé » honnête.
 */

export interface OrangeMoneyConfig {
  baseUrl: string;
  tokenUrl: string;
  merchantKey: string;
  merchantSecret: string;
  notifUrl: string;
  returnUrl: string;
  cancelUrl: string;
}

export interface InitiationResult {
  paymentUrl: string | null;
  payToken: string | null;
  notifToken: string | null;
  providerStatus: string;
  raw: Record<string, unknown>;
}

export function readConfig(): OrangeMoneyConfig | null {
  const baseUrl = Deno.env.get("ORANGE_MONEY_BASE_URL");
  const merchantKey = Deno.env.get("ORANGE_MONEY_MERCHANT_KEY");
  const merchantSecret = Deno.env.get("ORANGE_MONEY_MERCHANT_SECRET");
  const notifUrl = Deno.env.get("ORANGE_MONEY_NOTIF_URL");

  if (!baseUrl || !merchantKey || !merchantSecret || !notifUrl) return null;

  return {
    baseUrl: baseUrl.replace(/\/+$/, ""),
    tokenUrl:
      Deno.env.get("ORANGE_MONEY_TOKEN_URL") ??
      "https://api.orange.com/oauth/v3/token",
    merchantKey,
    merchantSecret,
    notifUrl,
    returnUrl:
      Deno.env.get("ORANGE_MONEY_RETURN_URL") ?? "bamanashop://payment/return",
    cancelUrl:
      Deno.env.get("ORANGE_MONEY_CANCEL_URL") ?? "bamanashop://payment/cancel",
  };
}

async function getAccessToken(config: OrangeMoneyConfig): Promise<string> {
  const basic = btoa(`${config.merchantKey}:${config.merchantSecret}`);
  const response = await fetch(config.tokenUrl, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });

  if (!response.ok) {
    throw new Error(`Orange Money token HTTP ${response.status}`);
  }

  const payload = (await response.json()) as { access_token?: string };
  if (!payload.access_token) {
    throw new Error("Orange Money: access_token manquant");
  }
  return payload.access_token;
}

export async function initiateOrangeMoneyPayment(params: {
  config: OrangeMoneyConfig;
  amountGnf: number;
  orderId: string;
  paymentId: string;
}): Promise<InitiationResult> {
  const token = await getAccessToken(params.config);

  const response = await fetch(`${params.config.baseUrl}/webpayment`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      merchant_key: params.config.merchantKey,
      currency: "GNF",
      order_id: params.orderId,
      amount: params.amountGnf,
      reference: params.paymentId,
      lang: "fr",
      return_url: params.config.returnUrl,
      cancel_url: params.config.cancelUrl,
      notif_url: params.config.notifUrl,
    }),
  });

  const raw = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;

  if (!response.ok) {
    throw new Error(
      `Orange Money webpayment HTTP ${response.status}: ${
        typeof raw.message === "string" ? raw.message : "échec prestataire"
      }`,
    );
  }

  return {
    paymentUrl: typeof raw.payment_url === "string" ? raw.payment_url : null,
    payToken: typeof raw.pay_token === "string" ? raw.pay_token : null,
    notifToken: typeof raw.notif_token === "string" ? raw.notif_token : null,
    providerStatus: "PENDING",
    raw,
  };
}
