# BamanaShop — Architecture technique

Version : 2.0 · 16 décembre 2026

> **Note importante :** Cette architecture décrit le **master template BamanaShop**. Chaque application cliente est créée en **forkant ce dépôt maître**. Le fork devient une application indépendante — pas un runtime multi-tenant partagé.

## 1. Architecture du Master Template

Monorepo TypeScript géré par pnpm workspaces :

```
BamanaShop (master template)
├── apps/
│   ├── customer/          # Customer mobile app (React Native CLI + React Navigation)
│   ├── pro/               # Pro mobile app (React Native CLI + React Navigation) — seller + courier
│   ├── admin/             # Platform Admin (Next.js) — internal BamanaShop operations
│   ├── merchant-admin/    # Merchant Admin (Next.js) — per-client store management
│   └── storefront/        # Storefront (Next.js) — customer-facing web
├── packages/
│   ├── contracts/         # Shared Zod schemas & TypeScript types
│   └── domain/            # Shared business logic & pure calculations
├── supabase/              # Supabase template (migrations, Edge Functions, RLS, tests)
└── .github/workflows/     # CI/CD workflows (template for client forks)
```

**L'orchestrateur** (root) possède : `package.json`, `pnpm-workspace.yaml`, `tsconfig.json`, CI workflows, configuration partagée.

---

## 2. Modèle Fork par Client

### Master Template (ce dépôt)
- Contient toutes les surfaces produit, packages partagés, template Supabase, CI/CD
- Développé et maintenu par l'équipe BamanaShop
- Évolution via branches/PR sur `main`

### Fork Client (un par client)
Chaque client fork le master template → dépôt privé indépendant.
- **Isolation complète** : projet Supabase dédié, builds dédiés, déploiements dédiés
- **Configuration client** : marque, couleurs, logos, bundle IDs, domaines, feature flags
- **Évolution indépendante** : le client peut diverger ou pull les mises à jour du master

### Outils Internes BamanaShop (NON livrés aux forks)
- **Bamana Factory** : provisioning automatisé des projets clients
- **Platform Admin** : onboarding clients, gestion, audit, analytics cross-client
- **Outils de migration** : scripts de mise à jour master → forks

---

## 3. Backend (Template Supabase)

Chaque fork client provisionne son **projet Supabase dédié** :

- **PostgreSQL** : schéma complet avec RLS activé sur toutes les tables exposées
- **Auth** : email/téléphone, OAuth, magic links — configuration par client
- **Storage** : buckets pour images produits, reçus, preuves de livraison
- **Realtime** : abonnements pour suivi commandes, statuts livraison
- **Edge Functions** : mutations métier sécurisées (voir §4)

**Clés** : Clés publiques (anon) dans les apps clientes ; clés service-role, secrets paiement, secrets webhook **uniquement côté serveur** (Edge Functions, Platform Admin).

---

## 4. Fonctions Métier Sécurisées (Edge Functions)

Toutes les mutations sensibles passent par des fonctions côté serveur :

- Créer une commande et réserver le stock (transaction atomique)
- Calculer le prix, la commission, les frais
- Confirmer un paiement via événement vérifié (webhook idempotent)
- Effectuer une transition de commande / livraison / paiement
- Enregistrer un remboursement ou un reversement
- Créer une écriture de journal financier (append-only)

**Règle d'or** : Ne jamais faire confiance au prix, rôle, commission, total, statut paiement ou statut livraison envoyés par le client. Tout est revalidé côté serveur.

---

## 5. Autorisation et RLS

- **RLS activé** sur chaque table exposée au client
- **Clients** : lecture seule de leurs profils, adresses, paniers, commandes
- **Vendeurs** : lecture/écriture de leur boutique, produits, stock, commandes de leur boutique
- **Livreurs** : lecture de leurs missions assignées + données strictement nécessaires
- **Partners** : limité à leur organisation et leurs missions
- **Staff/Rôles privilégiés** : gérés via tables/claims contrôlés par le backend, **jamais** dans `user_metadata` modifiable par l'utilisateur
- **Politiques UPDATE** : `USING` (ancienne appartenance) + `WITH CHECK` (nouvelle appartenance)
- **Vues** : `security_invoker` quand disponible ; jamais contourner RLS
- **Tests IDOR/BOLA** : obligatoires pour chaque nouvelle politique

