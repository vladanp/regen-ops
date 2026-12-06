# Isolated Regeneration Brief: `incident-workbench`

> **STRICT ISOLATION NOTICE**: This brief contains **only** surviving Protected Conservation Layer artifacts (specifications, boundary contracts, GraphQL SDL, OpenSearch schemas, and conserved design-system primitives). Do NOT inspect git history or any deleted implementation code.

## Target Boundary

- **Grain ID**: `incident-workbench`
- **Package**: `@regen-ops/feature-incident-workbench`
- **Writable Directory (ONLY write files here)**: `packages/features/incident-workbench/src/`
- **Required Entrypoint**: `packages/features/incident-workbench/src/index.ts` exporting `incidentWorkbenchGrain: IncidentWorkbenchGrain`
- **Mounted Route**: `/incidents/:incidentId`
- **Spec & Contract Digest**: `b308490091c30b31`
- **Allowed Imports ONLY**: `react`, `react-router`, `lucide-react`, `@regen-ops/contracts`, `@regen-ops/design-system`

## UI Conservation Guardrails (Enforced by ESLint)

- Compose ALL UI exclusively from `@regen-ops/design-system`.
- NEVER render raw `<button>`, `<input>`, `<select>`, or `<textarea>` JSX tags (use `Button`, `Input`, `Select`, `Textarea`, `HiddenField` from `@regen-ops/design-system`).
- NEVER pass inline `style={{...}}` props.
- NEVER use hardcoded hex/rgb colors or raw Tailwind palette colors (`bg-red-500`, `text-slate-600`, etc.) — use semantic token utilities (`bg-surface-panel`, `bg-surface-subtle`, `text-ink-primary`, `text-ink-secondary`, `text-ink-muted`, `border-line-subtle`, `text-accent-primary`, `bg-accent-soft`, etc.).
- NEVER modify any Protected Conservation Layer file.

## Static Code Health Oracles (`fallow` + `react-doctor`)

- Keep React components modular and focused (avoid giant >300-line components and keep cyclomatic/cognitive complexity low by extracting cohesive subcomponents).
- Never use array indices as React list `key`s — use stable domain identifiers or deterministic composite keys.
- Leave zero unused files, unused exports, circular imports, or duplicated JSX blocks (audited by `fallow` and `react-doctor`).

## Canonical Specifications

### `specs/domain-invariants.spec.md`

# Domain Invariants Specification (`regen-ops`)

This specification defines durable domain rules for the **Incident & Runbook Ops Hub**. Any implementation—whether `gen-1` or regenerated later—must uphold these invariants.

## 1. Entities

- **Incident**: Operational incident tracked across a service, with `id` (e.g. `INC-1001`), `title`, `summary`, `severity` (`SEV1 | SEV2 | SEV3 | SEV4`), `status` (`OPEN | INVESTIGATING | MITIGATED | RESOLVED | CLOSED`), `serviceId`, `commanderId`, `tags`, `runbookIds`, `postmortemSummary`, `createdAt`, `updatedAt`, `resolvedAt`, `slaTargetMinutes`, `slaBreached`, and `timeline` (`TimelineEvent[]`).
- **Runbook**: Operational remediation guide linked to a service, with `id`, `title`, `serviceId`, `summary`, `steps`, `tags`, `updatedAt`.
- **Service**: Owned software system (`id`, `name`, `tier`, `ownerTeam`, `oncallResponderId`).
- **Responder**: Demo operator identity injected by the protected router middleware:
  - `oncall-alice` (`Alice Chen`, role `RESPONDER`)
  - `sre-bob` (`Bob Morales`, role `SRE`)
  - `lead-carol` (`Carol Lindqvist`, role `LEAD`)

## 2. Incident State Machine (Hard Invariant)

Allowed status transitions:
- `OPEN` -> `INVESTIGATING`
- `INVESTIGATING` -> `MITIGATED` | `RESOLVED`
- `MITIGATED` -> `INVESTIGATING` | `RESOLVED`
- `RESOLVED` -> `CLOSED` | `INVESTIGATING`
- `CLOSED` -> *(terminal; no outgoing transitions)*

