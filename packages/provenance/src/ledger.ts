import fs from "node:fs";
import path from "node:path";
import type { ConceptualMassMetrics } from "./metrics.js";

export interface GateOutcome {
  readonly passed: boolean;
  readonly summary: string;
  readonly durationMs: number;
}

export interface RouteTelemetrySummary {
  readonly totalBackendCalls: number;
  readonly graphqlCalls: number;
  readonly opensearchCalls: number;
  readonly loadDurationMs: number;
  readonly operations: readonly string[];
}

export interface CodeHealthMetrics {
  readonly reactDoctorScore: number | null;
  readonly reactDoctorErrors: number;
  readonly reactDoctorWarnings: number;
  readonly fallowDeadCodeIssues: number;
  readonly fallowComplexityIssues: number;
  readonly fallowDuplicateClones: number;
  readonly fallowMaintainability?: number | null;
}

export interface GenerationRunRecord {
  readonly grain: string;
  readonly label: string;
  readonly timestamp: string;
  readonly driver: string;
  readonly specDigest: string;
  readonly protectedDigest: string;
  readonly allGatesPassed: boolean;
  readonly gates: {
    readonly boundaries: GateOutcome;
    readonly typecheck: GateOutcome;
    readonly lint: GateOutcome;
    readonly unitAndProperties: GateOutcome;
    readonly e2eAndA11y: GateOutcome;
  };
  readonly conceptualMass: ConceptualMassMetrics;
  readonly telemetry: RouteTelemetrySummary;
  readonly health: CodeHealthMetrics;
  readonly screenshotPath: string | null;
  readonly architectureSummary?: string;
}

export interface ComparisonReport {
  readonly grain: string;
  readonly genA: string;
  readonly genB: string;
  readonly createdAt: string;
  readonly specDigestMatch: boolean;
  readonly protectedDigestMatch: boolean;
  readonly bothPassedAllGates: boolean;
  readonly deltas: {
    readonly fileCount: number;
    readonly loc: number;
    readonly locPct: number;
    readonly maxFileLoc: number;
    readonly totalBytes: number;
    readonly exportCount: number;
    readonly graphqlCalls: number;
    readonly opensearchCalls: number;
    readonly loadDurationMs: number;
    readonly reactDoctorScore: number | null;
    readonly fallowComplexityIssues: number;
    readonly fallowDeadCodeIssues: number;
  };
  readonly runA: GenerationRunRecord;
  readonly runB: GenerationRunRecord;
}

export function getRunsDir(repoRoot: string, grain: string): string {
  return path.join(repoRoot, ".regen", "runs", grain);
}

export function getComparisonsDir(repoRoot: string): string {
  return path.join(repoRoot, ".regen", "comparisons");
}

export function saveRunRecord(repoRoot: string, record: GenerationRunRecord): string {
  const dir = getRunsDir(repoRoot, record.grain);
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, `${record.label}.json`);
  fs.writeFileSync(target, `${JSON.stringify(record, null, 2)}\n`, "utf8");
  return target;
}

export function loadRunRecord(
  repoRoot: string,
  grain: string,
  label: string
): GenerationRunRecord | null {
  const target = path.join(getRunsDir(repoRoot, grain), `${label}.json`);
  if (!fs.existsSync(target)) return null;
  return JSON.parse(fs.readFileSync(target, "utf8")) as GenerationRunRecord;
}

export function listGrainRuns(repoRoot: string, grain: string): GenerationRunRecord[] {
  const dir = getRunsDir(repoRoot, grain);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as GenerationRunRecord);
}

