import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  computeSpecAndContractDigest,
  loadManifest,
  measureConceptualMass,
  saveRunRecord,
  type CodeHealthMetrics,
  type GateOutcome,
  type GenerationRunRecord,
  type RouteTelemetrySummary
} from "@regen-ops/provenance";
import { checkBoundaries, getProtectedLockPath } from "./boundaries.js";

function runCommandSync(
  cmd: string,
  args: string[],
  cwd: string,
  env: Record<string, string | undefined> = {}
): { ok: boolean; durationMs: number; stdout: string; stderr: string; output: string } {
  const start = performance.now();
  const res = spawnSync(cmd, args, {
    cwd,
    env: { ...process.env, ...env },
    encoding: "utf8",
    stdio: "pipe"
  });
  const durationMs = Math.round(performance.now() - start);
  const stdout = res.stdout ?? "";
  const stderr = res.stderr ?? "";
  const output = `${stdout}\n${stderr}`.trim();
  return { ok: res.status === 0, durationMs, stdout, stderr, output };
}

async function waitForHttp(url: string, timeoutMs = 20_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry until ready
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function collectCodeHealthMetrics(repoRoot: string, packageDir: string): CodeHealthMetrics {
  let reactDoctorScore: number | null = null;
  let reactDoctorErrors = 0;
  let reactDoctorWarnings = 0;
  let fallowDeadCodeIssues = 0;
  let fallowComplexityIssues = 0;
  let fallowDuplicateClones = 0;
  let fallowMaintainability: number | null = null;

  const rdBin = path.join(repoRoot, "node_modules/.bin/react-doctor");
  if (fs.existsSync(rdBin)) {
    const rd = runCommandSync(
      rdBin,
      [packageDir, "-y", "--no-supply-chain", "--blocking", "none", "--json"],
      repoRoot
    );
    try {
      const parsed = JSON.parse(rd.stdout) as {
        projects?: Array<{
          score?: { score?: number } | null;
          diagnostics?: Array<{ severity?: string }>;
        }>;
      };
      const proj = parsed.projects?.[0];
      if (proj) {
        if (typeof proj.score?.score === "number") {
          reactDoctorScore = proj.score.score;
        }
        const diags = proj.diagnostics ?? [];
        reactDoctorErrors = diags.filter((d) => d.severity === "error").length;
        reactDoctorWarnings = diags.filter((d) => d.severity === "warning").length;
      }
    } catch {
      // keep nulls if output was unparseable
    }
  }

  const fallowBin = path.join(repoRoot, "node_modules/.bin/fallow");
  if (fs.existsSync(fallowBin)) {
    const fl = runCommandSync(fallowBin, ["--format", "json", packageDir], repoRoot);
    try {
      const parsed = JSON.parse(fl.stdout) as {
        check?: {
          unused_files?: unknown[];
          unused_exports?: unknown[];
          unused_types?: unknown[];
          circular_dependencies?: unknown[];
        };
        dupes?: { stats?: { clone_groups?: number } };
        health?: {
          summary?: {
            functions_above_threshold?: number;
            average_maintainability?: number;
          };
        };
      };
      fallowDeadCodeIssues =
        (parsed.check?.unused_files?.length ?? 0) +
        (parsed.check?.unused_exports?.length ?? 0) +
        (parsed.check?.unused_types?.length ?? 0) +
        (parsed.check?.circular_dependencies?.length ?? 0);
      fallowComplexityIssues = parsed.health?.summary?.functions_above_threshold ?? 0;
      fallowDuplicateClones = parsed.dupes?.stats?.clone_groups ?? 0;
      if (typeof parsed.health?.summary?.average_maintainability === "number") {
        fallowMaintainability = parsed.health.summary.average_maintainability;
      }
    } catch {
      // keep defaults if output was unparseable
    }
  }

  return {
    reactDoctorScore,
    reactDoctorErrors,
    reactDoctorWarnings,
    fallowDeadCodeIssues,
    fallowComplexityIssues,
    fallowDuplicateClones,
    fallowMaintainability
  };
}

export interface VerifyOptions {
  readonly label: string;
  readonly driver: string;
  readonly architectureSummary?: string;
}

export async function runVerificationPipeline(
  repoRoot: string,
  grainId: string,
  options: VerifyOptions
): Promise<GenerationRunRecord> {
  const manifest = loadManifest(repoRoot);
  const grain = manifest.disposable[grainId];
  if (!grain) {
    throw new Error(`Unknown disposable grain "${grainId}".`);
  }

  console.log(`\n=== Verifying disposable grain "${grainId}" (label: ${options.label}) ===`);

  // Gate 1: Boundaries & Protected Checksum Lock
  const bStart = performance.now();
  const boundaryRes = checkBoundaries(repoRoot);
  const boundariesGate: GateOutcome = {
    passed: boundaryRes.passed,
    summary: boundaryRes.passed
      ? `${boundaryRes.checkedFiles} disposable files verified; protected digest ${boundaryRes.protectedDigest}`
      : `${boundaryRes.violations.length} violation(s): ${boundaryRes.violations[0]}`,
    durationMs: Math.round(performance.now() - bStart)
  };
  console.log(
    `[1/6] Boundaries: ${boundariesGate.passed ? "PASS" : "FAIL"} — ${boundariesGate.summary}`
  );
  if (!boundaryRes.passed) {
    for (const v of boundaryRes.violations) console.error(`  - ${v}`);
  }

  // Gate 2: Typecheck (TypeScript 7)
  const tc = runCommandSync("pnpm", ["turbo", "run", "typecheck"], repoRoot);
  const typecheckGate: GateOutcome = {
    passed: tc.ok,
    summary: tc.ok ? "All workspace packages typechecked cleanly (TS 7)" : "Typecheck errors detected",
    durationMs: tc.durationMs
  };
  console.log(`[2/6] Typecheck: ${typecheckGate.passed ? "PASS" : "FAIL"} (${tc.durationMs}ms)`);
  if (!tc.ok) console.error(tc.output.slice(-2000));

  // Gate 3: ESLint UI Conservation & Boundary Lint
  const lint = runCommandSync("pnpm", ["lint"], repoRoot);
  const lintGate: GateOutcome = {
    passed: lint.ok,
    summary: lint.ok
      ? "Zero UI conservation or lint violations"
      : "ESLint conservation errors detected",
    durationMs: lint.durationMs
  };
  console.log(
    `[3/6] Lint / UI Conservation: ${lintGate.passed ? "PASS" : "FAIL"} (${lint.durationMs}ms)`
  );
  if (!lint.ok) console.error(lint.output.slice(-2000));

  // Gate 4: Black-box Vitest Contract + Property-Based Oracle Suite
  const unitSuiteRel = path.relative(
    path.join(repoRoot, "packages/evals"),
    path.join(repoRoot, grain.evalSuites.unit)
  );
  const unit = runCommandSync(
    "pnpm",
    ["--filter", "@regen-ops/evals", "exec", "vitest", "run", unitSuiteRel],
    repoRoot
  );
  const unitGate: GateOutcome = {
    passed: unit.ok,
    summary: unit.ok ? `Passed ${grain.evalSuites.unit}` : `Failed ${grain.evalSuites.unit}`,
    durationMs: unit.durationMs
  };
  console.log(
    `[4/6] Unit & Property Oracles: ${unitGate.passed ? "PASS" : "FAIL"} (${unit.durationMs}ms)`
  );
  if (!unit.ok) console.error(unit.output.slice(-2500));

  // Gate 5: Static Codebase Health (Fallow + React Doctor)
  const health = collectCodeHealthMetrics(repoRoot, grain.packageDir);
  console.log(
    `[5/6] Code Health: React Doctor=${health.reactDoctorScore ?? "n/a"}/100 (errors=${health.reactDoctorErrors}, warnings=${health.reactDoctorWarnings}) · Fallow (dead=${health.fallowDeadCodeIssues}, complexity=${health.fallowComplexityIssues}, dupes=${health.fallowDuplicateClones})`
  );

  // Gate 6: Production SSR Build + Live Mock Servers + Playwright E2E + axe-core WCAG + Telemetry + Screenshot
  const osPort = 19200;
  const gqlPort = 14001;
  const webPort = 14173;
  const telemetryPath = path.join(
    repoRoot,
    ".regen",
    "tmp",
    `${grainId}-${options.label}-telemetry.json`
  );
  const screenshotRel = `.regen/runs/${grainId}/screenshots/${options.label}.png`;
  const screenshotAbs = path.join(repoRoot, screenshotRel);
  fs.mkdirSync(path.dirname(telemetryPath), { recursive: true });
  fs.mkdirSync(path.dirname(screenshotAbs), { recursive: true });
  if (fs.existsSync(telemetryPath)) fs.rmSync(telemetryPath);

  let e2eGate: GateOutcome;
  const e2eStart = performance.now();

  const buildRes = runCommandSync("pnpm", ["--filter", "@regen-ops/web", "build"], repoRoot);
  if (!buildRes.ok) {
    e2eGate = {
      passed: false,
      summary: "apps/web React Router v8 SSR build failed",
      durationMs: Math.round(performance.now() - e2eStart)
    };
    console.error(buildRes.output.slice(-2500));
  } else {
    const osProc = spawn("pnpm", ["--filter", "@regen-ops/mock-opensearch", "start"], {
      cwd: repoRoot,
      env: { ...process.env, OPENSEARCH_PORT: String(osPort), HOST: "127.0.0.1" },
      stdio: "pipe"
    });
    const gqlProc = spawn("pnpm", ["--filter", "@regen-ops/mock-graphql", "start"], {
      cwd: repoRoot,
      env: {
        ...process.env,
        GRAPHQL_PORT: String(gqlPort),
        OPENSEARCH_URL: `http://127.0.0.1:${osPort}`,
        HOST: "127.0.0.1"
      },
      stdio: "pipe"
    });
    const webProc = spawn(
      "pnpm",
      ["--filter", "@regen-ops/web", "exec", "react-router-serve", "./build/server/index.js"],
      {
        cwd: repoRoot,
        env: {
          ...process.env,
          PORT: String(webPort),
          NODE_ENV: "production",
          GRAPHQL_URL: `http://127.0.0.1:${gqlPort}/graphql`,
          OPENSEARCH_URL: `http://127.0.0.1:${osPort}`
        },
        stdio: "pipe"
      }
    );

    try {
      await waitForHttp(`http://127.0.0.1:${osPort}/_cluster/health`);
      await waitForHttp(`http://127.0.0.1:${gqlPort}/health`);
      await waitForHttp(`http://127.0.0.1:${webPort}/design-system`);

      const e2eRel = path.relative(
        path.join(repoRoot, "packages/evals"),
        path.join(repoRoot, grain.evalSuites.e2e)
      );
      const pw = runCommandSync(
        "pnpm",
        ["--filter", "@regen-ops/evals", "exec", "playwright", "test", e2eRel],
        repoRoot,
        {
          PLAYWRIGHT_BASE_URL: `http://127.0.0.1:${webPort}`,
          GRAPHQL_BASE_URL: `http://127.0.0.1:${gqlPort}`,
          REGEN_TELEMETRY_OUT: telemetryPath,
          REGEN_SCREENSHOT_OUT: screenshotAbs
        }
      );

      e2eGate = {
        passed: pw.ok,
        summary: pw.ok
          ? `Playwright E2E + axe-core WCAG passed (${grain.evalSuites.e2e})`
          : `Playwright E2E failed (${grain.evalSuites.e2e})`,
        durationMs: Math.round(performance.now() - e2eStart)
      };
      if (!pw.ok) console.error(pw.output.slice(-3000));
    } finally {
      webProc.kill("SIGTERM");
      gqlProc.kill("SIGTERM");
      osProc.kill("SIGTERM");
    }
  }

  console.log(
    `[6/6] E2E + axe-core WCAG: ${e2eGate.passed ? "PASS" : "FAIL"} (${e2eGate.durationMs}ms)`
  );

  let telemetry: RouteTelemetrySummary = {
    totalBackendCalls: 0,
    graphqlCalls: 0,
    opensearchCalls: 0,
    loadDurationMs: 0,
    operations: []
  };
  if (fs.existsSync(telemetryPath)) {
    telemetry = JSON.parse(fs.readFileSync(telemetryPath, "utf8")) as RouteTelemetrySummary;
  }

  const conceptualMass = measureConceptualMass(repoRoot, grain);
  const specDigest = computeSpecAndContractDigest(repoRoot, grain);
  const allGatesPassed =
    boundariesGate.passed &&
    typecheckGate.passed &&
    lintGate.passed &&
    unitGate.passed &&
    e2eGate.passed;

  const record: GenerationRunRecord = {
    grain: grainId,
    label: options.label,
    timestamp: new Date().toISOString(),
    driver: options.driver,
    specDigest,
    protectedDigest: boundaryRes.protectedDigest,
    allGatesPassed,
    gates: {
      boundaries: boundariesGate,
      typecheck: typecheckGate,
      lint: lintGate,
      unitAndProperties: unitGate,
      e2eAndA11y: e2eGate
    },
    conceptualMass,
    telemetry,
    health,
    screenshotPath: fs.existsSync(screenshotAbs) ? screenshotRel : null,
    architectureSummary: options.architectureSummary
  };

  const savedPath = saveRunRecord(repoRoot, record);
  console.log(
    `\nProvenance saved -> ${path.relative(repoRoot, savedPath)} (${conceptualMass.fileCount} files, ${conceptualMass.loc} LOC, RD=${health.reactDoctorScore ?? "n/a"}/100, Fallow=${health.fallowComplexityIssues} hotspots, GQL=${telemetry.graphqlCalls}, OS=${telemetry.opensearchCalls})`
  );

  if (allGatesPassed) {
    const lockPath = getProtectedLockPath(repoRoot);
    if (fs.existsSync(lockPath)) {
      fs.rmSync(lockPath);
    }
  }

  return record;
}