Additional transition rules:
1. **Reopen Rule**: Transitioning `RESOLVED` -> `INVESTIGATING` MUST provide a `reason` of at least **10 trimmed characters**. Otherwise rejected with error code `REOPEN_REASON_REQUIRED`.
2. **SEV-1 Resolution & Closure Governance**:
   - Transitioning a `SEV1` incident to `RESOLVED` or `CLOSED` requires:
     a. A non-empty `postmortemSummary` of at least **20 trimmed characters** (either already saved on the incident or supplied with the transition). Otherwise rejected with `POSTMORTEM_REQUIRED`.
     b. Actor authorization: the active responder MUST be either the incident's assigned `commanderId` OR have role `LEAD` (`lead-carol`). Otherwise rejected with `UNAUTHORIZED_SEV1_TRANSITION`.
3. **Invalid Transition**: Any transition not listed above is rejected with `INVALID_STATUS_TRANSITION`.

## 3. SLA Calculation Invariants

Deterministic resolution SLA targets by severity (in minutes):
- `SEV1`: `120` minutes (2h)
- `SEV2`: `360` minutes (6h)
- `SEV3`: `1440` minutes (24h)
- `SEV4`: `4320` minutes (72h)

`slaBreached` is `true` iff elapsed minutes between `createdAt` and (`resolvedAt ?? referenceNow`) strictly exceed `slaTargetMinutes`.
Escalating or de-escalating severity MUST immediately recompute `slaTargetMinutes` and `slaBreached`, and append a `SEVERITY_CHANGED` timeline entry.

## 4. Cross-Store Consistency (GraphQL -> OpenSearch)

Every GraphQL mutation that creates or modifies an Incident (`createIncident`, `transitionIncidentStatus`, `escalateIncidentSeverity`, `assignIncidentCommander`, `updateIncidentDetails`, `linkRunbook`, `addTimelineNote`) MUST synchronously index the updated incident document into OpenSearch (`PUT /incidents/_doc/:id`) before returning. Subsequent OpenSearch `_search` requests MUST immediately reflect updated status, severity, tags, commander, and summary text.

## 5. UI Conservation & Accessibility

- Disposable feature grains MUST compose exclusively from `@regen-ops/design-system`.
- All rendered routes MUST pass `axe-core` WCAG 2.1 AA with zero critical or serious violations.
- Every route MUST render a single `<h1>` heading and semantic landmarks.
- Domain/API errors MUST be rendered via `@regen-ops/design-system` `Alert` components with human-readable error copy—never unhandled crashes.

### `specs/incident-workbench.spec.md`

# Feature Specification: `incident-workbench`

- **Grain ID**: `incident-workbench`
- **Package**: `@regen-ops/feature-incident-workbench`
- **Route**: `/incidents/:incidentId`
- **Boundary Contract**: `IncidentWorkbenchGrain` in `@regen-ops/contracts`

## 1. Purpose

