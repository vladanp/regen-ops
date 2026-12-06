import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createHttpGraphQLClient,
  createHttpOpenSearchClient,
  GraphQLBoundaryError,
  type IncidentSearchDocument
} from "@regen-ops/contracts";
import { createMockOpenSearchServer } from "@regen-ops/mock-opensearch";
import { createMockGraphQLServer } from "./server.js";

describe("mock-graphql <-> mock-opensearch live HTTP sync", () => {
  const os = createMockOpenSearchServer();
  let gqlServer: ReturnType<typeof createMockGraphQLServer>["server"];
  let osUrl = "";
  let gqlUrl = "";

  beforeAll(async () => {
    await new Promise<void>((resolve) => os.server.listen(0, "127.0.0.1", resolve));
    const osPort = (os.server.address() as AddressInfo).port;
    osUrl = `http://127.0.0.1:${osPort}`;

    const gql = createMockGraphQLServer({ opensearchUrl: osUrl });
    gqlServer = gql.server;
    await new Promise<void>((resolve) => gqlServer.listen(0, "127.0.0.1", resolve));
    const gqlPort = (gqlServer.address() as AddressInfo).port;
    gqlUrl = `http://127.0.0.1:${gqlPort}/graphql`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => gqlServer.close(() => resolve()));
    await new Promise<void>((resolve) => os.server.close(() => resolve()));
  });

  it("synchronously reflects GraphQL severity escalation and tag updates in OpenSearch", async () => {
    const gql = createHttpGraphQLClient({ endpoint: gqlUrl, actorId: "lead-carol" });
    const osClient = createHttpOpenSearchClient({ endpoint: osUrl });

    await gql.query(
      `mutation Escalate($input: EscalateIncidentSeverityInput!) {
        escalateIncidentSeverity(input: $input) { id severity slaTargetMinutes }
      }`,
      { input: { incidentId: "INC-1004", severity: "SEV1", reason: "Customer checkout impacted" } }
    );

    await gql.query(
      `mutation Update($input: UpdateIncidentDetailsInput!) {
        updateIncidentDetails(input: $input) { id tags }
      }`,
      { input: { incidentId: "INC-1004", tags: ["auth", "regen-sync-proof"] } }
    );

    const search = await osClient.search<IncidentSearchDocument>("incidents", {
      query: { term: { tags: "regen-sync-proof" } }
    });
    expect(search.hits.total.value).toBe(1);
    expect(search.hits.hits[0]?._source.id).toBe("INC-1004");
    expect(search.hits.hits[0]?._source.severity).toBe("SEV1");
  });

  it("rejects unauthorized SEV1 resolution with structured GraphQLBoundaryError code", async () => {
    const gqlBob = createHttpGraphQLClient({ endpoint: gqlUrl, actorId: "sre-bob" });

    await expect(
      gqlBob.query(
        `mutation Resolve($input: TransitionIncidentStatusInput!) {
          transitionIncidentStatus(input: $input) { id status }
        }`,
        {
          input: {
            incidentId: "INC-1001",
            targetStatus: "RESOLVED",
            postmortemSummary: "Mitigated upstream TLS timeouts and drained saturated pools."
          }
        }
      )
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof GraphQLBoundaryError && err.code === "UNAUTHORIZED_SEV1_TRANSITION"
    );
  });
});
