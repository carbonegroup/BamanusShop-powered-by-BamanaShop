# Stratégie de mise à jour contrôlée master → forks

## Principes

- Aucun force push, aucune réécriture d'historique, aucun merge automatique d'une PR non vérifiée.
- Chaque fork enregistre sa version source (commit du master au moment du fork).
- Les mises à jour sont proposées via des PR master → fork, jamais par synchronisation forcée.
- L'échec CI bloque la fusion et le déploiement.

## Versioning du master

- Tags sémantiques : `vMAJOR.MINOR.PATCH` (ex. `v2.1.0`).
- Changelog maintenu dans `CHANGELOG.md` à la racine du master.
- Classification des mises à jour :
  - **Sécurité** : correctif de vulnérabilité, priorité haute, PR dédiée.
  - **Patch** : correction de bug, rétrocompatible.
  - **Minor** : nouvelle fonctionnalité rétrocompatible.
  - **Major** : changement cassant (migrations DB, API), nécessite validation manuelle.

## Enregistrement de la version source d'un fork

Chaque fork conserve dans `docs/fork-trace/source-version.json` :

```json
{
  "masterRepo": "sudomarc/BamanaShop",
  "sourceCommit": "<sha>",
  "sourceTag": "v2.0.0",
  "forkedAt": "2026-12-16T00:00:00Z",
  "clientSlug": "<client>"
}
```

## Détection d'une mise à jour disponible

Script : `npx tsx scripts/check-master-update.ts`

1. Lit `sourceCommit` du fork.
2. Récupère le dernier tag du master (via `git ls-remote --tags` ou API GitHub).
3. Compare : si le master est en avance, affiche la liste des commits et la classification.
4. Ne modifie rien : uniquement de l'information.

## Génération de la PR de mise à jour

1. Créer une branche `update/master-<tag>` dans le fork.
2. Merger le master dans cette branche (merge commit, pas rebase).
3. Résoudre les conflits en préservant les personnalisations client (config, branding, secrets).
4. Pousser la branche et ouvrir une PR vers `main` du fork.
5. La PR déclenche la CI du fork (lint, typecheck, test, build, migrations).

## Migrations DB

- Les migrations sont numérotées et append-only (`0001`, `0002`, ...).
- Une mise à jour peut ajouter de nouvelles migrations ; elle ne modifie jamais une migration déjà appliquée.
- Le fork applique les nouvelles migrations via `pnpm supabase:reset` (local) ou `supabase db push` (distant).
- Les migrations incompatibles (renommage de colonne, suppression) sont classées **Major** et nécessitent une migration de données documentée.

## CI et blocage

- L'échec de la CI bloque la fusion de la PR de mise à jour.
- Les changements de sécurité sont priorisés mais passent par les mêmes contrôles (pas de bypass).
- Le déploiement n'est fait qu'après fusion et validation manuelle.

## Rollback

1. Conserver la sauvegarde de la base avant mise à jour (`supabase db dump`).
2. En cas d'échec post-déploiement : revert de la PR de mise à jour + restauration de la base.
3. Documenter l'incident dans `docs/fork-trace/`.

## États consultables

- Version source : `docs/fork-trace/source-version.json`.
- Résultats de mise à jour : `docs/fork-trace/update-log.json` (généré par le script).
- Audit : chaque mise à jour est tracée avec date, tag, résultat CI.
EOF
echo done