Incident detail and live command workbench powered by **GraphQL** (full incident record, service metadata, responder roster, timeline, linked & suggested runbooks, and lifecycle mutations) and **OpenSearch** (contextual runbook recommendations matched against the incident's service/title/tags).

## 2. Data Fetching & Performance Budget

- **Loader**:
  1. Fetches the incident by `params.incidentId`, available `responders`, and `runbooks` in a **single batched GraphQL query** (avoiding N+1 requests).
  2. If the incident is not found, throws a `404` `Response` (or renders an accessible not-found `EmptyState` with link back to `/`).
  3. Fetches up to 5 recommended runbooks via a **single OpenSearch `_search`** request on index `runbooks` matching the incident's `title`, `tags`, and `serviceId`.
  4. Total backend calls per route load MUST be `<= 2` (1 GraphQL + 1 OpenSearch).

## 3. Supported Form Actions (`act`)

Every mutation submits through React Router's `Form` / `useFetcher` `action` using a hidden `intent` field (`HiddenField` from `@regen-ops/design-system`) and invokes the corresponding GraphQL mutation via `ctx.graphqlClient` (which forwards the active responder persona header automatically):

1. `intent="transition-status"`:
   - Fields: `targetStatus` (`IncidentStatus`), optional `reason` (for reopen), optional `postmortemSummary` (for SEV-1 resolve/close).
   - Calls GraphQL `transitionIncidentStatus`.
   - On domain error (e.g., `POSTMORTEM_REQUIRED`, `UNAUTHORIZED_SEV1_TRANSITION`, `REOPEN_REASON_REQUIRED`, `INVALID_STATUS_TRANSITION`), returns `{ ok: false, intent, error: { code, message } }` so the UI displays an accessible `Alert` with the exact rule violation—never swallowing or crashing.
   - On success, returns `{ ok: true, intent, message }` and React Router automatically revalidates loader data.
2. `intent="escalate-severity"`:
   - Fields: `severity` (`SEV1 | SEV2 | SEV3 | SEV4`), optional `reason`.
   - Calls GraphQL `escalateIncidentSeverity` and shows confirmation/error feedback.
3. `intent="assign-commander"`:
   - Fields: `commanderId`.
   - Calls GraphQL `assignIncidentCommander`.
4. `intent="update-details"`:
   - Fields: `tags` (comma-separated, trimmed, deduplicated), optional `postmortemSummary`.
   - Calls GraphQL `updateIncidentDetails`.
5. `intent="link-runbook"`:
   - Fields: `runbookId`.
   - Calls GraphQL `linkRunbook`.
6. `intent="add-note"`:
   - Fields: `message` (trimmed, non-empty).
   - Calls GraphQL `addTimelineNote`.

## 4. Required UI & Accessible Controls

1. Breadcrumb / back link labeled `"Back to Directory"` pointing to `/`.
2. Single `<h1>` displaying the incident `title`, accompanied by incident `id`, Severity badge (`data-testid="workbench-severity-badge"`), Status badge (`data-testid="workbench-status-badge"`), Service name, and SLA panel (`data-testid="workbench-sla-status"`) showing target SLA duration and whether SLA is `"Within SLA"` or `"SLA Breached"`.
3. **Lifecycle Transition Panel** (`data-testid="lifecycle-panel"`):
   - Displays **only** valid next states computed from `ALLOWED_STATUS_TRANSITIONS[incident.status]` (using pure helper from `@regen-ops/contracts`).
   - If `incident.status === "CLOSED"`, displays an informational notice that closed incidents are terminal and no transition buttons are enabled.
   - When transitioning a `SEV1` incident to `RESOLVED` or `CLOSED`, exposes a `"Postmortem summary"` textarea (`Textarea` from `@regen-ops/design-system`) prefilled with `incident.postmortemSummary ?? ""`.
   - When transitioning `RESOLVED` -> `INVESTIGATING`, exposes a `"Reopen reason"` input (`Input` from `@regen-ops/design-system`).
   - Submitting a transition executes `intent="transition-status"` and surfaces any server/domain error in an accessible `Alert` with `role="alert"` (`data-testid="workbench-error-alert"`).
4. **Command & Metadata Controls**:
   - **Severity control**: Select labeled `"Severity"` + button `"Update Severity"` (`intent="escalate-severity"`).
   - **Commander control**: Select labeled `"Incident Commander"` + button `"Assign Commander"` (`intent="assign-commander"`).
   - **Tags & Postmortem editor**: Input labeled `"Tags"` (comma-separated) + Textarea labeled `"Postmortem Summary"` + button `"Save Details"` (`intent="update-details"`).
5. **Runbooks Section** (`data-testid="runbooks-section"`):
   - Lists currently linked runbooks with their steps.
   - Lists OpenSearch-recommended runbooks not yet linked, each with a `"Link Runbook"` button (`intent="link-runbook"`).
6. **Timeline Section** (`data-testid="timeline-section"`):
   - Chronological list (newest first or clearly timestamped) of all `TimelineEvent` records showing event type, actor name, timestamp, and message.
   - Note composer with label `"Timeline note"` and submit button `"Post Note"` (`intent="add-note"`).
7. **Feedback Banner**:
   - Domain validation errors render in `<Alert variant="danger" data-testid="workbench-error-alert">`.
   - Successful mutations render `<Alert variant="success" data-testid="workbench-success-alert">`.

## Protected Boundary Contracts (`@regen-ops/contracts`)

### `packages/contracts/src/grain-contracts.ts`

```ts
import type { ComponentType } from "react";
import type { Responder } from "./domain.js";
import type { GraphQLClient } from "./graphql-schema.js";
import type { OpenSearchClient } from "./opensearch-schema.js";

export interface BoundaryTelemetryEvent {
  readonly backend: "graphql" | "opensearch";
  readonly operation: string;
  readonly durationMs: number;
  readonly status: number;
}

export interface GrainContext {
  readonly graphqlClient: GraphQLClient;
  readonly opensearchClient: OpenSearchClient;
  readonly actor: Responder;
  readonly responders: readonly Responder[];
  readonly referenceNowIso: string;
}

export interface GrainLoadArgs {
  readonly request: Request;
  readonly params: Readonly<Record<string, string | undefined>>;
  readonly ctx: GrainContext;
}

export interface GrainActionArgs {
  readonly request: Request;
  readonly params: Readonly<Record<string, string | undefined>>;
  readonly ctx: GrainContext;
}

export interface GrainViewProps<TLoaderData, TActionData = undefined> {
  readonly loaderData: TLoaderData;
  readonly actionData: TActionData | undefined;
}

export interface FeatureGrainModule<TLoaderData = unknown, TActionData = undefined> {
  readonly id: "incident-search" | "incident-workbench" | "ops-insights";
  readonly title: string;
  readonly load: (args: GrainLoadArgs) => Promise<TLoaderData>;
  readonly act?: (args: GrainActionArgs) => Promise<TActionData | Response>;
  readonly View: ComponentType<GrainViewProps<TLoaderData, TActionData>>;
}

export type IncidentSearchGrain<TLoaderData = unknown, TActionData = undefined> = FeatureGrainModule<
  TLoaderData,
  TActionData
> & { readonly id: "incident-search" };

export type IncidentWorkbenchGrain<TLoaderData = unknown, TActionData = undefined> =
  FeatureGrainModule<TLoaderData, TActionData> & { readonly id: "incident-workbench" };

export type OpsInsightsGrain<TLoaderData = unknown, TActionData = undefined> = FeatureGrainModule<
  TLoaderData,
  TActionData
> & { readonly id: "ops-insights" };
```

### `packages/contracts/src/domain.ts`

```ts
import { z } from "zod";

export const SEVERITIES = ["SEV1", "SEV2", "SEV3", "SEV4"] as const;
export type Severity = (typeof SEVERITIES)[number];

export const INCIDENT_STATUSES = [
  "OPEN",
  "INVESTIGATING",
  "MITIGATED",
  "RESOLVED",
  "CLOSED"
] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export const SERVICE_TIERS = ["TIER1", "TIER2", "TIER3"] as const;
export type ServiceTier = (typeof SERVICE_TIERS)[number];

export const RESPONDER_ROLES = ["RESPONDER", "SRE", "LEAD"] as const;
export type ResponderRole = (typeof RESPONDER_ROLES)[number];

export const TIMELINE_EVENT_TYPES = [
  "CREATED",
  "STATUS_CHANGED",
  "SEVERITY_CHANGED",
  "COMMANDER_ASSIGNED",
  "RUNBOOK_LINKED",
  "DETAILS_UPDATED",
  "NOTE"
] as const;
export type TimelineEventType = (typeof TIMELINE_EVENT_TYPES)[number];

export const DOMAIN_ERROR_CODES = [
  "NOT_FOUND",
  "VALIDATION_ERROR",
  "INVALID_STATUS_TRANSITION",
  "REOPEN_REASON_REQUIRED",
  "POSTMORTEM_REQUIRED",
  "UNAUTHORIZED_SEV1_TRANSITION",
  "OPENSEARCH_SYNC_FAILED"
] as const;
export type DomainErrorCode = (typeof DOMAIN_ERROR_CODES)[number];

export const SeveritySchema = z.enum(SEVERITIES);
export const IncidentStatusSchema = z.enum(INCIDENT_STATUSES);
export const ServiceTierSchema = z.enum(SERVICE_TIERS);
export const ResponderRoleSchema = z.enum(RESPONDER_ROLES);

export interface Responder {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: ResponderRole;
  readonly team: string;
}

export interface Service {
  readonly id: string;
  readonly name: string;
  readonly tier: ServiceTier;
  readonly ownerTeam: string;
  readonly oncallResponderId: string;
  readonly description: string;
}

export interface Runbook {
  readonly id: string;
  readonly title: string;
  readonly serviceId: string;
  readonly summary: string;
  readonly steps: readonly string[];
  readonly tags: readonly string[];
  readonly updatedAt: string;
}

export interface TimelineEvent {
  readonly id: string;
  readonly type: TimelineEventType;
  readonly actorId: string;
  readonly actorName: string;
  readonly timestamp: string;
  readonly message: string;
}

export interface Incident {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly severity: Severity;
  readonly status: IncidentStatus;
  readonly serviceId: string;
  readonly commanderId: string;
  readonly tags: readonly string[];
  readonly runbookIds: readonly string[];
  readonly postmortemSummary: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly resolvedAt: string | null;
  readonly slaTargetMinutes: number;
  readonly slaBreached: boolean;
  readonly timeline: readonly TimelineEvent[];
}

export const ALLOWED_STATUS_TRANSITIONS: Record<IncidentStatus, readonly IncidentStatus[]> = {
  OPEN: ["INVESTIGATING"],
  INVESTIGATING: ["MITIGATED", "RESOLVED"],
  MITIGATED: ["INVESTIGATING", "RESOLVED"],
  RESOLVED: ["CLOSED", "INVESTIGATING"],
  CLOSED: []
};

export const SLA_TARGET_MINUTES: Record<Severity, number> = {
  SEV1: 120,
  SEV2: 360,
  SEV3: 1440,
  SEV4: 4320
};

export const SEVERITY_RANK: Record<Severity, number> = {
  SEV1: 1,
  SEV2: 2,
  SEV3: 3,
  SEV4: 4
};

export const REOPEN_REASON_MIN_LENGTH = 10;
export const POSTMORTEM_MIN_LENGTH = 20;

export function computeSlaState(
  severity: Severity,
  createdAtIso: string,
  referenceIso: string,
  resolvedAtIso: string | null = null
): { slaTargetMinutes: number; slaBreached: boolean; elapsedMinutes: number } {
  const slaTargetMinutes = SLA_TARGET_MINUTES[severity];
  const createdMs = Date.parse(createdAtIso);
  const endMs = resolvedAtIso ? Date.parse(resolvedAtIso) : Date.parse(referenceIso);
  const elapsedMinutes = Math.max(0, Math.round((endMs - createdMs) / 60_000));
  return {
    slaTargetMinutes,
    slaBreached: elapsedMinutes > slaTargetMinutes,
    elapsedMinutes
  };
}

export interface TransitionValidationInput {
  readonly incident: Pick<Incident, "status" | "severity" | "commanderId" | "postmortemSummary">;
  readonly targetStatus: IncidentStatus;
  readonly actor: Pick<Responder, "id" | "role">;
  readonly reason?: string | null;
  readonly postmortemSummary?: string | null;
}

export type TransitionValidationResult =
  | { readonly valid: true }
  | { readonly valid: false; readonly code: DomainErrorCode; readonly message: string };

export function validateStatusTransition(input: TransitionValidationInput): TransitionValidationResult {
  const { incident, targetStatus, actor, reason, postmortemSummary } = input;
  const allowed = ALLOWED_STATUS_TRANSITIONS[incident.status];

  if (!allowed.includes(targetStatus)) {
    return {
      valid: false,
      code: "INVALID_STATUS_TRANSITION",
      message: `Cannot transition incident from ${incident.status} to ${targetStatus}. Allowed next states: ${
        allowed.length > 0 ? allowed.join(", ") : "none (CLOSED is terminal)"
      }.`
    };
  }

  if (incident.status === "RESOLVED" && targetStatus === "INVESTIGATING") {
    const trimmedReason = (reason ?? "").trim();
    if (trimmedReason.length < REOPEN_REASON_MIN_LENGTH) {
      return {
        valid: false,
        code: "REOPEN_REASON_REQUIRED",
        message: `Reopening a RESOLVED incident requires a reason of at least ${REOPEN_REASON_MIN_LENGTH} characters.`
      };
    }
  }

  if (incident.severity === "SEV1" && (targetStatus === "RESOLVED" || targetStatus === "CLOSED")) {
    const isAuthorized = actor.id === incident.commanderId || actor.role === "LEAD";
    if (!isAuthorized) {
      return {
        valid: false,
        code: "UNAUTHORIZED_SEV1_TRANSITION",
        message: `Only the assigned incident commander (${incident.commanderId}) or a LEAD responder can mark a SEV1 incident as ${targetStatus}.`
      };
    }

    const effectivePostmortem = (postmortemSummary ?? incident.postmortemSummary ?? "").trim();
    if (effectivePostmortem.length < POSTMORTEM_MIN_LENGTH) {
      return {
        valid: false,
        code: "POSTMORTEM_REQUIRED",
        message: `Resolving or closing a SEV1 incident requires a postmortem summary of at least ${POSTMORTEM_MIN_LENGTH} characters.`
      };
    }
  }

  return { valid: true };
}

export function formatDurationMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hours}h` : `${hours}h ${rem}m`;
}
```

### `packages/contracts/src/graphql-schema.ts`

```ts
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
```

### `packages/contracts/src/opensearch-schema.ts`

```ts
import type { IncidentStatus, Severity } from "./domain.js";

