# BamanaShop — Roadmap produit et technique

Dernière mise à jour : 16 décembre 2026

## Cap produit verrouillé

**BamanaShop est un master template SaaS e-commerce.** Chaque application cliente est créée en **forkant ce dépôt maître**. Le fork devient une application indépendante et autonome pour ce client — pas un runtime multi-tenant partagé.

Le master template fournit **5 surfaces produit** :
- **Storefront** (web) : découverte, panier, checkout, reçus — client final
- **Customer App** (mobile) : achat, commandes, paiements, reçus, profil
- **Pro App** (mobile) : espace vendeur + espace livreur, navigation distincte par rôle
- **Merchant Admin** (web) : gestion boutique, produits, commandes, finances
- **Platform Admin** (web, **master template uniquement**) : opérations internes BamanaShop, onboarding clients, audit

Chaque fork client obtient : son projet Supabase isolé, ses builds mobiles (Customer + Pro), ses déploiements web (Storefront + Merchant Admin), sa configuration propre.

**Marché initial :** Conakry, Guinée. Devise : GNF (entiers).  
**Priorité égale :** Marchand et client ont la même priorité.  
**Pas de multi-tenant :** Chaque fork = application isolée, base dédiée, déploiements dédiés.

---

## Règles de suivi

- États : `TODO`, `IN_PROGRESS`, `BLOCKED`, `DONE`.
- Une phase n'est terminée que lorsque ses critères de sortie sont vérifiés.
- Les dépendances et blocages externes doivent être inscrits dans `STATUS.md`.
- Chaque changement passe par une branche et une Pull Request.
- L'orchestrateur tient à jour ce fichier et `STATUS.md` après chaque lot intégré.

---

## Phase 0 — Cadrage, gouvernance et réconciliation documentaire
**Statut : IN_PROGRESS** (documentation en cours de réconciliation)

