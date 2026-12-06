import type { DomainErrorCode } from "./domain.js";

export const GRAPHQL_SDL = /* GraphQL */ `
  enum Severity {
    SEV1
    SEV2
    SEV3
    SEV4
  }

  enum IncidentStatus {
    OPEN
    INVESTIGATING
    MITIGATED
    RESOLVED
    CLOSED
  }

  enum ServiceTier {
    TIER1
    TIER2
    TIER3
  }

  enum ResponderRole {
    RESPONDER
    SRE
    LEAD
  }

  enum TimelineEventType {
    CREATED
    STATUS_CHANGED
    SEVERITY_CHANGED
    COMMANDER_ASSIGNED
    RUNBOOK_LINKED
    DETAILS_UPDATED
    NOTE
  }

  type Responder {
    id: ID!
    name: String!
    email: String!
    role: ResponderRole!
    team: String!
  }

  type Service {
    id: ID!
    name: String!
    tier: ServiceTier!
    ownerTeam: String!
    oncallResponderId: ID!
    oncallResponder: Responder!
    description: String!
  }

  type Runbook {
    id: ID!
    title: String!
    serviceId: ID!
    summary: String!
    steps: [String!]!
    tags: [String!]!
    updatedAt: String!
  }

  type TimelineEvent {
    id: ID!
    type: TimelineEventType!
    actorId: ID!
    actorName: String!
    timestamp: String!
    message: String!
  }

  type Incident {
    id: ID!
    title: String!
    summary: String!
    severity: Severity!
    status: IncidentStatus!
    serviceId: ID!
    service: Service!
    commanderId: ID!
    commander: Responder!
    tags: [String!]!
    runbookIds: [ID!]!
    linkedRunbooks: [Runbook!]!
    postmortemSummary: String
    createdAt: String!
    updatedAt: String!
    resolvedAt: String
    slaTargetMinutes: Int!
    slaBreached: Boolean!
    timeline: [TimelineEvent!]!
  }

  input CreateIncidentInput {
    title: String!
    summary: String!
    severity: Severity!
    serviceId: ID!
    commanderId: ID
    tags: [String!]
  }

  input TransitionIncidentStatusInput {
    incidentId: ID!
    targetStatus: IncidentStatus!
    reason: String
    postmortemSummary: String
  }

  input EscalateIncidentSeverityInput {
    incidentId: ID!
    severity: Severity!
    reason: String
  }

  input UpdateIncidentDetailsInput {
    incidentId: ID!
    tags: [String!]!
    postmortemSummary: String
  }

  type Query {
    incident(id: ID!): Incident
    incidents(limit: Int): [Incident!]!
    services(tier: ServiceTier): [Service!]!
    responders: [Responder!]!
    runbooks(serviceId: ID): [Runbook!]!
  }

  type Mutation {
    createIncident(input: CreateIncidentInput!): Incident!
    transitionIncidentStatus(input: TransitionIncidentStatusInput!): Incident!
    escalateIncidentSeverity(input: EscalateIncidentSeverityInput!): Incident!
    assignIncidentCommander(incidentId: ID!, commanderId: ID!): Incident!
    updateIncidentDetails(input: UpdateIncidentDetailsInput!): Incident!
    linkRunbook(incidentId: ID!, runbookId: ID!): Incident!
    addTimelineNote(incidentId: ID!, message: String!): Incident!
  }
`;

export class GraphQLBoundaryError extends Error {
  readonly code: DomainErrorCode | string;
  readonly details?: Record<string, unknown>;

  constructor(message: string, code: DomainErrorCode | string = "VALIDATION_ERROR", details?: Record<string, unknown>) {
    super(message);
    this.name = "GraphQLBoundaryError";
    this.code = code;
    this.details = details;
  }
}

export interface GraphQLClient {
  query<TData, TVariables extends Record<string, unknown> = Record<string, unknown>>(
    document: string,
    variables?: TVariables
  ): Promise<TData>;
}

export interface HttpGraphQLClientOptions {
  readonly endpoint: string;
  readonly actorId?: string;
  readonly fetchImpl?: typeof fetch;
  readonly onTelemetry?: (event: {
    backend: "graphql";
    operation: string;
    durationMs: number;
    status: number;
  }) => void;
}

function extractOperationName(document: string): string {
  const match = /\b(?:query|mutation)\s+([A-Za-z0-9_]+)/.exec(document);
  return match?.[1] ?? "anonymous";
}

export function createHttpGraphQLClient(options: HttpGraphQLClientOptions): GraphQLClient {
  const fetchFn = options.fetchImpl ?? fetch;

  return {
    async query<TData, TVariables extends Record<string, unknown> = Record<string, unknown>>(
      document: string,
      variables?: TVariables
    ): Promise<TData> {
      const start = performance.now();
      const operation = extractOperationName(document);
      const headers: Record<string, string> = {
        "content-type": "application/json",
        accept: "application/json"
      };
      if (options.actorId) {
        headers["x-regen-actor-id"] = options.actorId;
      }

      const response = await fetchFn(options.endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({ query: document, variables: variables ?? {} })
      });

      const durationMs = Math.round((performance.now() - start) * 100) / 100;
      options.onTelemetry?.({
        backend: "graphql",
        operation,
        durationMs,
        status: response.status
      });

      const payload = (await response.json()) as {
        data?: TData;
        errors?: Array<{
          message: string;
          extensions?: { code?: string; [key: string]: unknown };
        }>;
      };

      if (payload.errors && payload.errors.length > 0) {
        const first = payload.errors[0]!;
        const code = first.extensions?.code ?? "VALIDATION_ERROR";
        throw new GraphQLBoundaryError(first.message, code, first.extensions);
      }

      if (!response.ok || payload.data === undefined) {
        throw new GraphQLBoundaryError(
          `GraphQL request failed with status ${response.status}`,
          "VALIDATION_ERROR"
        );
      }

      return payload.data;
    }
  };
}
