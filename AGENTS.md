# AGENTS.md — BamanaShop

## Product direction

**BamanaShop is a SaaS e-commerce platform built as a master template.** Each client application is created by forking this master repository. The fork becomes an independent, standalone application for that specific client — not a shared multi-tenant runtime.

The master template provides:
- **Storefront** (customer-facing web): product discovery, cart, checkout, receipts
- **Customer app** (mobile): shopping, orders, payments, receipts, profile
- **Pro app** (mobile): dual-role for sellers and couriers with distinct surfaces
- **Merchant Admin** (web): store management, products, orders, fulfillment, finances
- **Platform Admin** (web): internal BamanaShop operations, client onboarding, auditing

**Merchant experience and customer experience have equal priority.** Neither is a secondary surface; both must be production-grade.

### What this is NOT
- Not a centralized multi-vendor marketplace with shared backend
- Not a multi-tenant SaaS where all clients share one database
- Not a white-label reskin of a single deployed application

Each client fork gets its own:
- Supabase project (PostgreSQL, Auth, Storage, Realtime, Edge Functions)
- Mobile app builds (customer + pro) with client-specific bundle IDs, branding, config
- Deployment infrastructure

---

## Identity and attribution

- Keep public-facing product copy in French initially; use clear, maintainable English identifiers in code.
- Preserve the existing NovaCreations creator/distributor attribution on legacy public pages. Do not silently reassign brand ownership or authorship.
- Sudomarc is the technical repository maintainer; do not infer brand ownership from repository ownership.
- Do not remove or rewrite the legacy HTML storefront (`index.html`, `politique.html`, `utilisation.html`) until a separate migration decision is approved. It remains a non-transactional demo and must never imply that it processes real orders or payments.

---

## Product invariants (applies to each client fork)

- Initial market: Conakry, Guinea. Currency: GNF (integer minor units, no fractional amounts).
- Two mobile apps per client: Customer and Pro (seller + courier). Admin is a web dashboard.
- A Pro account can have seller, courier, or both roles. Every action and data access must be authorized by the backend; UI hiding is not security.
- MVP checkout is single-seller per order. Multi-seller cart and order splitting are out of scope until explicitly approved.
- Delivery is fulfilled by external partners. Start with manual dispatch in Admin; do not invent partner APIs.
- Initial payment targets are cash on delivery (COD) and Orange Money, subject to merchant onboarding, provider documentation, and legal approval. Other payment methods are not assumed available.
- Do not build a wallet, store customer funds, or imply automatic split settlements. Seller balances are internal payables backed by reconciled transactions, not electronic money.
- Never mark payments as paid based only on client redirects. Verify provider events server-side and make webhook handling idempotent.
- No real payment, payout, or production courier integration without approved credentials, contracts, sandbox tests, and explicit release approval.
- Each client fork is completely isolated: separate Supabase project, separate app builds, separate deployments.

---

## Architecture baseline

- TypeScript monorepo with pnpm workspaces (master template).
- Mobile apps use the React Native Community CLI and React Navigation. Expo, Expo Router, EAS Build and Expo Prebuild are prohibited.
- Android Gradle projects are versioned in each mobile app. Metro may bundle JavaScript during a build, but installed APKs must never require a Metro server at runtime.
- React Native Community CLI + React Navigation for both mobile apps; Next.js for Admin web apps.
- Supabase for PostgreSQL, Auth, Storage, Realtime and Edge Functions (one Supabase project per client fork).
- Shared contracts and domain rules belong in `packages/contracts` and `packages/domain`; trusted financial and authorization logic belongs server-side (Edge Functions).
- Enable and test RLS on every exposed table. Never put service-role keys or provider secrets in client bundles.
- Store GNF amounts as integer minor units (GNF has no fractional amount in product pricing); use safe integer/bigint handling end-to-end. Never use floating-point money arithmetic.
- Preserve immutable order price/commission snapshots and an auditable financial journal. Correct mistakes with compensating entries, not destructive edits.

---

## Mobile build constraints

- Build Android APKs with the checked-in Gradle projects and the Android SDK. Do not generate projects with Expo Prebuild.
- DEV APKs must embed the JavaScript bundle, remain Android-debuggable, and disable React Native developer support so they do not connect to Metro at runtime.
- BETA and PRODUCTION APKs must embed the JavaScript bundle and have `android:debuggable=false`.
- Install, inspect and collect logs through ADB. Never claim standalone behavior until the APK has been inspected and run without Metro.

---

## Repository workflow

- Read this file and the relevant docs before changing code.
- Work on a feature branch and use a Pull Request. Never push directly to `main`.
- Keep changes scoped and minimal. Do not overwrite another agent's files or modify files outside your assigned workstream without coordination.
- Do not commit secrets, real customer data, provider credentials, or production exports. Keep local secrets in ignored environment files and provide safe example files.
- Pin dependencies and commit the lockfile. Do not invent package scripts; inspect package manifests first.
- Add or update tests for changed behavior. Run relevant lint, typecheck, tests and build; report commands and actual results.
- Inspect `git diff` and `git status` before finishing. Never claim a check passed unless it was run.

---

## Master template vs. client fork ownership

**Master template (this repository):**
- Core product surfaces: Storefront, Customer app, Pro app, Merchant Admin, Platform Admin
- Shared packages: `packages/contracts`, `packages/domain`
- Supabase migrations, Edge Functions, RLS policies (template for client projects)
- CI/CD workflows (template for client projects)
- Configuration schemas and type definitions
- Documentation and governance

**Client fork (each client's private repository):**
- Client-specific configuration: brand, colors, logos, bundle IDs, domains
- Client-specific Supabase project URL and keys (via environment)
- Client-specific Android/iOS build configuration
- Client-specific feature flags and customizations
- Client deployment infrastructure

**Internal BamanaShop tools (NOT delivered to client forks):**
- Bamana Factory provisioning automation
- Client onboarding and management tools
- Platform Admin internal operations
- Cross-client analytics and monitoring (if any)

---

## Agent ownership boundaries (master template)

The orchestrator owns root workspace configuration, integration, CI, cross-workstream changes and final review.
1. **Platform agent**: `supabase/**`, `packages/contracts/**`, `packages/domain/**`, platform tests under `supabase/tests/**`, shared configuration.
2. **Customer app agent**: `apps/customer/**` only.
3. **Pro app agent**: `apps/pro/**` only.
4. **Admin & QA agent**: `apps/admin/**` (Platform Admin), `apps/merchant-admin/**` (Merchant Admin), `tests/**`, QA documentation under `docs/qa/**`.
5. **Storefront agent**: `apps/storefront/**` (future workstream).

Agents must not edit another workstream's paths. Coordinate shared contracts before consuming them; use typed mocks/adapters while contracts are being finalized. The orchestrator alone owns root `package.json`, `pnpm-workspace.yaml`, root TypeScript config, CI workflows and repo-wide tooling.

---

## Definition of done

A task is complete only when behavior is implemented, authorization and error states are considered, tests are added, checks are run, and the diff is reviewed. Document external blockers explicitly. A polished screen with fake success states is not a completed commerce feature.