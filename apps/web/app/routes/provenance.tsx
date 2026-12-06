import {
  findRepoRoot,
  listComparisonReports,
  listGrainRuns,
  loadManifest,
  type ComparisonReport,
  type GenerationRunRecord
} from "@regen-ops/provenance";
import {
  Alert,
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  EmptyState,
  StatTile
} from "@regen-ops/design-system";
import type { Route } from "./+types/provenance";

export function meta() {
  return [
    { title: "Provenance & Boundaries · regen-ops" },
    {
      name: "description",
      content: "Protected vs. disposable boundary manifest and gen-1 vs. gen-2 comparison ledger."
    }
  ];
}

export async function loader() {
  const repoRoot = findRepoRoot();
  const manifest = loadManifest(repoRoot);
  const comparisons = listComparisonReports(repoRoot);

  const runsByGrain: Record<string, GenerationRunRecord[]> = {};
  for (const grainId of Object.keys(manifest.disposable)) {
    runsByGrain[grainId] = listGrainRuns(repoRoot, grainId);
  }

  return {
    manifest,
    comparisons,
    runsByGrain
  };
}

function signed(n: number, suffix = ""): string {
  if (n > 0) return `+${n}${suffix}`;
  return `${n}${suffix}`;
}

function ComparisonCard({ report }: { report: ComparisonReport }) {
  const { runA, runB, deltas } = report;

  const metricRows = [
    {
      id: "files",
      metric: "Source Files",
      a: String(runA.conceptualMass.fileCount),
      b: String(runB.conceptualMass.fileCount),
      delta: signed(deltas.fileCount)
    },
    {
      id: "loc",
      metric: "Effective LOC",
      a: String(runA.conceptualMass.loc),
      b: String(runB.conceptualMass.loc),
      delta: `${signed(deltas.loc)} (${signed(deltas.locPct, "%")})`
    },
    {
      id: "maxFileLoc",
      metric: "Largest File LOC",
      a: String(runA.conceptualMass.maxFileLoc),
      b: String(runB.conceptualMass.maxFileLoc),
      delta: signed(deltas.maxFileLoc)
    },
    {
      id: "bytes",
      metric: "Source Bytes",
      a: `${runA.conceptualMass.totalBytes} B`,
      b: `${runB.conceptualMass.totalBytes} B`,
      delta: signed(deltas.totalBytes, " B")
    },
    {
      id: "rd-score",
      metric: "React Doctor Score",
      a: runA.health.reactDoctorScore !== null ? `${runA.health.reactDoctorScore}/100` : "n/a",
      b: runB.health.reactDoctorScore !== null ? `${runB.health.reactDoctorScore}/100` : "n/a",
      delta: deltas.reactDoctorScore !== null ? signed(deltas.reactDoctorScore) : "n/a"
    },
    {
      id: "fallow-complexity",
      metric: "Fallow Complexity Hotspots",
      a: String(runA.health.fallowComplexityIssues),
      b: String(runB.health.fallowComplexityIssues),
      delta: signed(deltas.fallowComplexityIssues)
    },
    {
      id: "fallow-dead",
      metric: "Fallow Dead-Code Issues",
      a: String(runA.health.fallowDeadCodeIssues),
      b: String(runB.health.fallowDeadCodeIssues),
      delta: signed(deltas.fallowDeadCodeIssues)
    },
    {
      id: "gql",
      metric: "GraphQL Calls / Route Load",
      a: String(runA.telemetry.graphqlCalls),
      b: String(runB.telemetry.graphqlCalls),
      delta: signed(deltas.graphqlCalls)
    },
    {
      id: "os",
      metric: "OpenSearch Calls / Route Load",
      a: String(runA.telemetry.opensearchCalls),
      b: String(runB.telemetry.opensearchCalls),
      delta: signed(deltas.opensearchCalls)
    },
    {
      id: "dur",
      metric: "Route Load Duration (ms)",
      a: `${runA.telemetry.loadDurationMs}ms`,
      b: `${runB.telemetry.loadDurationMs}ms`,
      delta: signed(deltas.loadDurationMs, "ms")
    }
  ];

  return (
    <Card data-testid={`comparison-card-${report.grain}`}>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="font-mono text-base">
              {report.grain}: {report.genA} vs {report.genB}
            </CardTitle>
            <CardDescription>
              Spec digest {runA.specDigest} · Protected layer digest{" "}
              {report.protectedDigestMatch ? `${runA.protectedDigest} (unchanged)` : "DRIFTED"}
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone={report.bothPassedAllGates ? "success" : "danger"}>
              {report.bothPassedAllGates ? "All 4 Hard Gates Passed" : "Gate Failure"}
            </Badge>
            <Badge tone={report.protectedDigestMatch ? "info" : "danger"}>
              {report.protectedDigestMatch ? "Protected Layer Intact" : "Protected Drift"}
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <DataTable
          caption={`Conceptual mass and telemetry diff for ${report.grain}`}
          rowKey={(r) => r.id}
          rows={metricRows}
          columns={[
            { id: "metric", header: "Metric", cell: (r) => r.metric },
            {
              id: "a",
              header: report.genA,
              align: "right",
              cell: (r) => <span className="font-mono">{r.a}</span>
            },
            {
              id: "b",
              header: report.genB,
              align: "right",
              cell: (r) => <span className="font-mono">{r.b}</span>
            },
            {
              id: "delta",
              header: "Delta",
              align: "right",
              cell: (r) => <span className="font-mono font-semibold">{r.delta}</span>
            }
          ]}
        />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-md border border-line-subtle bg-surface-subtle/50 p-4 space-y-2">
            <p className="font-mono text-xs font-semibold text-ink-primary">
              {report.genA} Structure ({runA.conceptualMass.fileCount} files ·{" "}
              {runA.conceptualMass.loc} LOC)
            </p>
            <ul className="space-y-1 font-mono text-xs text-ink-secondary">
              {runA.conceptualMass.files.map((f) => (
                <li key={f.path}>
                  {f.path} ({f.loc} LOC)
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-md border border-line-subtle bg-surface-subtle/50 p-4 space-y-2">
            <p className="font-mono text-xs font-semibold text-ink-primary">
              {report.genB} Structure ({runB.conceptualMass.fileCount} files ·{" "}
              {runB.conceptualMass.loc} LOC)
            </p>
            <ul className="space-y-1 font-mono text-xs text-ink-secondary">
              {runB.conceptualMass.files.map((f) => (
                <li key={f.path}>
                  {f.path} ({f.loc} LOC)
                </li>
              ))}
            </ul>
          </div>
        </div>

        {runA.screenshotPath || runB.screenshotPath ? (
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Advisory Side-by-Side Visual Snapshots
            </h3>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {runA.screenshotPath ? (
                <figure className="space-y-2 rounded-md border border-line-subtle bg-surface-subtle/40 p-3">
                  <figcaption className="font-mono text-xs font-medium text-ink-secondary">
                    {report.genA} · {runA.screenshotPath}
                  </figcaption>
                  <img
                    src={`/provenance/artifact/${runA.screenshotPath}`}
                    alt={`${report.grain} ${report.genA} visual snapshot`}
                    className="w-full rounded-sm border border-line-subtle"
                  />
                </figure>
              ) : null}
              {runB.screenshotPath ? (
                <figure className="space-y-2 rounded-md border border-line-subtle bg-surface-subtle/40 p-3">
                  <figcaption className="font-mono text-xs font-medium text-ink-secondary">
                    {report.genB} · {runB.screenshotPath}
                  </figcaption>
                  <img
                    src={`/provenance/artifact/${runB.screenshotPath}`}
                    alt={`${report.grain} ${report.genB} visual snapshot`}
                    className="w-full rounded-sm border border-line-subtle"
                  />
                </figure>
              ) : null}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export default function ProvenanceRoute({ loaderData }: Route.ComponentProps) {
  const { manifest, comparisons, runsByGrain } = loaderData;
  const disposableEntries = Object.entries(manifest.disposable);
  const totalRecordedRuns = Object.values(runsByGrain).reduce((acc, list) => acc + list.length, 0);

  return (
    <div className="space-y-8">
      <div className="space-y-1 border-b border-line-subtle pb-4">
        <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
          regen.manifest.json · .regen/ Provenance Ledger
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
          Boundaries &amp; Regeneration Provenance
        </h1>
        <p className="max-w-3xl text-sm text-ink-secondary">
          Machine-enforced boundary map defining what cannot be deleted (Protected Conservation
          Layer) vs. what is explicitly burnable (Disposable Feature Grains), plus verified
          generation comparisons.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Protected Zones" value={manifest.protected.length} tone="info" />
        <StatTile label="Disposable Grains" value={disposableEntries.length} tone="warning" />
        <StatTile label="Recorded Runs" value={totalRecordedRuns} tone="neutral" />
        <StatTile
          label="Verified Comparisons"
          value={comparisons.length}
          tone={comparisons.length > 0 ? "success" : "neutral"}
        />
      </div>

      {/* Comparisons */}
      <section className="space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-muted">
          Generation Comparisons (Delete → Recreate → Verify)
        </h2>
        {comparisons.length === 0 ? (
          <EmptyState
            title="No comparisons recorded yet"
            description="Run pnpm regen:snapshot, pnpm regen:burn, regenerate a grain from .regen/briefs/, then run pnpm regen:verify and pnpm regen:compare."
          />
        ) : (
          <div className="space-y-6">
            {comparisons.map((report) => (
              <ComparisonCard
                key={`${report.grain}-${report.genA}-${report.genB}`}
                report={report}
              />
            ))}
          </div>
        )}
      </section>

      {/* Explicit Deletion Boundaries */}
      <section className="space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-muted">
          Disposable Layer — Explicitly Burnable Grains
        </h2>
        <Alert variant="warning" title="Deletion-Safe Boundaries">
          Any package listed below can be wiped via <code>pnpm regen:burn &lt;grain&gt;</code> and
          rebuilt strictly from surviving specs, contracts, design-system tokens, and black-box
          evaluation oracles.
        </Alert>
        <Card>
          <CardHeader>
            <CardTitle>Manual &amp; Automated Regeneration Options</CardTitle>
            <CardDescription>
              Every disposable grain can be burned and regenerated manually (by hand or with any
              coding agent using the compiled brief) or automated via Gemini CLI / Gemini API.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 font-mono text-xs text-ink-secondary">
            <p>1. pnpm regen:burn incident-workbench</p>
            <p>
              2. Manual (default): pnpm regen:run incident-workbench --driver manual (edit strictly
              inside burnDir using .regen/briefs/incident-workbench.md)
            </p>
            <p>
              3. Or Gemini subscription: pnpm regen:run incident-workbench --driver gemini-cli (or
              --driver gemini-api)
            </p>
            <p>
              4. Verify &amp; compare: pnpm regen:verify incident-workbench --label gen-3 &amp;&amp;
              pnpm regen:compare incident-workbench gen-1 gen-3
            </p>
          </CardContent>
        </Card>
        <DataTable
          caption="Disposable feature grains"
          rowKey={([id]) => id}
          rows={disposableEntries}
          columns={[
            {
              id: "grain",
              header: "Grain",
              cell: ([id]) => <span className="font-mono text-xs font-semibold">{id}</span>
            },
            {
              id: "burnDir",
              header: "Burnable Directory",
              cell: ([, cfg]) => <span className="font-mono text-xs">{cfg.burnDir}</span>
            },
            {
              id: "route",
              header: "Mounted Route",
              cell: ([, cfg]) => <span className="font-mono text-xs">{cfg.routePath}</span>
            },
            {
              id: "runs",
              header: "Runs",
              align: "right",
              cell: ([id]) => (
                <Badge tone={(runsByGrain[id]?.length ?? 0) > 0 ? "success" : "neutral"}>
                  {runsByGrain[id]?.length ?? 0} recorded
                </Badge>
              )
            }
          ]}
        />
      </section>

      <section className="space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-muted">
          Protected Conservation Layer — NEVER Deleted by Regeneration
        </h2>
        <DataTable
          caption="Protected conservation zones"
          rowKey={(z) => z.path}
          rows={manifest.protected}
          columns={[
            {
              id: "path",
              header: "Path",
              cell: (z) => <span className="font-mono text-xs font-semibold">{z.path}</span>
            },
            {
              id: "role",
              header: "Role",
              cell: (z) => <Badge tone="info">{z.role}</Badge>
            },
            {
              id: "desc",
              header: "Conservation Purpose",
              cell: (z) => <span className="text-xs text-ink-secondary">{z.description}</span>
            }
          ]}
        />
      </section>
    </div>
  );
}
