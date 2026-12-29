# BamanaShop — État du projet

Mise à jour : 29 décembre 2026 (revue 3 cycles, branche review-3-cycles-2026-12-29)

## Références vérifiées

- Dépôt : `carbonegroup/BamanusShop-powered-by-BamanaShop` (fork client Bamanus du master `sudomarc/BamanaShop`)
- Branche principale : `main`
- HEAD de `main` vérifié : `8b05c42` (merge PR #13, lien Supabase Bamanus). PR #12 (crash démarrage Galaxy A17) : draft ouverte, retest sur appareil toujours en attente.
- Monorepo pnpm présent : `apps/customer`, `apps/pro`, `apps/admin`, `apps/merchant-admin`, `apps/storefront`, `packages/contracts`, `packages/domain`, `supabase`.
- PR #40 (Dependabot updates) : **MERGED** — CI passing avec pnpm minimumReleaseAge policy
- PR #29 (garde d'accès Pro selon rôles approuvés) : intégrée à `main`
- PR #30 (candidature Pro multi-activité) : fermée (superseded by new model)
- PR #31 (chemin `apksigner`) : fermée (superseded by new model)
- PR #28 (checkout serveur) : fermée sans merge ; changements non intégrés
- **Documentation réconciliée** (PR en cours) : AGENTS.md, CLAUDE.md, README.md, PRODUCT_SPEC.md, ARCHITECTURE.md, ROADMAP.md alignés sur modèle SaaS fork-per-client

## État de `main` (fork Bamanus, hérité du master template)

| Domaine | État vérifié | Limite actuelle |
|---|---|---|
| Workspace | Présent, pnpm 12.21.0 | Frontières packages vérifiées à chaque changement |
| Supabase | Migrations `0001` à `0009` versionnées | `0010`-`0012` affirmées appliquées mais NON versionnées/vérifiées : à exporter depuis la base, jamais réinventer (voir docs/BAMANUS_SUPABASE_STATUS.md) |
| Contracts | Zod v4 schemas + TS types | Tests passent (62 tests) |
| Domain | Règles métier pures | Tests passent (68 tests) |
| Customer App | React Native CLI + Navigation | Parcours catalogue/panier ; checkout à finaliser |
| Pro App | React Native CLI + Navigation | Auth + garde d'accès rôles ; onboarding à refaire |
| Platform Admin | Next.js présent | Dashboard interne ; auth + onboarding workflow à construire |
| Merchant Admin | Next.js squelette | À construire (Phase 2) |
| Storefront | Next.js squelette | À construire (Phase 1) |
| Paiements | Modèles + Edge Functions template | Aucune intégration réelle ; sandbox Orange Money non configuré |
| Livraison | Modèles partenaires/zones + missions | Aucun contrat partenaire confirmé |
| Android | Workflow build APK + `apksigner` path fixé | Build DEV validé ; BETA/PROD non testés |
| CI/CD | GitHub Actions : lint, typecheck, test, build, Supabase verify | Template pour forks clients |

## Documentation (Réconciliation en cours — Issue #41, #42)

| Document | État | Notes |
|---|---|---|
| AGENTS.md | ✅ Mis à jour | Modèle SaaS fork-per-client, 5 surfaces, fork boundaries |
| CLAUDE.md | ✅ Mis à jour | Master template vs client fork, legacy storefront préservé |
| README.md | ✅ Mis à jour | Architecture fork-per-client, attribution NovaCreations |
| PRODUCT_SPEC.md | ✅ Mis à jour | v2.0 — fork-per-client, 5 surfaces, priorité égale |
| ARCHITECTURE.md | ✅ Mis à jour | v2.0 — fork-per-client, template Supabase, Bamana Factory |
| ROADMAP.md | ✅ Mis à jour | Phases 0-9, fork automation, Bamana Factory |
| STATUS.md | 🔄 En cours | Ce fichier |

## Travail ouvert (Master Template)

### Phase 0 — Documentation & Gouvernance
- [x] Issue #41 : Réconcilier gouvernance → modèle SaaS fork-per-client
- [x] Issue #42 : Auditer master template + définir contrat fork
- [ ] Issue #41 (suite) : Valider attributions NovaCreations, cadre juridique

### Phase 1 — Fondations Master Template
- [x] Workspace pnpm, apps squelettes, packages contrats/domain
- [x] Supabase template : migrations 0001-0008, RLS, Edge Functions
- [x] CI/CD : lint, format, typecheck, test, build, Supabase verify
- [ ] **Storefront (Next.js)** : pages catalogue, produit, checkout, reçu
- [ ] **Merchant Admin (Next.js)** : auth, layout, dashboard vendeur
- [ ] Edge Functions complètes : create-order, confirm-payment, transition-status
- [ ] Tests RLS automatisés (IDOR/BOLA) sur toutes politiques

### Phase 2 — Identité, Boutiques, Catalogue
- [ ] Auth client (email/téléphone, magic link, profil)
- [ ] Onboarding vendeur + vérification admin (Platform Admin)
- [ ] Profils rôles vendeur/livreur + approbation
- [ ] Boutiques, catégories, produits, images, stocks
- [ ] Recherche, filtres, fiches produits (Storefront + Customer App)

## Prochaines actions (Ordre de priorité)

1. **Finaliser documentation** : Valider PR documentation (#41, #42) → merge sur `main`
2. **Storefront Next.js** : Implémenter pages catalogue, produit, checkout, reçu (Agent Storefront)
3. **Merchant Admin Next.js** : Auth, layout, dashboard vendeur (Agent Admin & QA)
4. **Edge Functions complètes** : create-order, confirm-payment, transition-status (Agent Platform)
5. **Tests RLS complets** : IDOR/BOLA sur toutes tables exposées (Agent Platform)
6. **Phase 2** : Auth client, onboarding vendeur, profils rôles, boutiques/produits

## Règle de mise à jour

Mettre à jour ce fichier à chaque PR intégrée : changements livrés, preuves CI, tests réellement exécutés, limites connues et prochaine action. Distinguer systématiquement :
- `main` (master template)
- Branches ouvertes / PRs
- Forks clients (hors master template)
- Intégrations externes non vérifiées (paiements, livraison, juridique)