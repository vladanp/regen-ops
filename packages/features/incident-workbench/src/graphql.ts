export const WORKBENCH_LOAD_QUERY = /* GraphQL */ `
  query IncidentWorkbenchLoad($id: ID!) {
    incident(id: $id) {
      id
      title
      summary
      severity
      status
      serviceId
      service {
        id
        name
        tier
        ownerTeam
      }
      commanderId
      commander {
        id
        name
        role
        team
      }
      tags
      runbookIds
      linkedRunbooks {
        id
        title
        serviceId
        summary
        steps
        tags
        updatedAt
      }
      postmortemSummary
      createdAt
      updatedAt
      resolvedAt
      slaTargetMinutes
      slaBreached
      timeline {
        id
        type
        actorId
        actorName
        timestamp
        message
      }
    }
    responders {
      id
      name
      role
      team
    }
  }
`;

export const TRANSITION_STATUS_MUTATION = /* GraphQL */ `
  mutation TransitionIncidentStatus($input: TransitionIncidentStatusInput!) {
    transitionIncidentStatus(input: $input) {
      id
      status
      severity
      postmortemSummary
      slaBreached
    }
  }
`;

export const ESCALATE_SEVERITY_MUTATION = /* GraphQL */ `
  mutation EscalateIncidentSeverity($input: EscalateIncidentSeverityInput!) {
    escalateIncidentSeverity(input: $input) {
      id
      severity
      slaTargetMinutes
      slaBreached
    }
  }
`;

export const ASSIGN_COMMANDER_MUTATION = /* GraphQL */ `
  mutation AssignIncidentCommander($incidentId: ID!, $commanderId: ID!) {
    assignIncidentCommander(incidentId: $incidentId, commanderId: $commanderId) {
      id
      commanderId
    }
  }
`;

export const UPDATE_DETAILS_MUTATION = /* GraphQL */ `
  mutation UpdateIncidentDetails($input: UpdateIncidentDetailsInput!) {
    updateIncidentDetails(input: $input) {
      id
      tags
      postmortemSummary
    }
  }
`;

export const LINK_RUNBOOK_MUTATION = /* GraphQL */ `
  mutation LinkRunbook($incidentId: ID!, $runbookId: ID!) {
    linkRunbook(incidentId: $incidentId, runbookId: $runbookId) {
      id
      runbookIds
    }
  }
`;

export const ADD_TIMELINE_NOTE_MUTATION = /* GraphQL */ `
  mutation AddTimelineNote($incidentId: ID!, $message: String!) {
    addTimelineNote(incidentId: $incidentId, message: $message) {
      id
    }
  }
`;
