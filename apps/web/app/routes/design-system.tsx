import { useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  DESIGN_SYSTEM_CATALOG,
  DESIGN_SYSTEM_TOKENS,
  Dialog,
  EmptyState,
  FacetGroup,
  HighlightedText,
  Input,
  ProgressBar,
  Select,
  StatTile,
  Tabs,
  Textarea
} from "@regen-ops/design-system";

export function meta() {
  return [
    { title: "Design System · Conservation Layer · regen-ops" },
    { name: "description", content: "Protected UI tokens, Radix primitives, and conservation rules." }
  ];
}

export default function DesignSystemShowcaseRoute() {
  const [activeFacets, setActiveFacets] = useState<string[]>(["SEV1"]);

  function toggleFacet(value: string) {
    setActiveFacets((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  }

  return (
    <div className="space-y-8">
      <div className="space-y-1 border-b border-line-subtle pb-4">
        <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
          Protected Zone · packages/design-system
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
          UI Conservation Layer
        </h1>
        <p className="max-w-3xl text-sm text-ink-secondary">
          Disposable feature grains compose exclusively from these conserved primitives and Tailwind
          v4 semantic tokens. ESLint guardrails reject raw form tags, inline styles, and rogue
          color classes inside <code>packages/features/*</code>.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-muted">
          Semantic Color Tokens
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {DESIGN_SYSTEM_TOKENS.map((item) => (
            <Card key={item.token}>
              <CardContent className="flex items-center gap-3 py-3">
                <span
                  className="h-9 w-9 shrink-0 rounded-md border border-line-strong"
                  style={{ backgroundColor: item.hex }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="font-mono text-xs font-semibold text-ink-primary">{item.token}</p>
                  <p className="font-mono text-[11px] text-ink-muted">{item.hex}</p>
                  <p className="truncate text-xs text-ink-secondary">{item.usage}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Actions, Badges &amp; Highlights</CardTitle>
            <CardDescription>High-contrast operational states and safe OpenSearch marks.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button variant="primary">Primary Action</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Danger</Button>
              <Dialog
                title="Radix Accessible Dialog"
                description="Focus-trapped modal built on @radix-ui/react-dialog."
                trigger={<Button variant="secondary">Open Dialog</Button>}
              >
                <p className="text-sm text-ink-secondary">
                  Dialogs in disposable grains automatically inherit keyboard dismissal and backdrop
                  styling from the conservation layer.
                </p>
              </Dialog>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge tone="danger">SEV1 · OPEN</Badge>
              <Badge tone="warning">SEV2 · INVESTIGATING</Badge>
              <Badge tone="info">SEV3 · MITIGATED</Badge>
              <Badge tone="success">RESOLVED · Within SLA</Badge>
              <Badge tone="neutral">SEV4 · CLOSED</Badge>
            </div>
            <p className="text-sm text-ink-secondary">
              Safe highlight parser:{" "}
              <HighlightedText snippet="Checkout <em>timeout</em> recovered in <em>us-east-1</em>." />
            </p>
            <Alert variant="warning" title="Governance Guardrail">
              SEV1 resolution requires a postmortem summary (&ge;20 chars) and commander or LEAD role.
            </Alert>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Form Primitives &amp; Facets</CardTitle>
            <CardDescription>Auto-associated labels, hints, and pressed toggle buttons.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label="Query" placeholder="Search incidents..." hint="Supports BM25 terms" />
              <Select
                label="Severity"
                options={[
                  { value: "SEV1", label: "SEV1" },
                  { value: "SEV2", label: "SEV2" },
                  { value: "SEV3", label: "SEV3" }
                ]}
              />
            </div>
            <Textarea label="Postmortem summary" rows={2} placeholder="Root cause and mitigation..." />
            <FacetGroup
              title="Interactive Facet Preview"
              options={[
                { value: "SEV1", label: "SEV1", count: 2, active: activeFacets.includes("SEV1") },
                { value: "SEV2", label: "SEV2", count: 5, active: activeFacets.includes("SEV2") }
              ]}
              onToggle={toggleFacet}
            />
          </CardContent>
        </Card>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <StatTile label="Conserved Primitives" value={DESIGN_SYSTEM_CATALOG.length} tone="info" />
            <StatTile label="WCAG Violations" value={0} detail="Verified via axe-core" tone="success" />
          </div>
          <Card>
            <CardContent className="space-y-3">
              <ProgressBar label="SEV1 Load" value={2} max={16} tone="danger" valueLabel="2 / 16" />
              <ProgressBar label="Resolved" value={8} max={16} tone="success" valueLabel="8 / 16" />
            </CardContent>
          </Card>
          <Tabs
            defaultValue="tab-1"
            items={[
              {
                value: "tab-1",
                label: "Radix Tabs",
                content: (
                  <p className="text-xs text-ink-secondary">
                    Keyboard-navigable tabs backed by @radix-ui/react-tabs.
                  </p>
                )
              },
              {
                value: "tab-2",
                label: "Empty State",
                content: (
                  <EmptyState
                    title="No records"
                    description="Reusable dashed container for zero-result and 404 states."
                  />
                )
              }
            ]}
          />
        </div>

        <DataTable
          caption="Exported conserved design system components"
          rowKey={(r) => r.name}
          rows={DESIGN_SYSTEM_CATALOG}
          columns={[
            {
              id: "name",
              header: "Component",
              cell: (r) => <span className="font-mono text-xs font-semibold">{r.name}</span>
            },
            {
              id: "category",
              header: "Category",
              cell: (r) => <Badge tone="neutral">{r.category}</Badge>
            },
            {
              id: "summary",
              header: "Purpose",
              cell: (r) => <span className="text-xs text-ink-secondary">{r.summary}</span>
            }
          ]}
        />
      </section>
    </div>
  );
}
