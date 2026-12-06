import type {
  GrainLoadArgs,
  IncidentStatus,
  Responder,
  Runbook,
  RunbookSearchDocument,
  Severity,
  TimelineEvent
} from "@regen-ops/contracts";
import { WORKBENCH_LOAD_QUERY } from "./graphql.js";

export interface WorkbenchIncidentDetail {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly severity: Severity;
  readonly status: IncidentStatus;
  readonly serviceId: string;
  readonly service: {
    readonly id: string;
    readonly name: string;
    readonly tier: string;
    readonly ownerTeam: string;
  };
  readonly commanderId: string;
  readonly commander: {
    readonly id: string;
    readonly name: string;
    readonly role: string;
    readonly team: string;
  };
  readonly tags: readonly string[];
  readonly runbookIds: readonly string[];
  readonly linkedRunbooks: readonly Runbook[];
  readonly postmortemSummary: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly resolvedAt: string | null;
  readonly slaTargetMinutes: number;
  readonly slaBreached: boolean;
  readonly timeline: readonly TimelineEvent[];
}

export interface WorkbenchLoaderData {
  readonly incidentId: string;
  readonly incident: WorkbenchIncidentDetail | null;
  readonly responders: readonly Pick<Responder, "id" | "name" | "role" | "team">[];
  readonly recommendedRunbooks: readonly RunbookSearchDocument[];
  readonly actor: Pick<Responder, "id" | "name" | "role">;
}

export async function loadWorkbench({ params, ctx }: GrainLoadArgs): Promise<WorkbenchLoaderData> {
  const incidentId = params.incidentId ?? "";
  if (!incidentId) {
    return {
      incidentId: "",
      incident: null,
      responders: ctx.responders,
      recommendedRunbooks: [],
      actor: { id: ctx.actor.id, name: ctx.actor.name, role: ctx.actor.role }
    };
  }

  const gqlResult = await ctx.graphqlClient.query<{
    incident: WorkbenchIncidentDetail | null;
    responders: Pick<Responder, "id" | "name" | "role" | "team">[];
  }>(WORKBENCH_LOAD_QUERY, { id: incidentId });

  if (!gqlResult.incident) {
    return {
      incidentId,
      incident: null,
      responders: gqlResult.responders,
      recommendedRunbooks: [],
      actor: { id: ctx.actor.id, name: ctx.actor.name, role: ctx.actor.role }
    };
  }

  const incident = gqlResult.incident;
  const searchQueryText = [incident.title, ...incident.tags].join(" ");
  const osRes = await ctx.opensearchClient.search<RunbookSearchDocument>("runbooks", {
    size: 5,
    query: {
      bool: {
        should: [
          { term: { serviceId: incident.serviceId } },
          {
            multi_match: {
              query: searchQueryText,
              fields: ["title^3", "tags^3", "summary^2", "steps"]
            }
          }
        ],
        minimum_should_match: 1
      }
    }
  });

  const linkedSet = new Set(incident.runbookIds);
  const recommendedRunbooks = osRes.hits.hits
    .map((h) => h._source)
    .filter((rb) => !linkedSet.has(rb.id));

  return {
    incidentId,
    incident,
    responders: gqlResult.responders,
    recommendedRunbooks,
    actor: { id: ctx.actor.id, name: ctx.actor.name, role: ctx.actor.role }
  };
}