export const OPENSEARCH_INDICES = {
  incidents: "incidents",
  runbooks: "runbooks"
} as const;

export type OpenSearchIndexName = (typeof OPENSEARCH_INDICES)[keyof typeof OPENSEARCH_INDICES];

export interface IncidentSearchDocument {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly severity: Severity;
  readonly severityRank: number;
  readonly status: IncidentStatus;
  readonly serviceId: string;
  readonly serviceName: string;
  readonly commanderId: string;
  readonly commanderName: string;
  readonly tags: readonly string[];
  readonly runbookIds: readonly string[];
  readonly slaTargetMinutes: number;
  readonly slaBreached: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly resolvedAt: string | null;
}

export interface RunbookSearchDocument {
  readonly id: string;
  readonly title: string;
  readonly serviceId: string;
  readonly summary: string;
  readonly steps: readonly string[];
  readonly tags: readonly string[];
  readonly updatedAt: string;
}

export const INCIDENTS_INDEX_MAPPING = {
  mappings: {
    properties: {
      id: { type: "keyword" },
      title: { type: "text" },
      summary: { type: "text" },
      severity: { type: "keyword" },
      severityRank: { type: "integer" },
      status: { type: "keyword" },
      serviceId: { type: "keyword" },
      serviceName: { type: "keyword" },
      commanderId: { type: "keyword" },
      commanderName: { type: "keyword" },
      tags: { type: "keyword" },
      runbookIds: { type: "keyword" },
      slaTargetMinutes: { type: "integer" },
      slaBreached: { type: "boolean" },
      createdAt: { type: "date" },
      updatedAt: { type: "date" },
      resolvedAt: { type: "date" }
    }
  }
} as const;

