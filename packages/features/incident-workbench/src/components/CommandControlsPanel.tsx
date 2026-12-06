import { Form } from "react-router";
import {
  SEVERITIES,
  SLA_TARGET_MINUTES,
  formatDurationMinutes,
  type Responder
} from "@regen-ops/contracts";
import {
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

interface CommandControlsPanelProps {
  readonly incident: WorkbenchIncident;
  readonly responders: readonly Responder[];
  readonly isSubmitting: boolean;
}

const SEVERITY_OPTIONS: readonly SelectOption[] = SEVERITIES.map((severity) => ({
  value: severity,
  label: `${severity} (${formatDurationMinutes(SLA_TARGET_MINUTES[severity])} SLA)`
}));

export function CommandControlsPanel({
  incident,
  responders,
  isSubmitting
}: CommandControlsPanelProps) {
  const responderOptions: readonly SelectOption[] = responders.map((responder) => ({
    value: responder.id,
    label: `${responder.name} (${responder.role})`
  }));

  return (
    <section aria-label="Command and metadata controls" className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Command Controls</CardTitle>
          <CardDescription>Adjust incident severity and responder ownership.</CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          <Form method="post" className="space-y-3">
            <HiddenField name="intent" value="escalate-severity" />
            <Select
              key={`sev-${incident.id}-${incident.severity}`}
              label="Severity"
              name="severity"
              defaultValue={incident.severity}
              options={SEVERITY_OPTIONS}
            />
            <Button type="submit" variant="secondary" size="sm" disabled={isSubmitting}>
              Update Severity
            </Button>
          </Form>

          <div className="border-t border-line-subtle pt-4">
            <Form method="post" className="space-y-3">
              <HiddenField name="intent" value="assign-commander" />
              <Select
                key={`cmd-${incident.id}-${incident.commanderId}`}
                label="Incident Commander"
                name="commanderId"
                defaultValue={incident.commanderId}
                options={responderOptions}
              />
              <Button type="submit" variant="secondary" size="sm" disabled={isSubmitting}>
                Assign Commander
              </Button>
            </Form>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Details &amp; Postmortem</CardTitle>
          <CardDescription>Update searchable incident tags and postmortem summary.</CardDescription>
        </CardHeader>

        <CardContent>
          <Form method="post" className="space-y-3">
            <HiddenField name="intent" value="update-details" />
            <Input
              key={`tags-${incident.id}-${incident.tags.join(",")}`}
              label="Tags"
              name="tags"
              defaultValue={incident.tags.join(", ")}
              placeholder="checkout, latency, database"
              hint="Comma-separated tags (trimmed and deduplicated)."
            />
            <Textarea
              key={`details-pm-${incident.id}-${incident.postmortemSummary ?? ""}`}
              label="Postmortem Summary"
              name="postmortemSummary"
              defaultValue={incident.postmortemSummary ?? ""}
              rows={4}
              placeholder="Summarize impact, root cause, and remediation actions..."
            />
            <Button type="submit" variant="primary" size="sm" disabled={isSubmitting}>
              Save Details
            </Button>
          </Form>
        </CardContent>
      </Card>
    </section>
  );
}