- [x] Définir les 5 surfaces produit : Storefront, Customer, Pro, Merchant Admin, Platform Admin
- [x] Définir le marché initial (Conakry, GNF), panier mono-vendeur, modèle livraison partenaire
- [x] Fixer les limites de sécurité financière : pas de wallet, pas de faux paiements, pas de split-payment
- [x] Définir les périmètres d'agents (Platform, Customer, Pro, Admin/QA, Storefront)
- [x] **Réconcilier la gouvernance** : modèle SaaS fork-per-client (issue #41)
- [x] **Auditer le master template** et définir le contrat de fork (issue #42)
- [ ] Confirmer les droits d'exploitation de la marque et clarifier les attributions (NovaCreations)
- [ ] Vérifier le cadre juridique, enregistrement, obligations opérateur
- [ ] Obtenir conditions d'accès marchand et documentation technique paiements (Orange Money)
- [ ] Identifier partenaire livraison : zones, tarifs, SLA, responsabilités, modalités COD
- [ ] Définir contrats vendeurs, politique commissions, retours, remboursements, litiges

**Sortie :** Décisions externes documentées, propriétaires identifiés, gouvernance cohérente. Le développement local peut continuer.

---

## Phase 1 — Fondations du master template et contrats
**Statut : IN_PROGRESS** (workspace existant, contrats en cours)

- [x] Workspace pnpm TypeScript + scripts racine
- [x] Squelettes apps : Customer (React Native CLI), Pro (React Native CLI), Admin (Next.js)
- [x] Packages partagés : `packages/contracts` (Zod + TS), `packages/domain` (règles pures)
- [x] Supabase local/dev : migrations, types générés, RLS de base
- [x] Rôles, memberships, permissions, politiques RLS initiales
- [x] Lint, format, typecheck, tests, CI, exemples d'environnement
- [x] Seed de développement avec données fictives identifiées
- [ ] **Storefront (Next.js)** : squelette app, routing, pages catalogue/produit
- [ ] **Merchant Admin (Next.js)** : squelette app, auth, layout dashboard
- [ ] Contrats Zod complets pour toutes les entités (orders, payments, delivery, financial)
- [ ] Edge Functions template : create-order, calculate-commission, confirm-payment, transition-status
- [ ] Tests RLS automatisés (IDOR/BOLA) sur toutes les politiques
- [ ] CI/CD workflows template : lint, typecheck, test, build, Supabase migration verify

**Sortie :** Master template complet — 5 surfaces démarrent, contrats typés partagés, contrôles automatisés passent, template Supabase déployable.

---

## Phase 2 — Identité, boutiques et catalogue (master template)
**Statut : TODO**

- [ ] Authentification et profil client (email/téléphone, magic link, profil)
- [ ] Onboarding vendeur : formulaire progressif, vérification administrative, statuts
- [ ] Profils de rôle vendeur/livreur + approbation (Platform Admin)
- [ ] Boutiques, catégories, produits, images, stocks (Merchant Admin + Platform Admin)
- [ ] Recherche, filtres, fiches produits, pages boutique (Storefront + Customer App)
- [ ] Modération catégories/produits (Platform Admin)
- [ ] Tests d'isolation données entre vendeurs (RLS)

**Sortie :** Un vendeur approuvé publie un produit via Merchant Admin ; un client le découvre via Storefront/Customer App ; les autres vendeurs ne peuvent pas voir/modifier ses données privées.

---

## Phase 3 — Panier et commandes (master template)
**Statut : TODO**

- [ ] Panier mono-vendeur (MVP) — Storefront + Customer App
- [ ] Adresse structurée : commune, quartier, repère, téléphone, instructions
- [ ] Calcul serveur : sous-total, frais livraison, frais paiement, total
- [ ] Vérification/réservation atomique stock (transaction DB)
- [ ] Création idempotente commande + snapshots prix/commission
- [ ] États commande + notifications (realtime)
- [ ] Annulation, indisponibilité, retour, remboursement (workflow complet)

**Sortie :** Parcours commande fonctionne avec paiement test ou COD, sans incohérence stock ni double commande.

---

## Phase 4 — Paiements et comptabilité (master template)
**Statut : TODO**

- [ ] Modèle paiement avec adaptateurs providers (interface commune)
- [ ] COD : encaissement, responsabilité collecte, rapprochement, preuve
- [ ] Orange Money : sandbox, validation serveur callbacks/webhooks, idempotence
- [ ] Règles commission configurables + snapshots par commande
- [ ] Journal financier append-only + écritures compensatoires
- [ ] Calcul payable vendeur + coût/marge livraison
- [ ] Workflow reversement manuel : justificatif, rapprochement, marquage paid
- [ ] Tests bout-en-bout + répétition webhooks

**Sortie :** Chaque franc encaissé, dû, remboursé, reversé est traçable. Aucune intégration réelle sans contrat/accès autorisés.

---

## Phase 5 — Livraison partenaire (master template)
**Statut : TODO**

- [ ] Zones et grilles tarifaires configurables (Platform Admin)
- [ ] Missions livraison + assignation manuelle (Platform Admin)
- [ ] Pro App : tâches livreur + transitions autorisées (assignée → livrée)
- [ ] Collecte, preuve remise (photo/signature/OTP), échec, retour, incident
- [ ] Gestion COD + rapprochement espèces avec partenaire
- [ ] Historique événements + notification client
- [ ] Adaptateur API partenaire (si API documentée fournie)

**Sortie :** Commande préparée, assignée, collectée, livrée avec preuves et responsabilité identifiables.

---

## Phase 6 — Merchant Admin + Platform Admin + Exploitation (master template)
**Statut : TODO**

- [ ] **Merchant Admin** : dashboard vendeur (ventes, commandes, stocks, payables, support)
- [ ] **Platform Admin** : vue consolidée (commandes, vendeurs, catalogue, paiements, livraisons)
- [ ] Support, litiges, annulations, remboursements (les deux admins)
- [ ] Audit actions administratives sensibles (Platform Admin)
- [ ] Rapports GMV, commissions, marges, échecs, reversements en attente
- [ ] Gestion rôles staff + permissions minimales (Platform Admin)
- [ ] Sauvegardes, observabilité, alertes, procédures incident

**Sortie :** L'équipe BamanaShop exploite le pilote sans accès direct à la base de production ; le marchand gère sa boutique via Merchant Admin.

---

## Phase 7 — Provisioning et Fork Automation (Bamana Factory)
**Statut : TODO** (issue #48, #49)

- [ ] **Bamana Factory** : provisioning automatisé projet client
  - Création projet Supabase + migrations + Edge Functions + RLS
  - Génération config client (brand, bundle IDs, domaines, feature flags)
  - Build mobile apps (Customer + Pro) avec config client
  - Déploiement web (Storefront + Merchant Admin) sur infrastructure client
- [ ] **Mises à jour master → forks** : stratégie additive, diff, tests, PR automatisée
- [ ] Provisioning manuel documenté (premier fork client — issue #47)
- [ ] Tests bout-en-bout sur fork client réel (Android device, réseau mobile)

**Sortie :** Nouveau client provisionné en < 1h, fork opérationnel, builds validés, déploiement prêt.

---

## Phase 8 — Pilote fermé Conakry (premier fork client réel)
**Statut : TODO** (issue #47, #50)

- [ ] Test complet sur Android réel + réseau mobile variable
- [ ] Revue sécurité, RLS, secrets (audit complet)
- [ ] Vérification textes contractuels, politiques, mentions légales
- [ ] Vérification parcours client-vendeur-livreur-support bout-en-bout
- [ ] Onboarder petit groupe vendeurs/partenaires vérifiés
- [ ] Exécuter commandes pilotes avec suivi financier réel autorisé
- [ ] Corriger incidents avant toute ouverture publique

**Sortie :** Go/no-go formel basé sur commandes livrées, paiements rapprochés, reversements prouvés, support opérationnel.

---

## Phase 9 — Lancement et extension
**Statut : TODO**

- [ ] Publication contrôlée apps mobiles (Play Store / distribution privée)
- [ ] Acquisition vendeurs et clients
- [ ] Suivi indicateurs : GMV, commandes, panier moyen, conversion, commission nette, livraison réussie, litiges, reversements
- [ ] Optimisation coûts logistiques
- [ ] Panier multi-vendeurs, intégrations logistiques avancées, autres paiements (post-validation)
- [ ] Extension géographique après validation modèle Conakry

**Sortie :** Activité mesurable, rentable par commande après coûts, reproductible.

---

## Ordre de démarrage immédiat (master template)

1. **Orchestrateur** : workspace, scripts racine, CI minimale, conventions intégration
2. **Agent Platform** : contrats TypeScript, modèle données initial, auth, rôles, RLS, Edge Functions template
3. **Agent Customer** : squelette Customer App + premiers écrans catalogue/panier
4. **Agent Pro** : squelette Pro App + navigation par rôle (seller/courier)
5. **Agent Admin & QA** : Platform Admin + Merchant Admin + socle tests/QA
6. **Agent Storefront** : squelette Storefront Next.js + pages catalogue/produit/checkout
7. Intégrer workstreams progressivement ; **pas de paiement réel** pendant cette itération