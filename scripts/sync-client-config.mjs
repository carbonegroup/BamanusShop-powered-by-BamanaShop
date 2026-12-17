#!/usr/bin/env node
/**
 * Sync the single client configuration (config/client.config.json) into each
 * client-facing application surface.
 *
 * Usage:
 *   node scripts/sync-client-config.mjs          # write generated modules
 *   node scripts/sync-client-config.mjs --check  # fail if generated files are stale
 *
 * The generated modules are committed so Next.js and Metro never need to import
 * files outside of their own project root.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import prettier from "prettier";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(__dirname, "..");
const CONFIG_PATH = resolve(PROJECT_ROOT, "config/client.config.json");

const SURFACES = [
  { app: "customer", path: "apps/customer/src/config/client.ts" },
  { app: "pro", path: "apps/pro/src/config/client.ts" },
  { app: "storefront", path: "apps/storefront/src/config/client.ts" },
  { app: "merchantAdmin", path: "apps/merchant-admin/src/config/client.ts" },
];

function assertValidConfig(config) {
  const problems = [];
  const client = config.client ?? {};
  const branding = config.branding ?? {};
  const apps = config.apps ?? {};

  if (typeof client.id !== "string" || !/^[a-z0-9-]+$/.test(client.id)) {
    problems.push("client.id must be kebab-case");
  }
  if (typeof client.name !== "string" || client.name.length === 0) {
    problems.push("client.name is required");
  }
  if (typeof client.legalName !== "string" || client.legalName.length === 0) {
    problems.push("client.legalName is required");
  }
  if (typeof client.country !== "string" || !/^[A-Z]{2}$/.test(client.country)) {
    problems.push("client.country must be an ISO 3166-1 alpha-2 code");
  }
  if (
    typeof client.currency !== "string" ||
    !/^[A-Z]{3}$/.test(client.currency)
  ) {
    problems.push("client.currency must be an ISO 4217 code");
  }
  if (
    typeof client.timezone !== "string" ||
    client.timezone.length === 0
  ) {
    problems.push("client.timezone is required");
  }
  for (const key of ["primaryColor", "secondaryColor"]) {
    if (
      typeof branding[key] !== "string" ||
      !/^#[0-9A-Fa-f]{6}$/.test(branding[key])
    ) {
      problems.push(`branding.${key} must be a hex color`);
    }
  }
  for (const surface of ["storefront", "customer", "pro", "merchantAdmin"]) {
    const app = apps[surface];
    if (!app?.name || !app?.bundleId) {
      problems.push(`apps.${surface}.name and apps.${surface}.bundleId are required`);
    }
  }

  if (problems.length > 0) {
    throw new Error(
      `Invalid client configuration (${CONFIG_PATH}):\n- ${problems.join("\n- ")}`,
    );
  }
}

function renderModule(config, surface) {
  const body = JSON.stringify(config, null, 2);
  return `// AUTO-GENERATED FILE — do not edit by hand.
// Source: config/client.config.json
// Regenerate with: pnpm run sync:client-config
import type { ClientConfig } from "@bamanashop/contracts";

export const clientConfig = ${body} satisfies ClientConfig;

export const client = clientConfig.client;
export const branding = clientConfig.branding;
export const brandColors = {
  primary: branding.primaryColor,
  secondary: branding.secondaryColor,
} as const;
export const appConfig = clientConfig.apps.${surface};
export const appName = appConfig.name;
`;
}

async function main() {
  const check = process.argv.includes("--check");
  const config = JSON.parse(await readFile(CONFIG_PATH, "utf-8"));
  assertValidConfig(config);

  let stale = false;

  for (const { app, path } of SURFACES) {
    const target = resolve(PROJECT_ROOT, path);
    const source = renderModule(config, app);
    const formatted = await prettier.format(source, { parser: "typescript" });

    let current = null;
    try {
      current = await readFile(target, "utf-8");
    } catch {
      current = null;
    }

    if (current === formatted) {
      console.log(`up to date: ${path}`);
      continue;
    }

    if (check) {
      stale = true;
      console.error(`stale: ${path}`);
      continue;
    }

    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, formatted, "utf-8");
    console.log(`generated: ${path}`);
  }

  if (check && stale) {
    console.error(
      "\nGenerated client config is out of date. Run: pnpm run sync:client-config",
    );
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
