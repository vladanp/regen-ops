import { render, screen } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  EmptyState,
  FacetGroup,
  HighlightedText,
  Input,
  ProgressBar,
  Select,
  StatTile,
  Tabs,
  Textarea
} from "./index.js";

describe("@regen-ops/design-system conservation contracts", () => {
  it("passes axe-core WCAG checks across all core primitives", async () => {
    const { container } = render(
      <main>
        <h1>Design System Conservation Suite</h1>
        <Card>
          <CardHeader>
            <CardTitle>Operational Controls</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex gap-2">
                <Button variant="primary">Primary Action</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="danger">Escalate</Button>
                <Badge tone="danger">SEV1</Badge>
                <Badge tone="success">RESOLVED</Badge>
              </div>
              <Input label="Search incidents" name="q" placeholder="timeout" />
              <Textarea label="Postmortem summary" name="postmortem" />
              <Select
                label="Severity"
                name="severity"
                options={[
                  { value: "SEV1", label: "SEV1" },
                  { value: "SEV2", label: "SEV2" }
                ]}
              />
              <Alert variant="danger" title="Transition blocked">
                SEV1 incidents require a postmortem summary.
              </Alert>
              <StatTile label="Active SEV1" value={2} tone="danger" />
              <FacetGroup
                title="Severity"
                options={[{ value: "SEV1", label: "SEV1", count: 2, active: true }]}
                onToggle={vi.fn()}
              />
              <ProgressBar label="SEV1 Share" value={2} max={16} tone="danger" />
              <DataTable
                caption="Sample services"
                columns={[{ id: "name", header: "Service", cell: (r: { id: string; name: string }) => r.name }]}
                rows={[{ id: "checkout-api", name: "Checkout API" }]}
                rowKey={(r) => r.id}
              />
              <Tabs
                defaultValue="overview"
                items={[
                  { value: "overview", label: "Overview", content: <p>Overview body</p> },
                  { value: "history", label: "History", content: <p>History body</p> }
                ]}
              />
              <EmptyState title="No items" description="Reset filters to view all records." />
            </div>
          </CardContent>
        </Card>
      </main>
    );

    const results = await axe.run(container, {
      rules: {
        // jsdom does not compute visual styles for color-contrast; Playwright axe tests full contrast
        "color-contrast": { enabled: false }
      }
    });
    expect(results.violations).toEqual([]);
  });

  it("safely parses OpenSearch highlight tags into <mark> nodes without raw HTML injection", () => {
    const { container } = render(
      <HighlightedText snippet="Checkout <em>timeout</em> <script>alert(1)</script> in <em>us-east-1</em>" />
    );
    const marks = container.querySelectorAll("mark");
    expect(marks).toHaveLength(2);
    expect(marks[0]?.textContent).toBe("timeout");
    expect(marks[1]?.textContent).toBe("us-east-1");
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText(/<script>alert\(1\)<\/script>/)).toBeInTheDocument();
  });
});
