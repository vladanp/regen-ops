import { render, screen } from "@testing-library/react";
import fc from "fast-check";
import { createRoutesStub } from "react-router";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { INCIDENT_STATUSES, SEVERITIES } from "@regen-ops/contracts";
import { incidentSearchGrain } from "@regen-ops/feature-incident-search";
import {
  createFormRequest,
  startLiveEvalEnvironment,
  type LiveEvalEnvironment
} from "../test-harness.js";

describe("Oracle: incident-search (black-box contract & property invariants)", () => {
  let env: LiveEvalEnvironment;

  beforeAll(async () => {
    env = await startLiveEvalEnvironment();
  });

  beforeEach(async () => {
    await env.reset();
  });

  afterAll(async () => {
    await env.close();
  });

  it("loads directory within <= 2 backend calls and renders highlights for full-text queries", async () => {
    const { ctx, telemetry } = env.createContext("oncall-alice");
    const request = new Request("http://localhost/?q=checkout+timeout");
    const data = await incidentSearchGrain.load({ request, params: {}, ctx });

    expect(telemetry.length).toBeLessThanOrEqual(2);
    expect(telemetry.filter((t) => t.backend === "opensearch")).toHaveLength(1);

    const View = incidentSearchGrain.View;
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: () => <View loaderData={data} actionData={undefined} />
      }
    ]);
    render(<Stub initialEntries={["/?q=checkout+timeout"]} />);

    expect(screen.getByRole("heading", { level: 1, name: /incident directory/i })).toBeInTheDocument();
    expect(screen.getByTestId("incident-row-INC-1001")).toBeInTheDocument();
  });

  it("creates a new incident via GraphQL action, redirects to workbench, and syncs to OpenSearch", async () => {
    const { ctx } = env.createContext("lead-carol");
    const req = createFormRequest("http://localhost/", {
      intent: "create-incident",
      title: "Redis connection storm on session cluster",
      summary: "Primary Redis cluster hit maxclients after traffic surge in eu-west-1.",
      severity: "SEV2",
      serviceId: "auth-gateway",
      tags: "redis, storm"
    });

    const result = await incidentSearchGrain.act!({ request: req, params: {}, ctx });
    expect(result).toBeInstanceOf(Response);
    const location = (result as Response).headers.get("location") ?? "";
    expect(location).toMatch(/^\/incidents\/INC-\d+$/);

    // Confirm OpenSearch immediately indexes the newly declared incident
    const osCheck = await ctx.opensearchClient.search("incidents", {
      query: { multi_match: { query: "connection storm", fields: ["title^3", "summary^2"] } }
    });
    expect(osCheck.hits.total.value).toBeGreaterThanOrEqual(1);
  });

  it("property: never throws for arbitrary fuzzed URL query/page/facet combinations", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          q: fc.string({ maxLength: 32 }),
          severity: fc.subarray([...SEVERITIES]),
          status: fc.subarray([...INCIDENT_STATUSES]),
          page: fc.oneof(fc.integer({ min: -5, max: 20 }).map(String), fc.constant("NaN"), fc.constant("")),
          sort: fc.constantFrom("relevance", "updated_desc", "severity_asc", "invalid-sort")
        }),
        async (input) => {
          const params = new URLSearchParams();
          if (input.q) params.set("q", input.q);
          for (const s of input.severity) params.append("severity", s);
          for (const st of input.status) params.append("status", st);
          if (input.page) params.set("page", input.page);
          params.set("sort", input.sort);

          const { ctx, telemetry } = env.createContext();
          const data = await incidentSearchGrain.load({
            request: new Request(`http://localhost/?${params.toString()}`),
            params: {},
            ctx
          });
          expect(data).toBeDefined();
          expect(telemetry.length).toBeLessThanOrEqual(2);
        }
      ),
      { numRuns: 20 }
    );
  });
});
