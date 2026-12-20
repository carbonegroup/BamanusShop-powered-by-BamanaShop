# Bamanus Shop - etat Supabase (2026-12-20)

Reprise du travail commence par un autre agent le 2026-12-20
(conversation "Lier Bamanashop a Supabase"). Donnees fictives uniquement,
paiements simules, Orange Money desactive.

## Verifie le 2026-12-20

- Repo : `config/client.config.json` pointait encore sur le faux
  `projectRef` `bamanusdemoproject01`. Corrige dans cette branche vers
  `qsdjdsqhhvqeyrilscia`, modules generes resynchronises (remplacement
  deterministe, equivalent a `pnpm run sync:client-config` pour ce champ).
- Repo : migrations versionnees `0001` a `0009` seulement.
- Repo : `.env.mobile` absent et gitignore (normal). Ajoute
  `.env.mobile.example` avec l'URL reelle ; la cle anon publique reste a
  remplir localement, elle n'est pas recuperable sans acces Management API.
- Projet Supabase `qsdjdsqhhvqeyrilscia` : l'API repond (401 sans cle,
  pas un 404), donc le projet existe et repond.
- Acces Management API du terminal : 403 sur ce projet (le jeton connecte
  n'a pas les privileges sur ce projet). Impossible de verifier de
  l'interieur : migrations appliquees, RLS, seed, Edge Functions.

## Affirme par l'agent precedent, NON verifie

- Migrations `0001`-`0012` appliquees, RLS 26/26 tables, seed
  (7 categories, 2 livreurs, 3 regles de commission), Edge Functions
  `decode-receipt` / `initiate-payment` / `payment-webhook` deployees,
  lectures catalogue anon OK.
- Les migrations `0010`-`0012` ne sont pas dans le repo et ne peuvent pas
  etre recuperees fidelement sans acces a la base. Ne pas les reinventer :
  les exporter depuis la base (`supabase db pull` ou dump du schema
  `supabase_migrations`) des qu'un acces suffisant est disponible.

## Reste a faire (plan exact)

1. Donner au terminal un acces Supabase couvrant ce projet (ou fournir la
   cle anon publique + un export des migrations 0010-0012).
2. Verifier en base : migrations appliquees, RLS active sur toutes les
   tables publiques, seed, fonctions deployees, lectures anon du catalogue.
3. Versionner les migrations 0010-0012 exportees, sans les reecrire.
4. Creer les buckets Storage prevus par la config : `products`,
   `receipts`, `delivery-proofs`, `avatars`, avec policies RLS.
5. Donnees demo fictives : 1 boutique demo + produits demo (seed versionne).
6. Comptes Auth de test fictifs ; OTP SMS : aucun fournisseur configure,
   a decider (rester en mode mock ou brancher un fournisseur).
7. Remplir `.env.mobile` local, builder Customer + Pro, retester sur
   Galaxy A17 (apres le retest du fix crash PR #12, branche separee).
