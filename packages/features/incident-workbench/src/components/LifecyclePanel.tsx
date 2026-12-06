import { useState, type ChangeEvent } from "react";
import { Form } from "react-router";
import {
  ALLOWED_STATUS_TRANSITIONS,
  IncidentStatusSchema,
  POSTMORTEM_MIN_LENGTH,
  REOPEN_REASON_MIN_LENGTH,
  type IncidentStatus,
  type Responder,
  type Severity
} from "@regen-ops/contracts";
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  HiddenField,
  Input,
  Select,
  Textarea,
  type SelectOption
} from "@regen-ops/design-system";
import type { WorkbenchIncident } from "../types.js";

interface LifecyclePanelProps {
  readonly incident: WorkbenchIncident;
  readonly actor: Responder;
  readonly isSubmitting: boolean;
}

interface LifecycleTransitionFormProps {
  readonly incident: WorkbenchIncident;
  readonly actor: Responder;
  readonly allowedNext: readonly IncidentStatus[];
  readonly isSubmitting: boolean;
}

interface Sev1PostmortemSectionProps {
  readonly incidentId: string;
  readonly commanderName: string;
  readonly postmortemSummary: string;
  readonly isActorRestricted: boolean;
}

function needsSev1Postmortem(severity: Severity, targetStatus: IncidentStatus): boolean {
  return severity === "SEV1" && (targetStatus === "RESOLVED" || targetStatus === "CLOSED");
}

function isActorRestrictedForSev1(incident: WorkbenchIncident, actor: Responder): boolean {
  return actor.id !== incident.commanderId && actor.role !== "LEAD";
}

function Sev1PostmortemSection({
  incidentId,
  commanderName,
  postmortemSummary,
  isActorRestricted
}: Sev1PostmortemSectionProps) {
  return (
    <div className="space-y-3">
      {isActorRestricted ? (
        <p className="rounded-md border border-status-warning-border bg-status-warning-bg px-3 py-2 text-xs text-status-warning-ink">
          SEV1 governance: only the assigned commander ({commanderName}) or a LEAD responder is
          authorized to resolve or close SEV1 incidents.
        </p>
      ) : null}

      <Textarea
        key={`lifecycle-pm-${incidentId}-${postmortemSummary}`}
        label="Postmortem summary"
        name="postmortemSummary"
        defaultValue={postmortemSummary}
        rows={3}
        placeholder="Document root cause, mitigation, and follow-up actions..."
        hint={`Required for SEV1 resolution or closure (minimum ${POSTMORTEM_MIN_LENGTH} characters).`}
      />
    </div>
  );
}

function LifecycleTransitionForm({
  incident,
  actor,
  allowedNext,
  isSubmitting
}: LifecycleTransitionFormProps) {
  const [selectedStatus, setSelectedStatus] = useState<IncidentStatus>(allowedNext[0]!);
  const statusOptions: readonly SelectOption[] = allowedNext.map((status) => ({
    value: status,
    label: status
  }));

  const showPostmortem = needsSev1Postmortem(incident.severity, selectedStatus);
  const showReopenReason =
    incident.status === "RESOLVED" && selectedStatus === "INVESTIGATING";

  function handleStatusChange(event: ChangeEvent<HTMLSelectElement>) {
    const parsed = IncidentStatusSchema.safeParse(event.target.value);
    if (parsed.success) {
      setSelectedStatus(parsed.data);
    }
  }

  return (
    <Form method="post" className="space-y-4">
      <HiddenField name="intent" value="transition-status" />

      <Select
        label="Next status"
        name="targetStatus"
        value={selectedStatus}
        onChange={handleStatusChange}
        options={statusOptions}
      />

      {showPostmortem ? (
        <Sev1PostmortemSection
          incidentId={incident.id}
          commanderName={incident.commander.name}
          postmortemSummary={incident.postmortemSummary ?? ""}
          isActorRestricted={isActorRestrictedForSev1(incident, actor)}
        />
      ) : null}

      {showReopenReason ? (
        <Input
          key={`lifecycle-reopen-${incident.id}-${incident.status}`}
          label="Reopen reason"
          name="reason"
          placeholder="Explain why the resolved incident must be reopened..."
          hint={`Required when reopening to INVESTIGATING (minimum ${REOPEN_REASON_MIN_LENGTH} characters).`}
        />
      ) : null}

      <Button type="submit" variant="primary" disabled={isSubmitting}>
        Transition Status
      </Button>
    </Form>
  );
}

export function LifecyclePanel({ incident, actor, isSubmitting }: LifecyclePanelProps) {
  const allowedNext = ALLOWED_STATUS_TRANSITIONS[incident.status];

  return (
    <Card data-testid="lifecycle-panel">
      <CardHeader>
        <CardTitle>Lifecycle Transitions</CardTitle>
        <CardDescription>
          Advance incident state following conserved state-machine rules.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {allowedNext.length === 0 ? (
          <Alert variant="info" title="Terminal status">
            Closed incidents are terminal. No further lifecycle transitions are available.
          </Alert>
        ) : (
          <LifecycleTransitionForm
            key={`${incident.id}-${incident.status}`}
            incident={incident}
            actor={actor}
            allowedNext={allowedNext}
            isSubmitting={isSubmitting}
          />
        )}
      </CardContent>
    </Card>
  );
}
