import { describe, expect, it } from "vitest";
import {
  buildComparisonReport,
  findRepoRoot,
  formatComparisonMarkdown,
  loadManifest,
  measureConceptualMass,
  type GenerationRunRecord
} from "./index.js";

function makeRun(label: string, loc: number, files: number, score: number): GenerationRunRecord {
  const passGate = { passed: true, summary: "ok", durationMs: 100 };
  return {
    grain: "incident-workbench",
    label,
    timestamp: "2026-12-06T09:00:00.000Z",
    driver: "manual",
    specDigest: "abc123",
    protectedDigest: "def456",
    allGatesPassed: true,
    gates: {
      boundaries: passGate,
      typecheck: passGate,
      lint: passGate,
      unitAndProperties: passGate,
      e2eAndA11y: passGate
    },
    conceptualMass: {
      fileCount: files,
      loc,
      maxFileLoc: Math.round(loc / files),
      totalBytes: loc * 32,
      exportCount: 2,
      internalImports: files - 1,
      files: [{ path: "packages/features/incident-workbench/src/index.ts", loc, bytes: loc * 32 }]
    },
    telemetry: {
      totalBackendCalls: 2,
      graphqlCalls: 1,
      opensearchCalls: 1,
      loadDurationMs: 42,
      operations: ["graphql:IncidentWorkbenchLoad", "opensearch:runbooks/_search"]
    },
    health: {
      reactDoctorScore: score,
      reactDoctorErrors: 0,
      reactDoctorWarnings: 0,
      fallowDeadCodeIssues: 0,
      fallowComplexityIssues: 0,
      fallowDuplicateClones: 0
    },
    screenshotPath: null
  };
}

describe("@regen-ops/provenance", () => {
  it("loads regen.manifest.json and measures conceptual mass of incident-workbench", () => {
    const root = findRepoRoot();
    const manifest = loadManifest(root);
    expect(manifest.protected.length).toBeGreaterThanOrEqual(10);
    expect(Object.keys(manifest.disposable)).toEqual([
      "incident-search",
      "incident-workbench",
      "ops-insights"
    ]);

    const mass = measureConceptualMass(root, manifest.disposable["incident-workbench"]!);
    expect(mass.fileCount).toBeGreaterThan(0);
    expect(mass.loc).toBeGreaterThan(50);
  });

  it("builds comparison diff and markdown report across two generations", () => {
    const report = buildComparisonReport(makeRun("gen-1", 400, 5, 94), makeRun("gen-2", 320, 3, 98));
    expect(report.specDigestMatch).toBe(true);
    expect(report.protectedDigestMatch).toBe(true);
    expect(report.deltas.loc).toBe(-80);
    expect(report.deltas.locPct).toBe(-20);
    const md = formatComparisonMarkdown(report);
    expect(md).toContain("gen-1");
    expect(md).toContain("gen-2");
    expect(md).toContain("React Doctor Score");
  });
});
