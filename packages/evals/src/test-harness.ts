import type { AddressInfo } from "node:net";
import {
  createHttpGraphQLClient,
  createHttpOpenSearchClient,
  SEED_REFERENCE_TIME,
  SEED_RESPONDERS,
  type BoundaryTelemetryEvent,
  type GrainContext
} from "@regen-ops/contracts";
import { createMockGraphQLServer } from "@regen-ops/mock-graphql";
import { createMockOpenSearchServer } from "@regen-ops/mock-opensearch";

export interface LiveEvalEnvironment {
  readonly graphqlUrl: string;
  readonly opensearchUrl: string;
  reset: () => Promise<void>;
  createContext: (actorId?: string) => {
    ctx: GrainContext;
    telemetry: BoundaryTelemetryEvent[];
  };
  close: () => Promise<void>;
}

export async function startLiveEvalEnvironment(): Promise<LiveEvalEnvironment> {
  const os = createMockOpenSearchServer();
  await new Promise<void>((resolve) => os.server.listen(0, "127.0.0.1", resolve));
  const osPort = (os.server.address() as AddressInfo).port;
  const opensearchUrl = `http://127.0.0.1:${osPort}`;

  const gql = createMockGraphQLServer({ opensearchUrl });
  await new Promise<void>((resolve) => gql.server.listen(0, "127.0.0.1", resolve));
  const gqlPort = (gql.server.address() as AddressInfo).port;
  const graphqlUrl = `http://127.0.0.1:${gqlPort}/graphql`;
  const graphqlBaseUrl = `http://127.0.0.1:${gqlPort}`;

  return {
    graphqlUrl,
    opensearchUrl,
    async reset() {
      const res = await fetch(`${graphqlBaseUrl}/__test/reset`, { method: "POST" });
      if (!res.ok) throw new Error(`Failed to reset eval servers: ${res.status}`);
    },
    createContext(actorId = "oncall-alice") {
      const telemetry: BoundaryTelemetryEvent[] = [];
      const actor = SEED_RESPONDERS.find((r) => r.id === actorId) ?? SEED_RESPONDERS[0]!;
      const ctx: GrainContext = {
        graphqlClient: createHttpGraphQLClient({
          endpoint: graphqlUrl,
          actorId: actor.id,
          onTelemetry: (evt) => telemetry.push(evt)
        }),
        opensearchClient: createHttpOpenSearchClient({
          endpoint: opensearchUrl,
          onTelemetry: (evt) => telemetry.push(evt)
        }),
        actor,
        responders: SEED_RESPONDERS,
        referenceNowIso: SEED_REFERENCE_TIME
      };
      return { ctx, telemetry };
    },
    async close() {
      await new Promise<void>((resolve) => gql.server.close(() => resolve()));
      await new Promise<void>((resolve) => os.server.close(() => resolve()));
    }
  };
}

export function createFormRequest(url: string, fields: Record<string, string>): Request {
  const body = new URLSearchParams(fields);
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString()
  });
}
