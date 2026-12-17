# Procédure de premier fork client (manuel)

Cette procédure valide le modèle de livraison BamanaShop : un fork du dépôt maître par client, avec son propre projet Supabase, ses builds et ses déploiements. Aucun runtime multi-tenant partagé.

## 1. Création du fork

1. Forker `sudomarc/BamanaShop` vers le compte propriétaire du client (organisation ou utilisateur selon la décision de propriété).
2. Nommer le dépôt de façon identifiable : `bamanashop-<client-slug>` (ex. `bamanashop-madina`).
3. Visibilité selon la décision client : par défaut **privé** jusqu'à validation légale.
4. Enregistrer le commit de départ : `git rev-parse HEAD` du master au moment du fork.
5. Ne jamais pousser de secrets dans Git.

## 2. Configuration locale

```bash
git clone https://github.com/<owner>/bamanashop-<client-slug>.git
cd bamanashop-<client-slug>
pnpm install
pnpm run build:packages
```

## 3. Backend client (Supabase)

1. Créer un nouveau projet Supabase dédié au client (région la plus proche de Conakry).
2. Récupérer `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
3. Créer un fichier `.env.local` (ignoré par Git) à la racine et dans `apps/*` si nécessaire :
   ```
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   ```
4. Appliquer les migrations dans l'ordre :
   ```bash
   pnpm supabase:start   # local, ou supabase db push pour le projet distant
   pnpm supabase:reset   # applique 0001..000N + seed dev
   ```
5. Vérifier les migrations :
   ```bash
   pnpm test:rls
   ```

## 4. Personnalisation client

Modifier uniquement la configuration client (jamais le cœur applicatif) :

- Brand : nom, logo, couleurs dans `config/client.config.json`.
- Bundle IDs mobiles : `com.<client>.customer`, `com.<client>.pro` dans `apps.customer.bundleId` / `apps.pro.bundleId`.
- Domaines web : `shop.<client>.gn`, `admin.<client>.gn`.
- Feature flags : selon le contrat client.

La configuration unique `config/client.config.json` est la source de vérité :

- Les modules `apps/*/src/config/client.ts` sont générés (ne pas éditer à la main) :
  `pnpm run sync:client-config` après toute modification de la configuration.
- `pnpm run check:client-config` vérifie en CI que les modules générés sont à jour.
- `pnpm run validate:client-config` valide la configuration contre le schéma partagé (après `pnpm run build:packages`).
- Les projets Android (`apps/customer/android`, `apps/pro/android`) lisent directement `config/client.config.json` pour `namespace`, `applicationId`, `app_name` et la version.
- Les logos/favicons web sont des assets statiques dans `apps/storefront/public/branding` et `apps/merchant-admin/public/branding` (identité de démonstration fictive pour Bamanus Shop).

Ne pas modifier `packages/contracts` ni `packages/domain` sauf via PR upstream vers le master.

## 5. Tests et builds

```bash
pnpm run lint
pnpm run format:check
pnpm run typecheck
pnpm run test
pnpm run build
```

Mobile (Android) :
```bash
pnpm build:customer:android
pnpm build:pro:android
```

Vérifier que les APKs embarquent le bundle JS et ne nécessitent pas Metro (voir `LOCAL_BUILD_INSTRUCTIONS.md`).

## 6. Déploiement web

- Storefront : déployer `apps/storefront` sur l'infrastructure client (Vercel/Netlify ou VPS).
- Merchant Admin : déployer `apps/merchant-admin`.
- Platform Admin : **ne pas déployer** (réservé au master template BamanaShop).

## 7. Validation bout-en-bout (données synthétiques)

1. Créer un compte vendeur test, attendre l'approbation (Platform Admin master).
2. Créer une boutique et des produits (Merchant Admin).
3. Créer un compte client test.
4. Passer une commande (Storefront ou Customer app) en COD.
5. Vérifier le reçu (code + QR).
6. Confirmer l'encaissement COD (Pro app livreur).
7. Vérifier le journal financier et le payable vendeur.

## 8. Trace et livrables

Conserver dans le dépôt client (dossier `docs/fork-trace/`) :
- Commit de départ du master.
- Version des migrations appliquées.
- Résultats des tests et builds (logs).
- Configuration client (sans secrets).
- Blocages et décisions en attente.

## 9. Blocages connus

- Aucun paiement réel sans contrat Orange Money et validation légale.
- Aucun déploiement production sans autorisation explicite.
- Les coûts d'hébergement, les droits du client sur le dépôt et la publication Play Store restent à décider.
