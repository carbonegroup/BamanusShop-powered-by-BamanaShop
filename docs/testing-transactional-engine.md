# Tests du moteur transactionnel (issue #62)

## Prérequis

- Supabase CLI installé (`supabase --version`).
- Docker en cours d'exécution.
- Node.js >= 20 et pnpm >= 12.

## Démarrage de Supabase local

```bash
pnpm supabase:start
pnpm supabase:reset   # applique les migrations 0001..000N + seed dev
```

## Exécution des tests RLS

```bash
pnpm test:rls
```

Les tests sont dans `supabase/tests/rls_isolation.test.ts`. Ils vérifient :
- Isolation des données entre utilisateurs (customers, sellers, couriers, admins).
- Politiques RLS sur les tables critiques (orders, products, stores, payments, delivery_jobs, inventory_movements, financial_entries, audit_logs).
- Absence de permissions excessives.

## Tests d'intégration recommandés (à implémenter)

### place_order
1. **Idempotence** : deux appels avec la même clé d'idempotence renvoient la même commande.
2. **Prix serveur** : le client ne peut pas imposer un prix ; le total est calculé en base.
3. **Stock** : la réservation atomique empêche la survente sous concurrence.
4. **Validation** : panier vide, produit inactif, boutique inactive, adresse d'un autre utilisateur sont rejetés.

### confirm_payment
1. **Webhook replay** : le même `provider_event_id` ne déclenche pas de double confirmation.
2. **Preuve serveur** : un statut `paid` sans preuve provider ne marque pas le paiement payé.
3. **Idempotence** : `mark_payment_failed` ne change pas un paiement déjà payé.

### COD
1. **Montant exact** : `confirm_cash_collection` rejette un montant différent du dû.
2. **Idempotence** : un encaissement déjà confirmé renvoie l'état existant.
3. **Journal financier** : une seule écriture `order_revenue` par commande.

### Concurrence
1. Deux appels concurrents à `place_order` pour le même produit avec stock limité ne surventent pas.

## Blocages connus

- Supabase CLI et Docker ne sont pas disponibles dans l'environnement CI actuel (GitHub Actions les installe).
- Les tests RLS dépendent de `get_policies` RPC qui n'est pas défini dans les migrations ; à remplacer par des requêtes réelles avec contexte d'auth.
- Les tests d'intégration DB nécessitent un utilisateur authentifié et des données de seed.

## Prochaines étapes

1. Remplacer les tests d'inspection de politiques par des tests avec contexte d'auth réel.
2. Ajouter des tests d'intégration pour place_order, confirm_payment et COD.
3. Exécuter sur Supabase local et documenter les résultats.
