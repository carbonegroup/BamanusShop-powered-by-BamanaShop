# Edge Functions BamanaShop

Ces fonctions ne sont **pas déployées** par cette modification. Elles sont
versionnées pour que le parcours paiement/reçu ait un contrat serveur réel.

| Fonction           | Rôle                                                                                         | JWT    |
| ------------------ | -------------------------------------------------------------------------------------------- | ------ |
| `initiate-payment` | met le paiement en attente via `prepare_mobile_payment`, puis appelle Orange Money si activé | requis |
| `payment-webhook`  | vérifie la signature/token du callback, puis `confirm_payment` (idempotent)                  | non    |
| `decode-receipt`   | décode une photo de QR de reçu côté serveur et vérifie le code                               | requis |

## Variables d'environnement

```
SUPABASE_URL
SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
ENABLE_ORANGE_MONEY=false
ORANGE_MONEY_BASE_URL=
ORANGE_MONEY_TOKEN_URL=
ORANGE_MONEY_MERCHANT_KEY=
ORANGE_MONEY_MERCHANT_SECRET=
ORANGE_MONEY_WEBHOOK_SECRET=
ORANGE_MONEY_NOTIF_URL=
ORANGE_MONEY_RETURN_URL=bamanashop://payment/return
ORANGE_MONEY_CANCEL_URL=bamanashop://payment/cancel
```

## Règles invariantes

- Aucun paiement n'est marqué `paid` sans appel de `confirm_payment` par le
  webhook (service_role).
- `prepare_mobile_payment` ne fait que passer le paiement en
  `requires_action` ; le client ne peut pas écrire `payments.status`.
- Le webhook est idempotent : `payment_events(payment_id, provider_event_id)`
  est unique, un callback rejoué ne crée pas de seconde écriture.
- `decode-receipt` réutilise les droits RLS/RPC de l'utilisateur : un reçu
  n'est renvoyé qu'au propriétaire, au vendeur de la boutique ou à un admin.

## Statut de vérification

L'adaptateur Orange Money (`_shared/orangeMoney.ts`) suit la documentation
publique Webpay mais **n'a pas été exécuté** : aucun accès marchand ni sandbox
n'est disponible sur cette machine. Les endpoints et champs doivent être
confirmés avec Orange Guinée avant toute activation en production.
