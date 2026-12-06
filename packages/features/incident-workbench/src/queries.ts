import type { OpenSearchQueryClause, OpenSearchSearchRequest } from "@regen-ops/contracts";
import type { WorkbenchIncident } from "./types.js";

export const WORKBENCH_LOAD_QUERY = /* GraphQL */ `
  query IncidentWorkbenchLoad($incidentId: ID!) {
    incident(id: $incidentId) {
      id title summary severity status serviceId commanderId tags runbookIds
      postmortemSummary createdAt updatedAt resolvedAt slaTargetMinutes slaBreached
      service { id name tier ownerTeam oncallResponderId description }
      commander { id name email role team }
      linkedRunbooks { id title serviceId summary steps tags updatedAt }
      timeline { id type actorId actorName timestamp message }
    }
    responders { id name email role team }
    runbooks { id title serviceId summary steps tags updatedAt }
  }
`;

export const TRANSITION_STATUS_MUTATION = /* GraphQL */ `
  mutation TransitionIncidentStatus($input: TransitionIncidentStatusInput!) {
    transitionIncidentStatus(input: $input) { id status updatedAt }
  }
`;

export const ESCALATE_SEVERITY_MUTATION = /* GraphQL */ `
  mutation EscalateIncidentSeverity($input: EscalateIncidentSeverityInput!) {
    escalateIncidentSeverity(input: $input) { id severity slaTargetMinutes slaBreached updatedAt }
  }
`;

export const ASSIGN_COMMANDER_MUTATION = /* GraphQL */ `
  mutation AssignIncidentCommander($incidentId: ID!, $commanderId: ID!) {
    assignIncidentCommander(incidentId: $incidentId, commanderId: $commanderId) {
      id commanderId commander { id name } updatedAt
    }
  }
`;

export const UPDATE_DETAILS_MUTATION = /* GraphQL */ `
  mutation UpdateIncidentDetails($input: UpdateIncidentDetailsInput!) {
    updateIncidentDetails(input: $input) { id tags postmortemSummary updatedAt }
  }
`;

export const LINK_RUNBOOK_MUTATION = /* GraphQL */ `
  mutation LinkIncidentRunbook($incidentId: ID!, $runbookId: ID!) {
    linkRunbook(incidentId: $incidentId, runbookId: $runbookId) { id runbookIds updatedAt }
  }
`;

export const ADD_NOTE_MUTATION = /* GraphQL */ `
  mutation AddIncidentTimelineNote($incidentId: ID!, $message: String!) {
    addTimelineNote(incidentId: $incidentId, message: $message) { id updatedAt }
  }
`;

export function buildRunbookSearchRequest(
  incident: Pick<WorkbenchIncident, "title" | "tags" | "serviceId">
): OpenSearchSearchRequest {
  const searchTerms = [incident.title, ...incident.tags].join(" ").trim();
  const shouldClauses: OpenSearchQueryClause[] = [{ term: { serviceId: incident.serviceId } }];

  if (searchTerms.length > 0) {
    shouldClauses.push({
      multi_match: { query: searchTerms, fields: ["title", "summary", "steps"] }
    });
  }

  if (incident.tags.length > 0) {
    shouldClauses.push({ terms: { tags: [...incident.tags] } });
  }

  return {
    size: 5,
    query: { bool: { should: shouldClauses, minimum_should_match: 1 } }
  };
}
