# BamanaShop — Spécification produit

Version : 2.0 · 16 décembre 2026

> **Note importante :** Cette spécification décrit les fonctionnalités du **master template BamanaShop**. Chaque application cliente est créée en **forkant ce dépôt maître**. Le fork devient une application indépendante et autonome pour ce client — pas un runtime multi-tenant partagé.

## 1. But

Fournir un **master template SaaS e-commerce** permettant de créer, par fork, des applications e-commerce indépendantes pour chaque client. Chaque client obtient :
- Sa propre application Storefront (web client)
- Sa propre application Customer (mobile)
- Sa propre application Pro (mobile vendeur + livreur)
- Son propre Merchant Admin (web gestionnaire)
- Son propre projet Supabase isolé (PostgreSQL, Auth, Storage, Realtime, Edge Functions)
- Ses propres builds mobiles et déploiements web

**Marché initial :** Conakry, Guinée. Devise : GNF (entiers, pas de fractionnel).  
**Priorité égale :** L'expérience marchand et l'expérience client ont la même priorité. Aucune n'est une surface secondaire.

---

## 2. Surfaces produit (livrées dans chaque fork client)

### 2.1 Storefront — Web client
Application web destinée aux acheteurs finaux.
- Inscription, connexion, profil et téléphone
- Découverte des catégories, boutiques et produits
- Recherche, filtres et fiches produits
- Panier mono-vendeur pour le MVP
- Adresses structurées : commune, quartier, repère, instructions
- Récapitulatif clair : produits, livraison, total
- Paiement COD et Orange Money (lorsque l'accès marchand est validé)
- Historique, suivi, annulation selon règles, signalement et support

### 2.2 Customer App — Mobile acheteur
Application mobile React Native (Community CLI + React Navigation).
- Mêmes fonctionnalités que le Storefront, optimisées mobile
- Reçus scannables (QR codes) pour preuve d'achat
- Paiement mobile (Orange Money) et COD
- Notifications push pour suivi commande

### 2.3 Pro App — Mobile vendeur + livreur
Une seule application mobile, navigation et permissions distinctes par rôle.

#### Espace Vendeur
- Onboarding, informations de boutique, statut de vérification
- Gestion produits, photos, prix, stocks
- Réception et traitement des commandes
- Préparation et signalement « prêt à collecter »
- Historique ventes, commissions, sommes à reverser
- Demandes de support et incidents

#### Espace Livreur
- Profil et statut d'approbation
- Liste missions assignées
- Infos strictement nécessaires : collecte et livraison
- Transitions : assignée, acceptée, collectée, en route, livrée, échec/retour
- Preuve de livraison (photo, signature, OTP) et incident
- Déclaration espèces collectées (si contrat partenaire prévoit ce flux)

**Rôle unifié :** Un même compte peut avoir vendeur et livreur, mais chaque action vérifie le rôle, le statut d'approbation et la ressource ciblée côté serveur. Les partenaires de livraison peuvent être des organisations multi-livreurs ; le modèle rattache les comptes à un partenaire sans donner accès aux données des autres.

### 2.4 Merchant Admin — Web gestionnaire (par client)
Interface Next.js pour le commerçant.
- Tableau de bord : ventes, commandes, stocks, payables
- Gestion produits, catégories, images, prix, stocks
- Réception, confirmation, préparation, expédition commandes
- Historique commissions, frais, montants dus
- Demandes de support, incidents, remboursements
- Configuration boutique : horaires, zones livraison, frais

### 2.5 Platform Admin — Web interne BamanaShop (master template only)
**Non livré dans les forks clients.** Outil interne BamanaShop pour :
- Validation/suspension vendeurs et livreurs (onboarding)
- Gestion catégories, produits, modération globales
- Dispatch manuel et gestion partenaires logistiques
- Configuration versionnée commissions et tarifs
- Rapprochement paiements/COD, journal financier, reversements, litiges
- Support, audit, indicateurs
- Provisioning clients (Bamana Factory)

---

## 3. Rôles

- `customer` : client final (acheteur)
- `seller` : opérateur d'une boutique
- `courier` : livreur assigné à des missions
- `partner_manager` : responsable d'un partenaire logistique
- `admin` / `staff` : équipe interne BamanaShop (Platform Admin uniquement)

Les rôles privilégiés ne dépendent **jamais** de métadonnées modifiables par l'utilisateur. Les autorisations sont administrées côté serveur et vérifiées par RLS / fonctions Edge.

---

## 4. Flux principal (par fork client)

1. Le vendeur approuvé publie un produit et un stock disponible.
2. Le client parcourt le catalogue (Storefront ou Customer App) et ajoute des produits d'une seule boutique.
3. Au checkout, le backend revalide le prix, le statut du produit et le stock.
4. Le backend calcule les montants, crée la commande et réserve/décrémente le stock de façon atomique.
5. Le vendeur accepte ou refuse selon les règles de disponibilité.
6. À la préparation, Platform Admin assigne manuellement un partenaire ou un livreur habilité.
7. Le livreur collecte, transporte et confirme la remise ou signale un échec.
8. Le paiement est confirmé par une preuve fiable ; COD est rapproché avec la personne qui a encaissé.
9. Les commissions, frais, coûts et montants dus sont journalisés.
10. Le reversement vendeur est enregistré avec référence et justificatif.

---

## 5. Commandes et états séparés

Ne pas créer un statut unique mélangeant commande, paiement, livraison et reversement.

- **Commande** : `pending`, `confirmed`, `preparing`, `ready_for_pickup`, `completed`, `cancelled`, `returned`
- **Paiement** : `pending`, `requires_action`, `paid`, `failed`, `cash_due`, `cash_collected`, `refunded`, `partially_refunded`, `under_review`
- **Livraison** : `unassigned`, `assigned`, `accepted`, `picked_up`, `in_transit`, `delivered`, `failed`, `returned`
- **Reversement** : `pending`, `payable`, `processing`, `paid`, `on_hold`, `disputed`

Les transitions doivent être validées côté serveur et historisées.

---

## 6. Règles commerciales MVP

- Une commande concerne un seul vendeur (panier mono-vendeur).
- Le vendeur définit le prix ; la plateforme affiche les frais avant confirmation.
- Les commissions sont configurables par catégorie, vendeur ou règle générale.
- Chaque commande conserve un snapshot du taux et des montants utilisés.
- La livraison est facturée selon une grille validée et visible avant checkout.
- Le dispatch est manuel dans Platform Admin.
- COD et Orange Money sont des cibles fonctionnelles ; activation conditionnée aux contrats, accès marchands, documentation et tests.
- **Aucun wallet**, aucune conservation de fonds, aucun split-payment automatique.
- Produits interdits ou soumis à autorisation : validation appropriée requise.

---

## 7. Hors périmètre MVP

- Panier multi-vendeurs et sous-commandes automatiques
- Flotte logistique propre
- Optimisation d'itinéraire avancée
- Intégration API de coursiers non documentée
- Split-payment automatique
- Wallet client ou vendeur
- Crédit, paiement fractionné, BNPL
- Extension multi-pays
- Publicité et abonnement vendeur
- Recommandations personnalisées avancées

---

## 8. Modèle fork par client (nouveau)

### Master Template (ce dépôt)
Contient toutes les surfaces produit, packages partagés, template Supabase, CI/CD, documentation.

### Fork Client
Chaque client fork le master template → dépôt privé indépendant.
- Configuration propre : marque, couleurs, logos, bundle IDs, domaines
- Projet Supabase dédié (isolation complète)
- Builds mobiles et déploiements web propres
- Feature flags et personnalisations client

### Outils internes BamanaShop (NON livrés)
- Bamana Factory (provisioning automatisé)
- Client onboarding et gestion
- Platform Admin opérations
- Analytics cross-client (si applicable)

---

## 9. Critères d'acceptation

Le MVP doit démontrer un parcours complet **dans un fork client** :
- Client, vendeur approuvé, livreur autorisé
- Commande, preuve de livraison, paiement rapproché
- Montant vendeur calculé correctement
- Tests : permissions, doubles soumissions, webhooks répétés, stocks concurrents, annulations, remboursements, livraisons échouées