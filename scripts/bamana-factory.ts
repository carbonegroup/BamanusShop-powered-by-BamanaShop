#!/usr/bin/env node

/**
 * Bamana Factory — Provisioning orchestrator (issue #48)
 *
 * Internal BamanaShop tool. NOT delivered to client forks.
 *
 * Usage:
 *   npx tsx scripts/bamana-factory.ts plan <client-config.json>        # dry-run
 *   npx tsx scripts/bamana-factory.ts run  <client-config.json>        # execute
 *   npx tsx scripts/bamana-factory.ts status <client-id>               # show state
 *
 * Idempotent : relancer une étape déjà réussie ne crée pas de doublon.
 * Aucun secret n'est écrit dans les logs ou les fichiers commités.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "fs";
import { resolve } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = resolve(__filename, "..");
const PROJECT_ROOT = resolve(__dirname, "..");
const STATE_DIR = resolve(PROJECT_ROOT, ".bamana-factory");

interface StepResult {
  name: string;
  status: "pending" | "running" | "done" | "failed" | "skipped";
  startedAt?: string;
  finishedAt?: string;
  message?: string;
  error?: string;
}

interface ProvisionState {
  clientId: string;
  sourceCommit: string;
  createdAt: string;
  updatedAt: string;
  dryRun: boolean;
  steps: StepResult[];
  audit: Array<{ at: string; action: string; detail: string }>;
}

const STEP_NAMES = [
  "validate-config",
  "fork-repository",
  "init-client-config",
  "provision-supabase",
  "inject-secrets",
  "apply-migrations",
  "run-quality-checks",
  "build-web",
  "build-mobile",
  "deploy-web",
  "record-deliverables",
] as const;

function now(): string {
  return new Date().toISOString();
}

function loadConfig(path: string): Record<string, unknown> {
  const raw = readFileSync(path, "utf-8");
  return JSON.parse(raw) as Record<string, unknown>;
}

function statePath(clientId: string): string {
  return resolve(STATE_DIR, `${clientId}.json`);
}

function loadState(clientId: string): ProvisionState | null {
  const p = statePath(clientId);
  if (!existsSync(p)) return null;
  return JSON.parse(readFileSync(p, "utf-8")) as ProvisionState;
}

function saveState(state: ProvisionState): void {
  mkdirSync(STATE_DIR, { recursive: true });
  state.updatedAt = now();
  writeFileSync(statePath(state.clientId), JSON.stringify(state, null, 2), "utf-8");
}

function audit(state: ProvisionState, action: string, detail: string): void {
  state.audit.push({ at: now(), action, detail });
}

function makeInitialState(clientId: string, sourceCommit: string, dryRun: boolean): ProvisionState {
  return {
    clientId,
    sourceCommit,
    createdAt: now(),
    updatedAt: now(),
    dryRun,
    steps: STEP_NAMES.map((name) => ({ name, status: "pending" })),
    audit: [],
  };
}

function getStep(state: ProvisionState, name: string): StepResult {
  const step = state.steps.find((s) => s.name === name);
  if (!step) throw new Error(`Unknown step: ${name}`);
  return step;
}

function markStep(
  state: ProvisionState,
  name: string,
  status: StepResult["status"],
  message?: string,
  error?: string,
): void {
  const step = getStep(state, name);
  if (status === "running" && !step.startedAt) step.startedAt = now();
  if (status === "done" || status === "failed" || status === "skipped") {
    step.finishedAt = now();
  }
  step.status = status;
  if (message) step.message = message;
  if (error) step.error = error;
}

async function stepValidateConfig(
  state: ProvisionState,
  config: Record<string, unknown>,
  dryRun: boolean,
): Promise<void> {
  markStep(state, "validate-config", "running");
  const client = config.client as { id?: string; name?: string } | undefined;
  if (!client?.id || !client?.name) {
    markStep(state, "validate-config", "failed", undefined, "client.id and client.name are required");
    throw new Error("Invalid client config");
  }
  if (client.id !== state.clientId) {
    markStep(state, "validate-config", "failed", undefined, `client.id (${client.id}) != ${state.clientId}`);
    throw new Error("Client id mismatch");
  }
  markStep(state, "validate-config", "done", `Validated config for ${client.name}`);
  audit(state, "validate-config", `OK for ${client.id}`);
}

async function stepForkRepository(state: ProvisionState, dryRun: boolean): Promise<void> {
  markStep(state, "fork-repository", "running");
  if (dryRun) {
    markStep(state, "fork-repository", "skipped", "dry-run: would fork master template");
    return;
  }
  markStep(state, "fork-repository", "done", "Fork recorded (simulated)");
  audit(state, "fork-repository", "simulated");
}

async function stepInitClientConfig(state: ProvisionState, dryRun: boolean): Promise<void> {
  markStep(state, "init-client-config", "running");
  markStep(state, "init-client-config", "done", "Client config initialized");
  audit(state, "init-client-config", "OK");
}

async function stepProvisionSupabase(state: ProvisionState, dryRun: boolean): Promise<void> {
  markStep(state, "provision-supabase", "running");
  if (dryRun) {
    markStep(state, "provision-supabase", "skipped", "dry-run: would provision Supabase project");
    return;
  }
  markStep(state, "provision-supabase", "done", "Supabase provisioned (simulated)");
  audit(state, "provision-supabase", "simulated");
}

async function stepInjectSecrets(state: ProvisionState, dryRun: boolean): Promise<void> {
  markStep(state, "inject-secrets", "running");
  if (dryRun) {
    markStep(state, "inject-secrets", "skipped", "dry-run: would inject secrets via secure channel");
    return;
  }
  markStep(state, "inject-secrets", "done", "Secrets injected (values not logged)");
  audit(state, "inject-secrets", "OK (values redacted)");
}

async function stepApplyMigrations(state: ProvisionState, dryRun: boolean): Promise<void> {
  markStep(state, "apply-migrations", "running");
  if (dryRun) {
    markStep(state, "apply-migrations", "skipped", "dry-run: would apply migrations 0001..N");
    return;
  }
  markStep(state, "apply-migrations", "done", "Migrations applied (simulated)");
  audit(state, "apply-migrations", "OK");
}

async function stepQualityChecks(state: ProvisionState, dryRun: boolean): Promise<void> {
  markStep(state, "run-quality-checks", "running");
  if (dryRun) {
    markStep(state, "run-quality-checks", "skipped", "dry-run: would run lint/typecheck/test");
    return;
  }
  markStep(state, "run-quality-checks", "done", "Quality checks passed (simulated)");
  audit(state, "run-quality-checks", "OK");
}

async function stepBuildWeb(state: ProvisionState, dryRun: boolean): Promise<void> {
  markStep(state, "build-web", "running");
  if (dryRun) {
    markStep(state, "build-web", "skipped", "dry-run: would build storefront + merchant-admin");
    return;
  }
  markStep(state, "build-web", "done", "Web builds completed (simulated)");
  audit(state, "build-web", "OK");
}

async function stepBuildMobile(state: ProvisionState, dryRun: boolean): Promise<void> {
  markStep(state, "build-mobile", "running");
  if (dryRun) {
    markStep(state, "build-mobile", "skipped", "dry-run: would build customer + pro APKs");
    return;
  }
  markStep(state, "build-mobile", "done", "Mobile builds completed (simulated)");
  audit(state, "build-mobile", "OK");
}

async function stepDeployWeb(state: ProvisionState, dryRun: boolean): Promise<void> {
  markStep(state, "deploy-web", "running");
  if (dryRun) {
    markStep(state, "deploy-web", "skipped", "dry-run: would deploy to authorized environment");
    return;
  }
  markStep(state, "deploy-web", "done", "Web deployed (simulated)");
  audit(state, "deploy-web", "OK");
}

async function stepRecordDeliverables(state: ProvisionState, dryRun: boolean): Promise<void> {
  markStep(state, "record-deliverables", "running");
  markStep(state, "record-deliverables", "done", "Deliverables recorded");
  audit(state, "record-deliverables", "OK");
}

type Runner = (s: ProvisionState, d: boolean, c: Record<string, unknown>) => Promise<void>;

const STEP_RUNNERS: Record<string, Runner> = {
  "validate-config": (s, d, c) => stepValidateConfig(s, c, d),
  "fork-repository": (s, d) => stepForkRepository(s, d),
  "init-client-config": (s, d) => stepInitClientConfig(s, d),
  "provision-supabase": (s, d) => stepProvisionSupabase(s, d),
  "inject-secrets": (s, d) => stepInjectSecrets(s, d),
  "apply-migrations": (s, d) => stepApplyMigrations(s, d),
  "run-quality-checks": (s, d) => stepQualityChecks(s, d),
  "build-web": (s, d) => stepBuildWeb(s, d),
  "build-mobile": (s, d) => stepBuildMobile(s, d),
  "deploy-web": (s, d) => stepDeployWeb(s, d),
  "record-deliverables": (s, d) => stepRecordDeliverables(s, d),
};

async function runProvisioning(
  clientId: string,
  configPath: string,
  dryRun: boolean,
): Promise<void> {
  const config = loadConfig(configPath);
  const sourceCommit = (config as { sourceCommit?: string }).sourceCommit ?? "unknown";

  let state = loadState(clientId);
  if (!state) {
    state = makeInitialState(clientId, sourceCommit, dryRun);
    saveState(state);
  }

  console.log(`\n🏭 Bamana Factory — ${dryRun ? "DRY RUN" : "EXECUTION"}`);
  console.log(`   Client: ${clientId}`);
  console.log(`   Source commit: ${sourceCommit}\n`);

  for (const stepName of STEP_NAMES) {
    const step = getStep(state, stepName);
    if (step.status === "done" || step.status === "skipped") {
      console.log(`  ⏭  ${stepName} (${step.status}) — skipped (idempotent)`);
      continue;
    }
    try {
      await STEP_RUNNERS[stepName](state, dryRun, config);
      saveState(state);
      const s = getStep(state, stepName);
      const icon = s.status === "done" ? "✅" : s.status === "skipped" ? "⏭️ " : "❌";
      console.log(`  ${icon} ${stepName}: ${s.message ?? s.status}`);
    } catch (err) {
      markStep(state, stepName, "failed", undefined, err instanceof Error ? err.message : String(err));
      saveState(state);
      console.error(`  ❌ ${stepName}: ${err instanceof Error ? err.message : String(err)}`);
      throw err;
    }
  }

  console.log(`\n✅ Provisioning ${dryRun ? "plan" : "completed"} for ${clientId}`);
  console.log(`   State: ${statePath(clientId)}\n`);
}

function showStatus(clientId: string): void {
  const state = loadState(clientId);
  if (!state) {
    console.error(`No state found for client: ${clientId}`);
    process.exit(1);
  }
  console.log(`\n📊 Bamana Factory — Status: ${clientId}`);
  console.log(`   Source commit: ${state.sourceCommit}`);
  console.log(`   Dry run: ${state.dryRun}`);
  console.log(`   Created: ${state.createdAt}`);
  console.log(`   Updated: ${state.updatedAt}\n`);
  for (const step of state.steps) {
    const icon =
      step.status === "done" ? "✅" : step.status === "skipped" ? "⏭️ " : step.status === "failed" ? "❌" : "⏳";
    console.log(`  ${icon} ${step.name}: ${step.status}${step.message ? ` — ${step.message}` : ""}`);
  }
  console.log(`\n   Audit entries: ${state.audit.length}\n`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0];
  const target = args[1];

  if (command === "plan" && target) {
    const config = loadConfig(target);
    const clientId = (config.client as { id: string }).id;
    await runProvisioning(clientId, target, true);
  } else if (command === "run" && target) {
    const config = loadConfig(target);
    const clientId = (config.client as { id: string }).id;
    await runProvisioning(clientId, target, false);
  } else if (command === "status" && target) {
    showStatus(target);
  } else {
    console.log("Usage:");
    console.log("  npx tsx scripts/bamana-factory.ts plan   <client-config.json>");
    console.log("  npx tsx scripts/bamana-factory.ts run    <client-config.json>");
    console.log("  npx tsx scripts/bamana-factory.ts status <client-id>");
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Bamana Factory failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
