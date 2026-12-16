#!/usr/bin/env node

/**
 * Check Master Update — Détecte si une mise à jour du master est disponible pour un fork.
 *
 * Usage:
 *   npx tsx scripts/check-master-update.ts [path/to/source-version.json]
 *
 * Ne modifie rien : uniquement de l'information.
 * Aucun secret n'est requis (git ls-remote public).
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { execSync } from "child_process";

const __filename = fileURLToPath(import.meta.url);
const __dirname = resolve(__filename, "..");
const PROJECT_ROOT = resolve(__dirname, "..");

interface SourceVersion {
  masterRepo: string;
  sourceCommit: string;
  sourceTag?: string;
  forkedAt: string;
  clientSlug: string;
}

function loadSourceVersion(path: string): SourceVersion {
  if (!existsSync(path)) {
    throw new Error(`Source version file not found: ${path}`);
  }
  return JSON.parse(readFileSync(path, "utf-8")) as SourceVersion;
}

function getLatestMasterTag(repo: string): string | null {
  try {
    const output = execSync(`git ls-remote --tags https://github.com/${repo}.git`, {
      encoding: "utf-8",
      timeout: 30000,
    });
    const tags = output
      .split("\n")
      .map((line) => line.trim().split(/\s+/)[1])
      .filter(Boolean)
      .filter((ref) => ref.startsWith("refs/tags/v"))
      .map((ref) => ref.replace("refs/tags/", "").replace("^{}", ""))
      .sort();
    return tags.length > 0 ? tags[tags.length - 1] : null;
  } catch {
    return null;
  }
}

function getMasterCommitsSince(repo: string, since: string): string[] {
  try {
    const output = execSync(
      `git ls-remote https://github.com/${repo}.git main`,
      { encoding: "utf-8", timeout: 30000 },
    );
    const remoteMain = output.trim().split(/\s+/)[0];
    if (remoteMain === since) return [];
    return [remoteMain];
  } catch {
    return [];
  }
}

function main(): void {
  const args = process.argv.slice(2);
  const versionPath =
    args[0] ?? resolve(PROJECT_ROOT, "docs/fork-trace/source-version.json");

  console.log("🔍 Checking for master updates...\n");

  let source: SourceVersion;
  try {
    source = loadSourceVersion(versionPath);
  } catch (err) {
    console.error(`❌ ${err instanceof Error ? err.message : String(err)}`);
    console.log("\nCreate docs/fork-trace/source-version.json with:");
    console.log(JSON.stringify(
      {
        masterRepo: "sudomarc/BamanaShop",
        sourceCommit: "<sha>",
        sourceTag: "v2.0.0",
        forkedAt: new Date().toISOString(),
        clientSlug: "<client>",
      },
      null,
      2,
    ));
    process.exit(1);
  }

  console.log(`   Client: ${source.clientSlug}`);
  console.log(`   Master repo: ${source.masterRepo}`);
  console.log(`   Source commit: ${source.sourceCommit}`);
  console.log(`   Source tag: ${source.sourceTag ?? "none"}\n`);

  const latestTag = getLatestMasterTag(source.masterRepo);
  console.log(`   Latest master tag: ${latestTag ?? "none (or unreachable)"}\n`);

  if (latestTag && source.sourceTag && latestTag !== source.sourceTag) {
    console.log(`⚠️  Update available: ${source.sourceTag} → ${latestTag}`);
    console.log("   Review the changelog and create a PR master → fork.");
    console.log("   See docs/master-to-fork-update-strategy.md\n");
  } else if (latestTag === source.sourceTag) {
    console.log("✅ Fork is up to date with master tag.\n");
  } else {
    console.log("ℹ️  Could not determine tag difference (network or no tags).\n");
  }

  // Write update log
  const logDir = resolve(PROJECT_ROOT, "docs/fork-trace");
  mkdirSync(logDir, { recursive: true });
  const logPath = resolve(logDir, "update-log.json");
  const log = {
    checkedAt: new Date().toISOString(),
    sourceCommit: source.sourceCommit,
    sourceTag: source.sourceTag ?? null,
    latestMasterTag: latestTag,
    updateAvailable: latestTag !== null && latestTag !== source.sourceTag,
  };
  writeFileSync(logPath, JSON.stringify(log, null, 2), "utf-8");
  console.log(`   Update log: ${logPath}\n`);
}

main();
