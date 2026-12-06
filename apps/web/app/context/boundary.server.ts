import { createContext, type MiddlewareFunction } from "react-router";
import {
  createHttpGraphQLClient,
  createHttpOpenSearchClient,
  SEED_REFERENCE_TIME,
  SEED_RESPONDERS,
  type BoundaryTelemetryEvent,
  type GrainContext,
  type Responder
} from "@regen-ops/contracts";

export const ACTOR_COOKIE_NAME = "regen_actor";

export interface BoundaryRequestState {
  readonly grainContext: GrainContext;
  readonly telemetry: BoundaryTelemetryEvent[];
}

export const boundaryContext = createContext<BoundaryRequestState>();

export function parseActorFromCookie(cookieHeader: string | null): Responder {
  if (cookieHeader) {
    const pairs = cookieHeader.split(";").map((part) => part.trim());
    for (const pair of pairs) {
      const [key, value] = pair.split("=");
      if (key === ACTOR_COOKIE_NAME && value) {
        const decoded = decodeURIComponent(value);
        const match = SEED_RESPONDERS.find((r) => r.id === decoded);
        if (match) return match;
      }
    }
  }
  return SEED_RESPONDERS[0]!;
}

export const boundaryMiddleware: MiddlewareFunction<Response> = async ({ request, context }, next) => {
  const graphqlEndpoint =
    process.env.GRAPHQL_URL ??
    `http://127.0.0.1:${process.env.GRAPHQL_PORT ?? "4001"}/graphql`;
  const opensearchEndpoint =
    process.env.OPENSEARCH_URL ??
    `http://127.0.0.1:${process.env.OPENSEARCH_PORT ?? "9200"}`;

  const actor = parseActorFromCookie(request.headers.get("cookie"));
  const telemetry: BoundaryTelemetryEvent[] = [];

  const graphqlClient = createHttpGraphQLClient({
    endpoint: graphqlEndpoint,
    actorId: actor.id,
    onTelemetry: (evt) => telemetry.push(evt)
  });

  const opensearchClient = createHttpOpenSearchClient({
    endpoint: opensearchEndpoint,
    onTelemetry: (evt) => telemetry.push(evt)
  });

  const grainContext: GrainContext = {
    graphqlClient,
    opensearchClient,
    actor,
    responders: SEED_RESPONDERS,
    referenceNowIso: SEED_REFERENCE_TIME
  };

  context.set(boundaryContext, { grainContext, telemetry });

  const response = await next();

  const gqlCalls = telemetry.filter((e) => e.backend === "graphql").length;
  const osCalls = telemetry.filter((e) => e.backend === "opensearch").length;
  response.headers.set("x-regen-backend-calls", String(telemetry.length));
  response.headers.set("x-regen-graphql-calls", String(gqlCalls));
  response.headers.set("x-regen-opensearch-calls", String(osCalls));
  response.headers.set(
    "x-regen-telemetry",
    JSON.stringify({
      totalBackendCalls: telemetry.length,
      graphqlCalls: gqlCalls,
      opensearchCalls: osCalls,
      operations: telemetry.map((t) => `${t.backend}:${t.operation}`),
      totalDurationMs: Math.round(telemetry.reduce((acc, t) => acc + t.durationMs, 0) * 100) / 100
    })
  );

  return response;
};