---

## 6. Modèle Financier

- **Montants** : GNF entiers (pas de float). `bigint` en base ; conversion chaîne sûre aux frontières JSON si > `Number.MAX_SAFE_INTEGER`
- **Séparation stricte** par commande :
  - Montant produits
  - Frais client livraison
  - Frais paiement
  - Commission plateforme
  - Coût partenaire / marge livraison
  - Montant vendeur payable
  - Remboursements et ajustements
- **Snapshots** : chaque ordre garde le snapshot des prix et de la règle de commission
- **Journal financier** : append-only ; corrections par écritures compensatoires (jamais édition destructive)
- **Payable vendeur** : interne, non-wallet ; ne prouve pas réception fonds
- **Rapprochement** : bancaire / prestataire / COD obligatoire avant marquage `paid` d'un reversement

---

## 7. Paiements

### Interface Provider Indépendante
- Création intention de paiement côté serveur
- Stockage référence externe idempotente
- Validation serveur webhooks/callbacks (mécanismes officiels prestataire)
- Vérification montant, devise, référence, état
- Journalisation de chaque événement reçu
- Gestion événements dupliqués et désordonnés
- Rapprochement et reprise manuelle

### COD (Cash on Delivery)
Flux d'encaissement distinct : savoir qui détient l'espèce, quand remise, quelle preuve réconcilie.
- Responsabilité de collecte tracée
- Preuve de collecte (signature, OTP, photo)
- Rapprochement avec partenaire / livreur

### Orange Money
Désactivé tant que : accès marchand + documentation technique + tests sandbox + validation légale ne sont pas confirmés. **Ne pas inventer** les endpoints ou le protocole du prestataire.

---

## 8. Livraison

- **MVP** : dispatch manuel dans Platform Admin
- **Adaptateur** : interface d'adaptateur pour futur API partenaire (sans refaire le modèle)
- **Mission** : vendeur/collecte, destination client, partenaire, livreur, coût, frais client, événements, preuve remise, incident
- **Données livreur** : limitées au strict nécessaire (RGPD)
- **Statuts/preuves** : horodatés, attribués à un acteur

---

## 9. Données Principales (Schéma Supabase)

Tables principales (migrations `supabase/migrations/`) :

```
profiles, role_memberships, seller_profiles, courier_profiles,
delivery_partners, stores, categories, products, product_images,
inventory_movements, addresses, orders, order_items,
payments, payment_events, delivery_jobs, delivery_events,
commission_rules, financial_entries, seller_payouts, refunds,
support_tickets, audit_logs
```

Contraintes : clés étrangères, `CHECK` métier, index, idempotence, transactions pour intégrité.

---

## 10. Qualité et Observabilité

- TypeScript strict (`strict: true`)
- Validation entrées aux frontières API (Zod)
- Tests : unitaires (domaine), intégration (DB/RLS), parcours (E2E)
- Logs structurés sans données personnelles ni secrets
- Suivi erreurs, latence, webhooks, échecs livraison
- Environnements séparés : local / dev / staging / production (par fork)
- Données de seed fictives, clairement identifiées (`seed_*` prefix)
- Sauvegarde et procédure restauration vérifiées avant lancement

---

## 11. Contraintes Mobiles

- React Native Community CLI + React Navigation (**pas Expo, pas Expo Router, pas EAS, pas Expo Prebuild**)
- Projets Android Gradle versionnés dans chaque app mobile (`apps/customer/android`, `apps/pro/android`)
- Metro bundle pendant build ; **APK installé ne doit jamais requérir Metro à runtime**
- DEV APK : bundle embarqué, `debuggable=true`, dev support désactivé
- BETA/PROD APK : bundle embarqué, `debuggable=false`, signature release
- Tests ADB obligatoires : installation, logs, fonctionnement sans Metro

---

## 12. Décisions Provisoires (À Valider)

- Versions compatibles : React Native CLI, React Navigation, Next.js, Supabase CLI
- Pas de Redis, microservices, orchestration complexe avant besoin mesuré
- Configuration client : fichier `client.config.json` + variables d'environnement
- Stratégie mise à jour master → forks : manuelle d'abord, puis automatisée (Bamana Factory)