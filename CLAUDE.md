# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project: BamanaShop

**BamanaShop is a SaaS e-commerce master template.** Each client application is created by forking this master repository. The fork becomes an independent, standalone application for that specific client — not a shared multi-tenant runtime.

The legacy HTML storefront (`index.html`, `politique.html`, `utilisation.html`) is a historical demo page deployed to GitHub Pages at `https://sudomarc.github.io/BamanaShop/`. It is preserved for attribution and reference but does not represent the current product architecture.

### Stack (Master Template)
- TypeScript monorepo with pnpm workspaces
- Mobile apps: React Native Community CLI + React Navigation (no Expo)
- Web apps: Next.js (Admin, Merchant Admin, Storefront)
- Backend: Supabase (PostgreSQL, Auth, Storage, Realtime, Edge Functions) — one project per client fork
- Shared packages: `packages/contracts`, `packages/domain`

### Commands
```bash
# Install dependencies
pnpm install

# Local preview of legacy storefront (any static server)
npx serve .          # or python3 -m http.server

# Run quality checks
pnpm run lint
pnpm run format:check
pnpm run typecheck
pnpm run test

# Build packages
pnpm run build:packages

# Build Admin
pnpm --filter=@bamanashop/admin build
```

### Governance (from AGENTS.md)
- **Identity:** Preserve NovaCreations attribution; Sudomarc = technical maintainer (not brand creator)
- **Canonical URL (legacy storefront):** `https://sudomarc.github.io/BamanaShop/` — use for all canonical links, sitemap, JSON-LD on legacy pages only
- **No real payments on legacy storefront:** This is a demo storefront; do not imply functional checkout
- **Workflow:** Branch + PR to `main`; validate canonical URLs, footer credits, JSON-LD, robots.txt, sitemap before merge (legacy storefront only)
- **SEO:** Unique titles/descriptions per page; no non-canonical URLs in sitemap (legacy storefront)

### Structure (Master Template)
```
BamanaShop/
├── index.html         # Legacy storefront home page (preserved for attribution)
├── politique.html     # Legacy storefront privacy policy
├── utilisation.html   # Legacy storefront terms of use
├── apps/
│   ├── admin/         # Platform Admin (Next.js) - internal BamanaShop operations
│   ├── customer/      # Customer mobile app (React Native CLI)
│   ├── pro/           # Pro mobile app (React Native CLI) - seller + courier
│   ├── merchant-admin/# Merchant Admin (Next.js) - store management
│   └── storefront/    # Storefront (Next.js) - customer-facing web
├── packages/
│   ├── contracts/     # Shared Zod schemas and TypeScript types
│   └── domain/        # Shared business logic and calculations
├── supabase/          # Supabase template (migrations, Edge Functions, RLS, tests)
├── styles/            # Legacy storefront CSS
├── js/                # Legacy storefront JavaScript
├── res/               # Legacy storefront resources (images, etc.)
├── scripts/           # Build and validation scripts
├── docs/              # Documentation
├── robots.txt         # Legacy storefront
├── sitemap.xml        # Legacy storefront
├── AGENTS.md          # Project governance
├── CLAUDE.md          # This file
├── README.md
├── ROADMAP.md
├── STATUS.md
├── package.json
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
├── tsconfig.json
└── .github/workflows/ # CI/CD workflows (template for client forks)
```

### Verification before merge (legacy storefront only)
1. Parse all changed HTML files
2. Validate canonical URLs match `https://sudomarc.github.io/BamanaShop/`
3. Check footer credits (NovaCreations + Sudomarc)
4. Verify JSON-LD structured data reflects actual site + publisher identity
5. Validate robots.txt and sitemap.xml
6. Inspect final diff

### Master Template vs. Client Fork
- **This repository** is the master template. It contains the full product surfaces (Storefront, Customer app, Pro app, Merchant Admin, Platform Admin), shared packages, Supabase template, and CI/CD workflows.
- **Client forks** are created by forking this repository. Each fork becomes an independent application with its own Supabase project, build configuration, and deployment.
- **Internal BamanaShop tools** (Bamana Factory, client onboarding automation, Platform Admin operations) remain in the master template and are NOT delivered to client forks.