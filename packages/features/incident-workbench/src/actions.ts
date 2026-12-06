import {
  GraphQLBoundaryError,
  type GrainActionArgs,
  type IncidentStatus,
  type Severity
} from "@regen-ops/contracts";
import {
  ADD_TIMELINE_NOTE_MUTATION,
  ASSIGN_COMMANDER_MUTATION,
  ESCALATE_SEVERITY_MUTATION,
  LINK_RUNBOOK_MUTATION,
  TRANSITION_STATUS_MUTATION,
  UPDATE_DETAILS_MUTATION
} from "./graphql.js";

export interface WorkbenchActionData {
  readonly ok: boolean;
  readonly intent: string;
  readonly message?: string;
  readonly error?: {
    readonly code: string;
    readonly message: string;
  };
}

function mapActionError(intent: string, err: unknown): WorkbenchActionData {
  if (err instanceof GraphQLBoundaryError) {
    return {
      ok: false,
      intent,
      error: { code: err.code, message: err.message }
    };
  }
  return {
    ok: false,
    intent,
    error: {
      code: "VALIDATION_ERROR",
      message: err instanceof Error ? err.message : "Operation failed."
    }
  };
}

export async function actWorkbench({
  request,
  params,
  ctx
}: GrainActionArgs): Promise<WorkbenchActionData> {
  const incidentId = params.incidentId ?? "";
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");

  try {
    switch (intent) {
      case "transition-status": {
        const targetStatus = String(formData.get("targetStatus") ?? "") as IncidentStatus;
        const reason = String(formData.get("reason") ?? "").trim() || undefined;
        const postmortemSummary =
          String(formData.get("postmortemSummary") ?? "").trim() || undefined;

        await ctx.graphqlClient.query(TRANSITION_STATUS_MUTATION, {
          input: { incidentId, targetStatus, reason, postmortemSummary }
        });
        return {
          ok: true,
          intent,
          message: `Incident status transitioned to ${targetStatus}.`
        };
      }

      case "escalate-severity": {
        const severity = String(formData.get("severity") ?? "") as Severity;
        const reason = String(formData.get("reason") ?? "").trim() || undefined;
        await ctx.graphqlClient.query(ESCALATE_SEVERITY_MUTATION, {
          input: { incidentId, severity, reason }
        });
        return {
          ok: true,
          intent,
          message: `Incident severity updated to ${severity}.`
        };
      }

      case "assign-commander": {
        const commanderId = String(formData.get("commanderId") ?? "");
        await ctx.graphqlClient.query(ASSIGN_COMMANDER_MUTATION, {
          incidentId,
          commanderId
        });
        return {
          ok: true,
          intent,
          message: "Incident commander reassigned."
        };
      }

      case "update-details": {
        const rawTags = String(formData.get("tags") ?? "");
        const tags = Array.from(
          new Set(
            rawTags
              .split(",")
              .map((t) => t.trim().toLowerCase())
              .filter(Boolean)
          )
        );
        const postmortemSummary = String(formData.get("postmortemSummary") ?? "").trim();
        await ctx.graphqlClient.query(UPDATE_DETAILS_MUTATION, {
          input: {
            incidentId,
            tags,
            postmortemSummary: postmortemSummary.length > 0 ? postmortemSummary : null
          }
        });
        return {
          ok: true,
          intent,
          message: "Incident tags and postmortem details saved."
        };
      }

      case "link-runbook": {
        const runbookId = String(formData.get("runbookId") ?? "");
        await ctx.graphqlClient.query(LINK_RUNBOOK_MUTATION, {
          incidentId,
          runbookId
        });
        return {
          ok: true,
          intent,
          message: `Linked runbook ${runbookId} to incident.`
        };
      }

      case "add-note": {
        const message = String(formData.get("message") ?? "").trim();
        await ctx.graphqlClient.query(ADD_TIMELINE_NOTE_MUTATION, {
          incidentId,
          message
        });
        return {
          ok: true,
          intent,
          message: "Timeline note recorded."
        };
      }

      default:
        return {
          ok: false,
          intent,
          error: {
            code: "VALIDATION_ERROR",
            message: `Unknown workbench action intent "${intent}".`
          }
        };
    }
  } catch (err) {
    return mapActionError(intent, err);
  }
}