export function buildComparisonReport(
  runA: GenerationRunRecord,
  runB: GenerationRunRecord
): ComparisonReport {
  const locDelta = runB.conceptualMass.loc - runA.conceptualMass.loc;
  const locPct =
    runA.conceptualMass.loc > 0
      ? Math.round((locDelta / runA.conceptualMass.loc) * 1000) / 10
      : 0;

  const rdDelta =
    runA.health.reactDoctorScore !== null && runB.health.reactDoctorScore !== null
      ? runB.health.reactDoctorScore - runA.health.reactDoctorScore
      : null;

  return {
    grain: runA.grain,
    genA: runA.label,
    genB: runB.label,
    createdAt: new Date().toISOString(),
    specDigestMatch: runA.specDigest === runB.specDigest,
    protectedDigestMatch: runA.protectedDigest === runB.protectedDigest,
    bothPassedAllGates: runA.allGatesPassed && runB.allGatesPassed,
    deltas: {
      fileCount: runB.conceptualMass.fileCount - runA.conceptualMass.fileCount,
      loc: locDelta,
      locPct,
      maxFileLoc: runB.conceptualMass.maxFileLoc - runA.conceptualMass.maxFileLoc,
      totalBytes: runB.conceptualMass.totalBytes - runA.conceptualMass.totalBytes,
      exportCount: runB.conceptualMass.exportCount - runA.conceptualMass.exportCount,
      graphqlCalls: runB.telemetry.graphqlCalls - runA.telemetry.graphqlCalls,
      opensearchCalls: runB.telemetry.opensearchCalls - runA.telemetry.opensearchCalls,
      loadDurationMs:
        Math.round((runB.telemetry.loadDurationMs - runA.telemetry.loadDurationMs) * 100) / 100,
      reactDoctorScore: rdDelta,
      fallowComplexityIssues:
        runB.health.fallowComplexityIssues - runA.health.fallowComplexityIssues,
      fallowDeadCodeIssues: runB.health.fallowDeadCodeIssues - runA.health.fallowDeadCodeIssues
    },
    runA,
    runB
  };
}

function signed(n: number, suffix = ""): string {
  if (n > 0) return `+${n}${suffix}`;
  return `${n}${suffix}`;
}