export const RUNBOOKS_INDEX_MAPPING = {
  mappings: {
    properties: {
      id: { type: "keyword" },
      title: { type: "text" },
      serviceId: { type: "keyword" },
      summary: { type: "text" },
      steps: { type: "text" },
      tags: { type: "keyword" },
      updatedAt: { type: "date" }
    }
  }
} as const;

export interface OpenSearchQueryClause {
  readonly match_all?: Record<string, never>;
  readonly multi_match?: {
    readonly query: string;
    readonly fields: readonly string[];
  };
  readonly term?: Record<string, string | number | boolean>;
  readonly terms?: Record<string, readonly (string | number | boolean)[]>;
  readonly range?: Record<string, { readonly gte?: string | number; readonly lte?: string | number }>;
  readonly bool?: {
    readonly must?: readonly OpenSearchQueryClause[];
    readonly filter?: readonly OpenSearchQueryClause[];
    readonly should?: readonly OpenSearchQueryClause[];
    readonly minimum_should_match?: number;
  };
}

export interface OpenSearchAggregationSpec {
  readonly terms?: { readonly field: string; readonly size?: number };
  readonly date_histogram?: { readonly field: string; readonly calendar_interval: "day" | "week" };
  readonly range?: {
    readonly field: string;
    readonly ranges: readonly { readonly key?: string; readonly from?: number; readonly to?: number }[];
  };
}

