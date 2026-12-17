#!/usr/bin/env node

/**
 * Client Configuration Validator
 *
 * Validates the active client configuration against the shared Zod schema.
 * Requires the shared packages to be built first (pnpm run build:packages).
 *
 * Usage: pnpm run validate:client-config [path/to/client.config.json]
 */

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateClientConfig } from "../packages/contracts/dist/index.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(__dirname, "..");

function main() {
  const args = process.argv.slice(2);
  const configPath =
    args[0] || resolve(PROJECT_ROOT, "config/client.config.json");

  console.log(`Validating client configuration: ${configPath}`);
  console.log(`Project root: ${PROJECT_ROOT}`);

  try {
    const configContent = readFileSync(configPath, "utf-8");
    const config = JSON.parse(configContent);

    const result = validateClientConfig(config);

    if (result.success) {
      console.log("Configuration is valid.");
      console.log(
        `Client: ${result.data.client.name} (${result.data.client.id})`,
      );
      console.log(`Version: ${result.data.version}`);
      console.log(
        `Country: ${result.data.client.country} (${result.data.client.currency})`,
      );
      console.log("Apps: Storefront, Customer, Pro, Merchant Admin");
      console.log(
        `Supabase: ${result.data.supabase.projectRef} (${result.data.supabase.region})`,
      );
      console.log(
        `Features: COD=${result.data.features.payments.cod.enabled}, OrangeMoney=${result.data.features.payments.orangeMoney.enabled}, Delivery=${result.data.features.delivery.enabled}`,
      );
      process.exit(0);
    } else {
      console.error("Configuration validation failed:");
      for (const issue of result.error.issues) {
        const path = issue.path.join(".");
        console.error(`  - ${path}: ${issue.message}`);
      }
      process.exit(1);
    }
  } catch (error) {
    if (error instanceof SyntaxError) {
      console.error(`Invalid JSON: ${error.message}`);
    } else if (
      error instanceof Error &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      console.error(`File not found: ${configPath}`);
    } else {
      console.error(
        `Error: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    process.exit(1);
  }
}

main();
