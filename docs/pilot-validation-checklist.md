# Checklist de validation du pilote (issue #50)

Cette checklist prépare le pilote complet sur une application issue d'un fork client. Elle ne remplace pas le pilote réel, qui nécessite un projet Supabase dédié, des builds Android et des appareils réels.

## 1. Prérequis

- [ ] Fork client créé selon `docs/client-fork-procedure.md`.
- [ ] Projet Supabase dédié provisionné (région la plus proche de Conakry).
- [ ] Migrations 0001..000N appliquées, seed dev chargé.
- [ ] Secrets injectés via canal sécurisé (jamais dans Git).
- [ ] Configuration client validée (`pnpm run validate:client-config`).

## 2. Identité et configuration

- [ ] Nom, logo, couleurs du client affichés correctement (Storefront + apps).
- [ ] Bundle IDs mobiles corrects (`com.<client>.customer`, `com.<client>.pro`).
- [ ] Domaines web résolus et HTTPS actif.
- [ ] SEO/métadonnées reflètent le client.

## 3. Applications Android (sans Metro)

- [ ] APK Customer buildé (`pnpm build:customer:android`) et installé.
- [ ] APK Pro buildé (`pnpm build:pro:android`) et installé.
- [ ] Vérification : APK embarque le bundle JS, `android:debuggable=false` pour BETA/PROD.
- [ ] Aucune connexion Metro au runtime (logs ADB).

## 4. Parcours client (Storefront / Customer app)

- [ ] Navigation catalogue, recherche, filtres.
- [ ] Fiche produit, ajout au panier.
- [ ] Panier mono-boutique.
- [ ] Checkout avec adresse structurée.
- [ ] Création de commande (prix serveur, pas de confiance client).
- [ ] Confirmation et suivi de commande.
- [ ] Reçu avec code QR vérifiable.
- [ ] Paiement COD : statut `cash_due` puis `cash_collected`.
- [ ] Paiement Orange Money : sandbox uniquement, statut `paid` uniquement après webhook.

## 5. Parcours marchand (Merchant Admin / Pro app)

- [ ] Création/modification/publication de produit.
- [ ] Gestion des variantes et du stock.
- [ ] Réception d'une commande test.
- [ ] Traitement de la commande (confirmed → preparing → ready_for_pickup).
- [ ] Assignation livreur et dispatch manuel.
- [ ] Encaissement COD et mise à jour du journal financier.

## 6. Sécurité et permissions

- [ ] RLS activé sur toutes les tables exposées.
- [ ] Tests RLS (IDOR/BOLA) passés.
- [ ] Compte Pro vendeur ne voit que sa boutique.
- [ ] Compte Pro livreur ne voit que ses missions.
- [ ] Client ne voit que ses commandes.
- [ ] Aucun service-role key dans les bundles client.

## 7. Données et sauvegardes

- [ ] Sauvegarde de la base démontrée (`supabase db dump`).
- [ ] Restauration testée sur instance éphémère.
- [ ] Journal financier rapprochable (order_revenue, payment_fee, commission, courier_cost).
- [ ] Idempotence des webhooks vérifiée (replay).

## 8. Observabilité et support

- [ ] Logs accessibles (Supabase logs, Edge Functions).
- [ ] Audit logs présents pour les actions sensibles.
- [ ] Procédure de rollback documentée et testée.
- [ ] Support ticket créé et traité.

## 9. Paiements

- [ ] Aucun paiement réel sans contrat Orange Money et validation légale.
- [ ] COD testé avec données synthétiques.
- [ ] Orange Money sandbox testé (si credentials disponibles).
- [ ] Aucun wallet ni stockage de fonds clients.

## 10. Rapport Go/No-Go

À remplir après exécution :

- **Date du pilote** :
- **Version master (commit/tag)** :
- **Fork client** :
- **Résultat global** : Go / No-Go
- **Parcours validés** :
- **Écarts bloquants** :
- **Risques restants** :
- **Corrections requises avant lancement** :

## Blocages connus

- Le pilote réel nécessite un projet Supabase dédié, des builds Android et des appareils physiques.
- Les intégrations de paiement réelles nécessitent des contrats et des credentials autorisés.
- Les coûts d'hébergement et les droits du client sur le dépôt restent à valider.
