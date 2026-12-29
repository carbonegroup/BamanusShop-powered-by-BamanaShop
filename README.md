# BamanaShop

**BamanaShop is a SaaS e-commerce master template.** Each client application is created by forking this master repository. The fork becomes an independent, standalone application for that specific client — not a shared multi-tenant runtime.

The legacy HTML storefront (`index.html`, `politique.html`, `utilisation.html`) is a historical demo page deployed to GitHub Pages at `https://sudomarc.github.io/BamanaShop/`. It is preserved for attribution and reference but does not represent the current product architecture.

## Product Architecture (Master Template)

### Product Surfaces
- **Storefront** (web): Customer-facing product discovery, cart, checkout, receipts
- **Customer App** (mobile): Shopping, orders, payments, receipts, profile — React Native CLI
- **Pro App** (mobile): Dual-role for sellers and couriers with distinct surfaces — React Native CLI
- **Merchant Admin** (web): Store management, products, orders, fulfillment, finances — Next.js
- **Platform Admin** (web): Internal BamanaShop operations, client onboarding, auditing — Next.js

### Shared Packages
- `packages/contracts` — Shared Zod schemas and TypeScript types
- `packages/domain` — Shared business logic and calculations

### Backend Template
- `supabase/` — Supabase template (PostgreSQL migrations, Edge Functions, RLS policies, tests)

### Legacy Storefront (Preserved for Attribution)
- `index.html`, `politique.html`, `utilisation.html` — Historical demo pages
- Deployed to GitHub Pages at `https://sudomarc.github.io/BamanaShop/`
- Non-transactional demo; never implies functional checkout

## Fork-per-Client Model

Each client gets their own independent application by forking this master template:

1. **Fork** this repository to a new private repository
2. **Configure** client-specific settings (brand, colors, logos, bundle IDs, domains)
3. **Provision** a dedicated Supabase project
4. **Build** client-specific mobile apps and web deployments
5. **Deploy** independently — no shared runtime or database

**Merchant experience and customer experience have equal priority.** Neither is a secondary surface; both must be production-grade.

## Quick Start (Master Template Development)

```bash
# Install dependencies
pnpm install

# Run quality checks (pnpm test builds the shared packages first,
# so it also works from a clean clone)
pnpm run lint
pnpm run format:check
pnpm run typecheck
pnpm run test

# Build shared packages
pnpm run build:packages

# Start Supabase locally
pnpm supabase:start

# Run individual apps
pnpm --filter=@bamanashop/admin dev       # Platform Admin
pnpm --filter=@bamanashop/merchant-admin dev  # Merchant Admin
pnpm --filter=@bamanashop/customer dev    # Customer mobile app
pnpm --filter=@bamanashop/pro dev         # Pro mobile app
```

## Legacy Storefront

The legacy HTML storefront (`index.html`, `politique.html`, `utilisation.html`) is a historical demo page created by **NovaCreations**. It is deployed to GitHub Pages at `https://sudomarc.github.io/BamanaShop/`.

- **Preserved for attribution** — NovaCreations is the creator/distributor
- **Non-transactional** — No real payments or orders processed
- **Sudomarc** is the technical repository maintainer (not brand creator)

## Governance

- **Identity:** Preserve NovaCreations attribution; Sudomarc = technical maintainer (not brand creator)
- **Canonical URL (legacy):** `https://sudomarc.github.io/BamanaShop/` — used for sitemap, JSON-LD on legacy pages only
- **No real payments on legacy storefront** — Demo only
- **Workflow:** Branch + PR to `main`; validate legacy storefront canonical URLs, footer credits, JSON-LD, robots.txt, sitemap before merge
- **SEO:** Unique titles/descriptions per page; no non-canonical URLs in sitemap (legacy only)

## Documentation

- [AGENTS.md](AGENTS.md) — Project governance and agent boundaries
- [CLAUDE.md](CLAUDE.md) — Guidance for AI assistants
- [ROADMAP.md](ROADMAP.md) — Product and technical roadmap
- [STATUS.md](STATUS.md) — Current project state
- [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md) — Product specification
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Technical architecture

## License

See [LICENSE](LICENSE) for details.