export interface OpenSearchSearchRequest {
  readonly from?: number;
  readonly size?: number;
  readonly query?: OpenSearchQueryClause;
  readonly sort?: readonly (string | Record<string, "asc" | "desc" | { readonly order: "asc" | "desc" }>)[];
  readonly aggs?: Record<string, OpenSearchAggregationSpec>;
  readonly highlight?: {
    readonly fields: Record<string, Record<string, unknown>>;
    readonly pre_tags?: readonly string[];
    readonly post_tags?: readonly string[];
  };
}

export interface OpenSearchHit<TDoc> {
  readonly _index: string;
  readonly _id: string;
  readonly _score: number | null;
  readonly _source: TDoc;
  readonly highlight?: Record<string, readonly string[]>;
}

export interface OpenSearchAggBucket {
  readonly key: string | number | boolean;
  readonly key_as_string?: string;
  readonly doc_count: number;
}

export interface OpenSearchAggResult {
  readonly buckets: readonly OpenSearchAggBucket[];
}

export interface OpenSearchSearchResponse<TDoc> {
  readonly took: number;
  readonly timed_out: boolean;
  readonly hits: {
    readonly total: { readonly value: number; readonly relation: "eq" };
    readonly max_score: number | null;
    readonly hits: readonly OpenSearchHit<TDoc>[];
  };
  readonly aggregations?: Record<string, OpenSearchAggResult>;
}

