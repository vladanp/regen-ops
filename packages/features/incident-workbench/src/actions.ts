import {
  GraphQLBoundaryError,
  IncidentStatusSchema,
  SeveritySchema,
  type GrainActionArgs,
  type IncidentStatus,
  type Severity
} from "@regen-ops/contracts";
import {
  ADD_NOTE_MUTATION,
  ASSIGN_COMMANDER_MUTATION,
  ESCALATE_SEVERITY_MUTATION,
  LINK_RUNBOOK_MUTATION,
  TRANSITION_STATUS_MUTATION,
  UPDATE_DETAILS_MUTATION
} from "./queries.js";
import type { WorkbenchActionData, WorkbenchIntent } from "./types.js";

type IntentHandler = (
  ctx: GrainActionArgs["ctx"],
  incidentId: string,
  formData: FormData
) => Promise<WorkbenchActionData>;

function readField(formData: FormData, key: string): string {
  const raw = formData.get(key);
  return typeof raw === "string" ? raw.trim() : "";
}

function parseTags(rawTags: string): string[] {
  const unique = new Set<string>();
  for (const part of rawTags.split(",")) {
    const trimmed = part.trim();
    if (trimmed.length > 0) {
      unique.add(trimmed);
    }
  }
  return Array.from(unique);
}

function actionSuccess(intent: WorkbenchIntent, message: string): WorkbenchActionData {
  return { ok: true, intent, message };
}

function actionError(intent: string, code: string, message: string): WorkbenchActionData {
  return { ok: false, intent, error: { code, message } };
}

function toActionError(intent: string, error: unknown): WorkbenchActionData {
  if (error instanceof GraphQLBoundaryError) {
    return actionError(intent, error.code, error.message);
  }
  if (error instanceof Error) {
    return actionError(intent, "VALIDATION_ERROR", error.message);
  }
  return actionError(intent, "VALIDATION_ERROR", "An unexpected error occurred.");
}

async function handleTransitionStatus(
  ctx: GrainActionArgs["ctx"],
  incidentId: string,
  formData: FormData
): Promise<WorkbenchActionData> {
  const parsedStatus = IncidentStatusSchema.safeParse(readField(formData, "targetStatus"));
  if (!parsedStatus.success) {
    return actionError("transition-status", "VALIDATION_ERROR", "Select a valid target status.");
  }

  const reason = readField(formData, "reason");
  const postmortemSummary = readField(formData, "postmortemSummary");

  const data = await ctx.graphqlClient.query<{
    transitionIncidentStatus: { id: string; status: IncidentStatus };
  }>(TRANSITION_STATUS_MUTATION, {
    input: {
      incidentId,
      targetStatus: parsedStatus.data,
      ...(reason ? { reason } : {}),
      ...(postmortemSummary ? { postmortemSummary } : {})
    }
  });

  return actionSuccess(
    "transition-status",
    `Incident status transitioned to ${data.transitionIncidentStatus.status}.`
  );
}

async function handleEscalateSeverity(
  ctx: GrainActionArgs["ctx"],
  incidentId: string,
  formData: FormData
): Promise<WorkbenchActionData> {
  const parsedSeverity = SeveritySchema.safeParse(readField(formData, "severity"));
  if (!parsedSeverity.success) {
    return actionError("escalate-severity", "VALIDATION_ERROR", "Select a valid severity level.");
  }

  const reason = readField(formData, "reason");
  const data = await ctx.graphqlClient.query<{
    escalateIncidentSeverity: { id: string; severity: Severity };
  }>(ESCALATE_SEVERITY_MUTATION, {
    input: {
      incidentId,
      severity: parsedSeverity.data,
      ...(reason ? { reason } : {})
    }
  });

  return actionSuccess(
    "escalate-severity",
    `Incident severity updated to ${data.escalateIncidentSeverity.severity}.`
  );
}

async function handleAssignCommander(
  ctx: GrainActionArgs["ctx"],
  incidentId: string,
  formData: FormData
): Promise<WorkbenchActionData> {
  const commanderId = readField(formData, "commanderId");
  if (!commanderId) {
    return actionError("assign-commander", "VALIDATION_ERROR", "Select an incident commander.");
  }

  const data = await ctx.graphqlClient.query<{
    assignIncidentCommander: { id: string; commander: { name: string } };
  }>(ASSIGN_COMMANDER_MUTATION, { incidentId, commanderId });

  return actionSuccess(
    "assign-commander",
    `Incident commander assigned to ${data.assignIncidentCommander.commander.name}.`
  );
}

async function handleUpdateDetails(
  ctx: GrainActionArgs["ctx"],
  incidentId: string,
  formData: FormData
): Promise<WorkbenchActionData> {
  const tags = parseTags(readField(formData, "tags"));
  const hasPostmortem = formData.has("postmortemSummary");
  const postmortemSummary = readField(formData, "postmortemSummary");

  await ctx.graphqlClient.query<{ updateIncidentDetails: { id: string } }>(
    UPDATE_DETAILS_MUTATION,
    {
      input: {
        incidentId,
        tags,
        ...(hasPostmortem ? { postmortemSummary: postmortemSummary || null } : {})
      }
    }
  );

  return actionSuccess("update-details", "Incident details saved.");
}

async function handleLinkRunbook(
  ctx: GrainActionArgs["ctx"],
  incidentId: string,
  formData: FormData
): Promise<WorkbenchActionData> {
  const runbookId = readField(formData, "runbookId");
  if (!runbookId) {
    return actionError("link-runbook", "VALIDATION_ERROR", "Runbook ID is required.");
  }

  await ctx.graphqlClient.query<{ linkRunbook: { id: string } }>(LINK_RUNBOOK_MUTATION, {
    incidentId,
    runbookId
  });

  return actionSuccess("link-runbook", `Runbook ${runbookId} linked to incident.`);
}

async function handleAddNote(
  ctx: GrainActionArgs["ctx"],
  incidentId: string,
  formData: FormData
): Promise<WorkbenchActionData> {
  const message = readField(formData, "message");
  if (!message) {
    return actionError("add-note", "VALIDATION_ERROR", "Timeline note cannot be empty.");
  }

  await ctx.graphqlClient.query<{ addTimelineNote: { id: string } }>(ADD_NOTE_MUTATION, {
    incidentId,
    message
  });

  return actionSuccess("add-note", "Timeline note posted.");
}

const INTENT_HANDLERS: Record<WorkbenchIntent, IntentHandler> = {
  "transition-status": handleTransitionStatus,
  "escalate-severity": handleEscalateSeverity,
  "assign-commander": handleAssignCommander,
  "update-details": handleUpdateDetails,
  "link-runbook": handleLinkRunbook,
  "add-note": handleAddNote
};

function isWorkbenchIntent(value: string): value is WorkbenchIntent {
  return Object.prototype.hasOwnProperty.call(INTENT_HANDLERS, value);
}

export async function actWorkbench({
  request,
  params,
  ctx
}: GrainActionArgs): Promise<WorkbenchActionData> {
  const incidentId = (params.incidentId ?? "").trim();
  const formData = await request.formData();
  const intent = readField(formData, "intent");

  if (!incidentId) {
    return actionError(intent || "unknown", "NOT_FOUND", "Incident ID is missing.");
  }

  if (!isWorkbenchIntent(intent)) {
    return actionError(intent || "unknown", "VALIDATION_ERROR", `Unsupported action intent: "${intent}".`);
  }

  try {
    return await INTENT_HANDLERS[intent](ctx, incidentId, formData);
  } catch (error) {
    return toActionError(intent, error);
  }
}