export function formatComparisonMarkdown(report: ComparisonReport): string {
  const { runA, runB, deltas } = report;
  const rdScoreA = runA.health.reactDoctorScore !== null ? `${runA.health.reactDoctorScore}/100` : "n/a";
  const rdScoreB = runB.health.reactDoctorScore !== null ? `${runB.health.reactDoctorScore}/100` : "n/a";
  const rdDelta = deltas.reactDoctorScore !== null ? signed(deltas.reactDoctorScore) : "n/a";

  const lines = [
    `# Regeneration Comparison: \`${report.grain}\` (\`${report.genA}\` vs \`${report.genB}\`)`,
    "",
    `- **Compared At**: ${report.createdAt}`,
    `- **Spec & Contract Digest Match**: ${report.specDigestMatch ? "YES" : "NO"} (\`${runA.specDigest}\` vs \`${runB.specDigest}\`)`,
    `- **Protected Conservation Layer Digest Match**: ${report.protectedDigestMatch ? "YES" : "NO"} (\`${runA.protectedDigest}\` vs \`${runB.protectedDigest}\`)`,
    `- **Hard Verification Gates**: \`${report.genA}\` ${runA.allGatesPassed ? "PASS" : "FAIL"} | \`${report.genB}\` ${runB.allGatesPassed ? "PASS" : "FAIL"}`,
    "",
    "## Evaluation Gates",
    "",
    `| Gate | ${report.genA} | ${report.genB} |`,
    "| :--- | :--- | :--- |",
    `| Boundaries & Checksums | ${runA.gates.boundaries.passed ? "PASS" : "FAIL"} (${runA.gates.boundaries.summary}) | ${runB.gates.boundaries.passed ? "PASS" : "FAIL"} (${runB.gates.boundaries.summary}) |`,
    `| TypeScript 7 Strict Check | ${runA.gates.typecheck.passed ? "PASS" : "FAIL"} | ${runB.gates.typecheck.passed ? "PASS" : "FAIL"} |`,
    `| ESLint UI Conservation | ${runA.gates.lint.passed ? "PASS" : "FAIL"} | ${runB.gates.lint.passed ? "PASS" : "FAIL"} |`,
    `| Unit & Property Invariants | ${runA.gates.unitAndProperties.passed ? "PASS" : "FAIL"} (${runA.gates.unitAndProperties.summary}) | ${runB.gates.unitAndProperties.passed ? "PASS" : "FAIL"} (${runB.gates.unitAndProperties.summary}) |`,
    `| Playwright E2E + axe-core WCAG | ${runA.gates.e2eAndA11y.passed ? "PASS" : "FAIL"} (${runA.gates.e2eAndA11y.summary}) | ${runB.gates.e2eAndA11y.passed ? "PASS" : "FAIL"} (${runB.gates.e2eAndA11y.summary}) |`,
    "",
    "## Conceptual Mass, Code Health (Fallow & React Doctor) & Query Telemetry",
    "",
    `| Metric | ${report.genA} | ${report.genB} | Delta |`,
    "| :--- | ---: | ---: | ---: |",
    `| Source Files | ${runA.conceptualMass.fileCount} | ${runB.conceptualMass.fileCount} | ${signed(deltas.fileCount)} |`,
    `| Effective LOC | ${runA.conceptualMass.loc} | ${runB.conceptualMass.loc} | ${signed(deltas.loc)} (${signed(deltas.locPct, "%")}) |`,
    `| Max File LOC | ${runA.conceptualMass.maxFileLoc} | ${runB.conceptualMass.maxFileLoc} | ${signed(deltas.maxFileLoc)} |`,
    `| Source Bytes | ${runA.conceptualMass.totalBytes} | ${runB.conceptualMass.totalBytes} | ${signed(deltas.totalBytes)} |`,
    `| Exported Symbols | ${runA.conceptualMass.exportCount} | ${runB.conceptualMass.exportCount} | ${signed(deltas.exportCount)} |`,
    `| React Doctor Score | ${rdScoreA} | ${rdScoreB} | ${rdDelta} |`,
    `| React Doctor Warnings | ${runA.health.reactDoctorWarnings} | ${runB.health.reactDoctorWarnings} | ${signed(runB.health.reactDoctorWarnings - runA.health.reactDoctorWarnings)} |`,
    `| Fallow Dead-Code Issues | ${runA.health.fallowDeadCodeIssues} | ${runB.health.fallowDeadCodeIssues} | ${signed(deltas.fallowDeadCodeIssues)} |`,
    `| Fallow Complexity Hotspots | ${runA.health.fallowComplexityIssues} | ${runB.health.fallowComplexityIssues} | ${signed(deltas.fallowComplexityIssues)} |`,
    `| Fallow Duplicate Clones | ${runA.health.fallowDuplicateClones} | ${runB.health.fallowDuplicateClones} | ${signed(runB.health.fallowDuplicateClones - runA.health.fallowDuplicateClones)} |`,
    `| GraphQL Calls / Route Load | ${runA.telemetry.graphqlCalls} | ${runB.telemetry.graphqlCalls} | ${signed(deltas.graphqlCalls)} |`,
    `| OpenSearch Calls / Route Load | ${runA.telemetry.opensearchCalls} | ${runB.telemetry.opensearchCalls} | ${signed(deltas.opensearchCalls)} |`,
    `| Route Load Duration (ms) | ${runA.telemetry.loadDurationMs} | ${runB.telemetry.loadDurationMs} | ${signed(deltas.loadDurationMs, "ms")} |`,
    "",
    "## Implementation Structure Diff",
    "",
    `### \`${report.genA}\` files`,
    ...runA.conceptualMass.files.map((f) => `- \`${f.path}\` (${f.loc} LOC, ${f.bytes} B)`),
    "",
    `### \`${report.genB}\` files`,
    ...runB.conceptualMass.files.map((f) => `- \`${f.path}\` (${f.loc} LOC, ${f.bytes} B)`),
    ""
  ];

  if (runA.screenshotPath || runB.screenshotPath) {
    lines.push("## Advisory Visual Snapshots", "");
    if (runA.screenshotPath) lines.push(`- **${report.genA}**: \`${runA.screenshotPath}\``);
    if (runB.screenshotPath) lines.push(`- **${report.genB}**: \`${runB.screenshotPath}\``);
    lines.push("");
  }

  return lines.join("\n");
}

export function saveComparisonReport(
  repoRoot: string,
  report: ComparisonReport
): { jsonPath: string; markdownPath: string } {
  const dir = getComparisonsDir(repoRoot);
  fs.mkdirSync(dir, { recursive: true });
  const stem = `${report.grain}-${report.genA}-vs-${report.genB}`;
  const jsonPath = path.join(dir, `${stem}.json`);
  const markdownPath = path.join(dir, `${stem}.md`);
  fs.writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  fs.writeFileSync(markdownPath, formatComparisonMarkdown(report), "utf8");
  return { jsonPath, markdownPath };
}

export function listComparisonReports(repoRoot: string): ComparisonReport[] {
  const dir = getComparisonsDir(repoRoot);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as ComparisonReport);
}