export interface OpenSearchClient {
  search<TDoc>(
    index: OpenSearchIndexName,
    body: OpenSearchSearchRequest
  ): Promise<OpenSearchSearchResponse<TDoc>>;
  indexDocument<TDoc extends { readonly id: string }>(
    index: OpenSearchIndexName,
    doc: TDoc
  ): Promise<{ readonly result: "created" | "updated"; readonly _id: string }>;
  health(): Promise<{ readonly status: "green" | "yellow" | "red"; readonly indices: Record<string, number> }>;
}

export interface HttpOpenSearchClientOptions {
  readonly endpoint: string;
  readonly fetchImpl?: typeof fetch;
  readonly onTelemetry?: (event: {
    backend: "opensearch";
    operation: string;
    durationMs: number;
    status: number;
  }) => void;
}

export function createHttpOpenSearchClient(options: HttpOpenSearchClientOptions): OpenSearchClient {
  const fetchFn = options.fetchImpl ?? fetch;
  const baseUrl = options.endpoint.replace(/\/$/, "");

  return {
    async search<TDoc>(
      index: OpenSearchIndexName,
      body: OpenSearchSearchRequest
    ): Promise<OpenSearchSearchResponse<TDoc>> {
      const start = performance.now();
      const response = await fetchFn(`${baseUrl}/${index}/_search`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json"
        },
        body: JSON.stringify(body)
      });
      const durationMs = Math.round((performance.now() - start) * 100) / 100;
      options.onTelemetry?.({
        backend: "opensearch",
        operation: `${index}/_search`,
        durationMs,
        status: response.status
      });
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`OpenSearch _search on "${index}" failed (${response.status}): ${text}`);
      }
      return (await response.json()) as OpenSearchSearchResponse<TDoc>;
    },

    async indexDocument<TDoc extends { readonly id: string }>(
      index: OpenSearchIndexName,
      doc: TDoc
    ): Promise<{ readonly result: "created" | "updated"; readonly _id: string }> {
      const start = performance.now();
      const response = await fetchFn(`${baseUrl}/${index}/_doc/${encodeURIComponent(doc.id)}`, {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          accept: "application/json"
        },
        body: JSON.stringify(doc)
      });
      const durationMs = Math.round((performance.now() - start) * 100) / 100;
      options.onTelemetry?.({
        backend: "opensearch",
        operation: `${index}/_doc/${doc.id}`,
        durationMs,
        status: response.status
      });
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`OpenSearch indexDocument failed (${response.status}): ${text}`);
      }
      return (await response.json()) as { result: "created" | "updated"; _id: string };
    },

    async health() {
      const response = await fetchFn(`${baseUrl}/_cluster/health`);
      if (!response.ok) {
        throw new Error(`OpenSearch health check failed (${response.status})`);
      }
      return (await response.json()) as {
        status: "green" | "yellow" | "red";
        indices: Record<string, number>;
      };
    }
  };
}
```

## Conserved UI Primitives (`@regen-ops/design-system`)

### Semantic Tokens

- `surface-canvas` (#f6f5f1) — Primary page canvas
- `surface-panel` (#ffffff) — Elevated cards, tables, modals
- `surface-subtle` (#efede7) — Muted panels, table headers, subtle pills
- `ink-primary` (#14161a) — Primary copy and headings
- `ink-secondary` (#434954) — Labels and supporting metadata
- `ink-muted` (#5d6470) — Timestamps, hints, captions
- `accent-primary` (#164e4d) — Primary action buttons, focus rings
- `status-danger-ink` (#991b1b) — SEV1, SLA breached, domain error alerts
- `status-warning-ink` (#8a3d0a) — SEV2, INVESTIGATING state
- `status-info-ink` (#1d428a) — SEV3, MITIGATED state
- `status-success-ink` (#145c32) — RESOLVED, Within SLA, passing checks

### Exported Components

- **`Button`** (Inputs): Semantic action trigger supporting primary, secondary, ghost, danger variants and Radix Slot asChild.
  - Props: `{ variant?: 'primary'|'secondary'|'ghost'|'danger'; size?: 'sm'|'md'|'lg'; asChild?: boolean; type?: 'button'|'submit'|'reset' }`
- **`Input`** (Inputs): Accessible text input with automatic label, hint, and alert error wiring.
  - Props: `{ label?: string; hideLabel?: boolean; hint?: string; error?: string; name?: string; defaultValue?: string; value?: string }`
- **`Textarea`** (Inputs): Multi-line form input for summaries, postmortems, and timeline notes.
  - Props: `{ label?: string; hint?: string; error?: string; rows?: number; name?: string }`
- **`Select`** (Inputs): SSR- and form-compatible select control with semantic styling and label association.
  - Props: `{ label?: string; hideLabel?: boolean; options: Array<{ value: string; label: string }>; name?: string }`
- **`HiddenField`** (Inputs): Wraps <input type='hidden'> so disposable grains submit form intents without raw HTML input elements.
  - Props: `{ name: string; value: string }`
- **`Badge`** (Data Display): Monospace status/severity pill with severityTone() and statusTone() mappers.
  - Props: `{ tone?: 'danger'|'warning'|'info'|'success'|'neutral' }`
- **`Alert`** (Feedback): Accessible inline status/error banner emitting role='alert' for warnings/errors and role='status' for info/success.
  - Props: `{ variant?: 'info'|'success'|'warning'|'danger'; title?: string; children: ReactNode }`
- **`Card`** (Layout): Structured panel family: Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter.
  - Props: `HTMLDivElement props`
- **`StatTile`** (Data Display): Compact operational KPI tile with semantic tone.
  - Props: `{ label: string; value: string | number; detail?: string; tone?: SemanticTone }`
- **`FacetGroup`** (Inputs): Sidebar faceted filter list with counts and aria-pressed toggle buttons.
  - Props: `{ title: string; options: FacetOption[]; onToggle: (value: string) => void; testId?: string }`
- **`DataTable`** (Data Display): Typed responsive operational table with semantic headers and empty state.
  - Props: `{ columns: DataTableColumn<T>[]; rows: T[]; rowKey: (row: T) => string; caption?: string }`
- **`Dialog`** (Layout): Radix UI accessible modal dialog with focus trap and ESC dismissal.
  - Props: `{ open?: boolean; onOpenChange?: (open: boolean) => void; trigger: ReactNode; title: string; description?: string; children: ReactNode }`
- **`Tabs`** (Navigation): Radix UI accessible tab bar and panel group.
  - Props: `{ defaultValue: string; value?: string; onValueChange?: (v: string) => void; items: TabItem[] }`
- **`EmptyState`** (Feedback): Dashed empty/not-found container with call-to-action slot.
  - Props: `{ title: string; description: string; action?: ReactNode; icon?: ReactNode }`
- **`HighlightedText`** (Data Display): Safely renders OpenSearch <em>...</em> highlights using <mark> without dangerouslySetInnerHTML.
  - Props: `{ snippet: string; className?: string }`
- **`ProgressBar`** (Data Display): Accessible horizontal bar indicator with role='progressbar' and semantic tone.
  - Props: `{ label: string; value: number; max: number; tone?: SemanticTone; valueLabel?: string }`

## Verification Command

After regenerating the files inside `packages/features/incident-workbench/src/`, verify all 4 hard gates:

```bash
pnpm regen:verify incident-workbench --label gen-2
```

