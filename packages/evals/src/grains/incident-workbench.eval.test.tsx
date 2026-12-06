import { render, screen } from "@testing-library/react";
import fc from "fast-check";
import { createRoutesStub } from "react-router";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  INCIDENT_STATUSES,
  validateStatusTransition,
  type IncidentSearchDocument
} from "@regen-ops/contracts";
import { incidentWorkbenchGrain } from "@regen-ops/feature-incident-workbench";
import {
  createFormRequest,
  startLiveEvalEnvironment,
  type LiveEvalEnvironment
} from "../test-harness.js";

describe("Oracle: incident-workbench (black-box contract, governance & property invariants)", () => {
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

  it("loads INC-1001 within <= 2 backend calls (1 GraphQL + 1 OpenSearch) and renders required workbench elements", async () => {
    const { ctx, telemetry } = env.createContext("oncall-alice");
    const data = await incidentWorkbenchGrain.load({
      request: new Request("http://localhost/incidents/INC-1001"),
      params: { incidentId: "INC-1001" },
      ctx
    });

    expect(telemetry.length).toBeLessThanOrEqual(2);
    expect(telemetry.filter((t) => t.backend === "graphql")).toHaveLength(1);
    expect(telemetry.filter((t) => t.backend === "opensearch")).toHaveLength(1);

    const View = incidentWorkbenchGrain.View;
    const Stub = createRoutesStub([
      {
        path: "/incidents/:incidentId",
        Component: () => <View loaderData={data} actionData={undefined} />
      }
    ]);
    render(<Stub initialEntries={["/incidents/INC-1001"]} />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/checkout payment gateway/i);
    expect(screen.getByRole("link", { name: /back to directory/i })).toHaveAttribute("href", "/");
    expect(screen.getByTestId("workbench-severity-badge")).toHaveTextContent("SEV1");
    expect(screen.getByTestId("workbench-status-badge")).toHaveTextContent("INVESTIGATING");
    expect(screen.getByTestId("workbench-sla-status")).toHaveTextContent(/SLA Breached/i);
    expect(screen.getByTestId("lifecycle-panel")).toBeInTheDocument();
    expect(screen.getByTestId("runbooks-section")).toBeInTheDocument();
    expect(screen.getByTestId("timeline-section")).toBeInTheDocument();
  });

  it("handles unknown incident ID gracefully without crashing", async () => {
    const { ctx } = env.createContext("oncall-alice");
    const data = await incidentWorkbenchGrain.load({
      request: new Request("http://localhost/incidents/INC-9999"),
      params: { incidentId: "INC-9999" },
      ctx
    });

    const View = incidentWorkbenchGrain.View;
    const Stub = createRoutesStub([
      {
        path: "/incidents/:incidentId",
        Component: () => <View loaderData={data} actionData={undefined} />
      }
    ]);
    render(<Stub initialEntries={["/incidents/INC-9999"]} />);
    expect(screen.getByText(/not found/i)).toBeInTheDocument();
  });

  it("enforces SEV1 governance (unauthorized actor & missing postmortem) and syncs valid resolution to OpenSearch", async () => {
    // 1. Unauthorized SRE trying to resolve Alice's SEV1
    const bob = env.createContext("sre-bob");
    const unauthAction = await incidentWorkbenchGrain.act!({
      request: createFormRequest("http://localhost/incidents/INC-1001", {
        intent: "transition-status",
        targetStatus: "RESOLVED",
        postmortemSummary: "Drained saturated PgBouncer pools and reduced worker concurrency."
      }),
      params: { incidentId: "INC-1001" },
      ctx: bob.ctx
    });
    expect(unauthAction).toMatchObject({
      ok: false,
      error: { code: "UNAUTHORIZED_SEV1_TRANSITION" }
    });

    // 2. Assigned commander with too-short postmortem
    const alice = env.createContext("oncall-alice");
    const shortPmAction = await incidentWorkbenchGrain.act!({
      request: createFormRequest("http://localhost/incidents/INC-1001", {
        intent: "transition-status",
        targetStatus: "RESOLVED",
        postmortemSummary: "fixed it"
      }),
      params: { incidentId: "INC-1001" },
      ctx: alice.ctx
    });
    expect(shortPmAction).toMatchObject({
      ok: false,
      error: { code: "POSTMORTEM_REQUIRED" }
    });

    // 3. LEAD responder with valid postmortem succeeds and syncs OpenSearch
    const carol = env.createContext("lead-carol");
    const validAction = await incidentWorkbenchGrain.act!({
      request: createFormRequest("http://localhost/incidents/INC-1001", {
        intent: "transition-status",
        targetStatus: "RESOLVED",
        postmortemSummary: "Drained saturated PgBouncer pools and capped checkout-api concurrency."
      }),
      params: { incidentId: "INC-1001" },
      ctx: carol.ctx
    });
    expect(validAction).toMatchObject({ ok: true });

    const osCheck = await carol.ctx.opensearchClient.search<IncidentSearchDocument>("incidents", {
      query: { term: { id: "INC-1001" } }
    });
    expect(osCheck.hits.hits[0]?._source.status).toBe("RESOLVED");
  });

  it("enforces reopen reason on RESOLVED -> INVESTIGATING and terminal CLOSED state", async () => {
    const bob = env.createContext("sre-bob");
    const shortReopen = await incidentWorkbenchGrain.act!({
      request: createFormRequest("http://localhost/incidents/INC-1002", {
        intent: "transition-status",
        targetStatus: "INVESTIGATING",
        reason: "short"
      }),
      params: { incidentId: "INC-1002" },
      ctx: bob.ctx
    });
    expect(shortReopen).toMatchObject({
      ok: false,
      error: { code: "REOPEN_REASON_REQUIRED" }
    });

    const validReopen = await incidentWorkbenchGrain.act!({
      request: createFormRequest("http://localhost/incidents/INC-1002", {
        intent: "transition-status",
        targetStatus: "INVESTIGATING",
        reason: "Bulk queue rejections recurred during afternoon shard rebalance."
      }),
      params: { incidentId: "INC-1002" },
      ctx: bob.ctx
    });
    expect(validReopen).toMatchObject({ ok: true });

    // Terminal CLOSED incident rejects any outgoing transition
    const closedAttempt = await incidentWorkbenchGrain.act!({
      request: createFormRequest("http://localhost/incidents/INC-1003", {
        intent: "transition-status",
        targetStatus: "INVESTIGATING",
        reason: "Trying to transition a closed terminal incident."
      }),
      params: { incidentId: "INC-1003" },
      ctx: bob.ctx
    });
    expect(closedAttempt).toMatchObject({
      ok: false,
      error: { code: "INVALID_STATUS_TRANSITION" }
    });
  });

  it("executes severity escalation, commander assignment, tag updates, runbook link, and timeline notes with OpenSearch sync", async () => {
    const carol = env.createContext("lead-carol");

    const esc = await incidentWorkbenchGrain.act!({
      request: createFormRequest("http://localhost/incidents/INC-1004", {
        intent: "escalate-severity",
        severity: "SEV1",
        reason: "Global auth failures observed"
      }),
      params: { incidentId: "INC-1004" },
      ctx: carol.ctx
    });
    expect(esc).toMatchObject({ ok: true });

    const details = await incidentWorkbenchGrain.act!({
      request: createFormRequest("http://localhost/incidents/INC-1004", {
        intent: "update-details",
        tags: "auth, jwks, eval-verified-tag",
        postmortemSummary: "Flushed stale edge JWKS caches across all POPs."
      }),
      params: { incidentId: "INC-1004" },
      ctx: carol.ctx
    });
    expect(details).toMatchObject({ ok: true });

    const cmd = await incidentWorkbenchGrain.act!({
      request: createFormRequest("http://localhost/incidents/INC-1004", {
        intent: "assign-commander",
        commanderId: "sre-bob"
      }),
      params: { incidentId: "INC-1004" },
      ctx: carol.ctx
    });
    expect(cmd).toMatchObject({ ok: true });

    const link = await incidentWorkbenchGrain.act!({
      request: createFormRequest("http://localhost/incidents/INC-1004", {
        intent: "link-runbook",
        runbookId: "RB-302"
      }),
      params: { incidentId: "INC-1004" },
      ctx: carol.ctx
    });
    expect(link).toMatchObject({ ok: true });

    const note = await incidentWorkbenchGrain.act!({
      request: createFormRequest("http://localhost/incidents/INC-1004", {
        intent: "add-note",
        message: "Verified edge cache purge completed across eu-central and us-east."
      }),
      params: { incidentId: "INC-1004" },
      ctx: carol.ctx
    });
    expect(note).toMatchObject({ ok: true });

    const osCheck = await carol.ctx.opensearchClient.search<IncidentSearchDocument>("incidents", {
      query: { term: { tags: "eval-verified-tag" } }
    });
    expect(osCheck.hits.total.value).toBe(1);
    expect(osCheck.hits.hits[0]?._source.severity).toBe("SEV1");
    expect(osCheck.hits.hits[0]?._source.slaTargetMinutes).toBe(120);
    expect(osCheck.hits.hits[0]?._source.commanderId).toBe("sre-bob");
  });

  it("property: transition action outcomes always match the canonical state-machine oracle", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom("INC-1001", "INC-1002", "INC-1003", "INC-1004"),
        fc.constantFrom(...INCIDENT_STATUSES),
        fc.constantFrom("oncall-alice", "sre-bob", "lead-carol"),
        fc.constantFrom("", "short", "A sufficiently detailed operational reason for transition"),
        fc.constantFrom("", "too brief", "Comprehensive postmortem explaining root cause and verified mitigation."),
        async (incidentId, targetStatus, actorId, reason, postmortemSummary) => {
          await env.reset();
          const { ctx } = env.createContext(actorId);
          const before = await ctx.graphqlClient.query<{
            incident: {
              status: (typeof INCIDENT_STATUSES)[number];
              severity: "SEV1" | "SEV2" | "SEV3" | "SEV4";
              commanderId: string;
              postmortemSummary: string | null;
            };
          }>(
            `query PreCheck($id: ID!) { incident(id: $id) { status severity commanderId postmortemSummary } }`,
            { id: incidentId }
          );

          const expected = validateStatusTransition({
            incident: before.incident,
            targetStatus,
            actor: ctx.actor,
            reason,
            postmortemSummary
          });

          const actual = (await incidentWorkbenchGrain.act!({
            request: createFormRequest(`http://localhost/incidents/${incidentId}`, {
              intent: "transition-status",
              targetStatus,
              reason,
              postmortemSummary
            }),
            params: { incidentId },
            ctx
          })) as { ok: boolean; error?: { code: string } };

          expect(actual.ok).toBe(expected.valid);
          if (!expected.valid) {
            expect(actual.error?.code).toBe(expected.code);
          }
        }
      ),
      { numRuns: 24 }
    );
  });
});
