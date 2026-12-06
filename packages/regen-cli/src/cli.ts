import fs from "node:fs";
import path from "node:path";
import {
  buildComparisonReport,
  findRepoRoot,
  formatComparisonMarkdown,
  loadManifest,
  loadRunRecord,
  saveComparisonReport
} from "@regen-ops/provenance";
import { checkBoundaries, writeProtectedLock } from "./boundaries.js";
import { compileRegenerationBrief } from "./brief.js";
import { invokeRegenerationDriver, type RegenDriver } from "./drivers.js";
import { runVerificationPipeline } from "./runner.js";

function parseFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx === -1) return undefined;
  return args[idx + 1];
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const repoRoot = findRepoRoot();
  const manifest = loadManifest(repoRoot);

  switch (command) {
    case "check-boundaries": {
      const result = checkBoundaries(repoRoot);
      if (result.passed) {
        console.log(
          `[regen:check-boundaries] PASS — checked ${result.checkedFiles} disposable files; protected digest=${result.protectedDigest}`
        );
        return;
      }
      console.error(`[regen:check-boundaries] FAIL — ${result.violations.length} violation(s):`);
      for (const v of result.violations) console.error(`  - ${v}`);
      process.exit(1);
      return;
    }

    case "burn": {
      const grainId = rest[0];
      if (!grainId) {
        console.error("Usage: pnpm regen:burn <grain>");
        process.exit(1);
      }

      // Hard refusal if user passes a protected path
      const protectedMatch = manifest.protected.find(
        (z) => z.path === grainId || z.role === grainId
      );
      if (protectedMatch) {
        console.error(
          `[regen:burn] REFUSED — "${grainId}" is in the Protected Conservation Layer (${protectedMatch.path}). Protected layers cannot be burned.`
        );
        process.exit(1);
      }

      const grain = manifest.disposable[grainId];
      if (!grain) {
        console.error(
          `[regen:burn] REFUSED — "${grainId}" is not declared in regen.manifest.json disposable grains (${Object.keys(manifest.disposable).join(", ")}).`
        );
        process.exit(1);
      }

      const lock = writeProtectedLock(repoRoot, manifest);
      const { briefPath, specDigest } = compileRegenerationBrief(repoRoot, grainId);

      const burnAbs = path.resolve(repoRoot, grain.burnDir);
      if (fs.existsSync(burnAbs)) {
        fs.rmSync(burnAbs, { recursive: true, force: true });
      }
      fs.mkdirSync(burnAbs, { recursive: true });

      console.log(`[regen:burn] Burned disposable grain "${grainId}"`);
      console.log(`  - Wiped directory: ${grain.burnDir}/`);
      console.log(`  - Protected layer locked (${lock.fileCount} files, digest: ${lock.digest})`);
      console.log(`  - Spec & contract digest: ${specDigest}`);
      console.log(`  - Isolated regeneration brief: ${path.relative(repoRoot, briefPath)}`);
      console.log(`\nNext step: regenerate strictly inside ${grain.burnDir}/ from ${path.relative(repoRoot, briefPath)}, then run:`);
      console.log(`  pnpm regen:verify ${grainId} --label gen-2`);
      return;
    }

    case "snapshot":
    case "verify": {
      const grainId = rest[0];
      if (!grainId) {
        console.error(`Usage: pnpm regen:${command} <grain> --label <gen-1|gen-2>`);
        process.exit(1);
      }
      const label = parseFlag(rest, "--label") ?? (command === "snapshot" ? "gen-1" : "gen-2");
      const driver = parseFlag(rest, "--driver") ?? "manual";
      const architectureSummary = parseFlag(rest, "--summary");

      const record = await runVerificationPipeline(repoRoot, grainId, {
        label,
        driver,
        architectureSummary
      });

      if (!record.allGatesPassed) {
        process.exit(1);
      }
      return;
    }

    case "run": {
      const grainId = rest[0];
      if (!grainId) {
        console.error(
          "Usage: pnpm regen:run <grain> --driver <manual|gemini-cli|gemini-api> [--label gen-2]"
        );
        process.exit(1);
      }
      const driver = (parseFlag(rest, "--driver") ?? "manual") as RegenDriver;
      const label = parseFlag(rest, "--label") ?? "gen-2";
      const briefPath = path.join(repoRoot, ".regen", "briefs", `${grainId}.md`);
      if (!fs.existsSync(briefPath)) {
        compileRegenerationBrief(repoRoot, grainId);
      }
      await invokeRegenerationDriver(repoRoot, grainId, briefPath, driver);
      if (driver === "gemini-api") {
        const record = await runVerificationPipeline(repoRoot, grainId, { label, driver });
        if (!record.allGatesPassed) process.exit(1);
      }
      return;
    }

    case "compare": {
      const [grainId, genA, genB] = rest;
      if (!grainId || !genA || !genB) {
        console.error("Usage: pnpm regen:compare <grain> <genA> <genB>");
        process.exit(1);
      }

      const runA = loadRunRecord(repoRoot, grainId, genA);
      const runB = loadRunRecord(repoRoot, grainId, genB);
      if (!runA) {
        console.error(`Missing provenance run "${genA}" for grain "${grainId}".`);
        process.exit(1);
      }
      if (!runB) {
        console.error(`Missing provenance run "${genB}" for grain "${grainId}".`);
        process.exit(1);
      }

      const report = buildComparisonReport(runA, runB);
      const { jsonPath, markdownPath } = saveComparisonReport(repoRoot, report);
      console.log(formatComparisonMarkdown(report));
      console.log(`Saved comparison JSON -> ${path.relative(repoRoot, jsonPath)}`);
      console.log(`Saved comparison Markdown -> ${path.relative(repoRoot, markdownPath)}`);
      return;
    }

    default:
      console.error(
        `Unknown regen-cli command "${command ?? ""}". Supported: check-boundaries, snapshot, burn, run, verify, compare`
      );
      process.exit(1);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
