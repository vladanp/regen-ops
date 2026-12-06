import {
  OPENSEARCH_INDICES,
  computeSlaState,
  type GrainLoadArgs,
  type Responder,
  type Runbook,
  type RunbookSearchDocument
} from "@regen-ops/contracts";
import { WORKBENCH_LOAD_QUERY, buildRunbookSearchRequest } from "./queries.js";
import type { WorkbenchIncident, WorkbenchLoaderData } from "./types.js";

interface WorkbenchGraphQLResponse {
  readonly incident: WorkbenchIncident | null;
  readonly responders: readonly Responder[];
  readonly runbooks: readonly Runbook[];
}

export async function loadWorkbench({ params, ctx }: GrainLoadArgs): Promise<WorkbenchLoaderData> {
  const incidentId = (params.incidentId ?? "").trim();

  if (!incidentId) {
    return {
      incidentId: "",
      incident: null,
      responders: ctx.responders,
      recommendedRunbooks: [],
      catalogRunbookCount: 0,
      elapsedMinutes: 0,
      actor: ctx.actor
    };
  }

  const gqlData = await ctx.graphqlClient.query<WorkbenchGraphQLResponse>(WORKBENCH_LOAD_QUERY, {
    incidentId
  });

  if (!gqlData.incident) {
    return {
      incidentId,
      incident: null,
      responders: gqlData.responders,
      recommendedRunbooks: [],
      catalogRunbookCount: gqlData.runbooks.length,
      elapsedMinutes: 0,
      actor: ctx.actor
    };
  }

  const incident = gqlData.incident;
  const searchResponse = await ctx.opensearchClient.search<RunbookSearchDocument>(
    OPENSEARCH_INDICES.runbooks,
    buildRunbookSearchRequest(incident)
  );

  const linkedIds = new Set(incident.runbookIds);
  const recommendedRunbooks = searchResponse.hits.hits
    .map((hit) => hit._source)
    .filter((runbook) => !linkedIds.has(runbook.id));

  const slaState = computeSlaState(
    incident.severity,
    incident.createdAt,
    ctx.referenceNowIso,
    incident.resolvedAt
  );

  return {
    incidentId,
    incident,
    responders: gqlData.responders,
    recommendedRunbooks,
    catalogRunbookCount: gqlData.runbooks.length,
    elapsedMinutes: slaState.elapsedMinutes,
    actor: ctx.actor
  };
}
