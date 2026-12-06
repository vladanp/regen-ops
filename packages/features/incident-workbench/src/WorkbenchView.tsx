import { useState } from "react";
import { Form, Link, useNavigation } from "react-router";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  Link2,
  MessageSquarePlus,
  ShieldAlert,
  UserCheck
} from "lucide-react";
import {
  ALLOWED_STATUS_TRANSITIONS,
  formatDurationMinutes,
  SEVERITIES,
  type GrainViewProps,
  type IncidentStatus
} from "@regen-ops/contracts";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  HiddenField,
  Input,
  Select,
  severityTone,
  statusTone,
  Textarea
} from "@regen-ops/design-system";
import type { WorkbenchActionData } from "./actions.js";
import type { WorkbenchLoaderData } from "./loader.js";

function formatTimestamp(iso: string): string {
  return iso.replace("T", " ").replace(".000Z", " UTC");
}

export function WorkbenchView({
  loaderData,
  actionData
}: GrainViewProps<WorkbenchLoaderData, WorkbenchActionData>) {
  const { incident, incidentId, responders, recommendedRunbooks, actor } = loaderData;
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const [selectedTransition, setSelectedTransition] = useState<IncidentStatus | "">("");

  if (!incident) {
    return (
      <div className="space-y-4">
        <Button asChild variant="ghost" size="sm">
          <Link to="/">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Directory
          </Link>
        </Button>
        <EmptyState
          title={`Incident ${incidentId || "Unknown"} not found`}
          description="The requested incident does not exist in the GraphQL store. Return to the directory to search active incidents."
          action={
            <Button asChild variant="primary">
              <Link to="/">Return to Incident Directory</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const nextStatuses = ALLOWED_STATUS_TRANSITIONS[incident.status];
  const effectiveTarget: IncidentStatus | "" =
    selectedTransition && nextStatuses.includes(selectedTransition)
      ? selectedTransition
      : (nextStatuses[0] ?? "");

  const needsPostmortem =
    incident.severity === "SEV1" &&
    (effectiveTarget === "RESOLVED" || effectiveTarget === "CLOSED");
  const needsReopenReason =
    incident.status === "RESOLVED" && effectiveTarget === "INVESTIGATING";

  const sortedTimeline = [...incident.timeline].reverse();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link to="/">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Directory
          </Link>
        </Button>
        <span className="font-mono text-xs text-ink-muted">
          Acting as <strong className="text-ink-primary">{actor.name}</strong> ({actor.role})
        </span>
      </div>

      {/* Header */}
      <div className="space-y-3 border-b border-line-subtle pb-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-semibold text-accent-primary">{incident.id}</span>
          <Badge tone={severityTone(incident.severity)} data-testid="workbench-severity-badge">
            {incident.severity}
          </Badge>
          <Badge tone={statusTone(incident.status)} data-testid="workbench-status-badge">
            {incident.status}
          </Badge>
          <Badge
            tone={incident.slaBreached ? "danger" : "success"}
            data-testid="workbench-sla-status"
          >
            {incident.slaBreached ? (
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            )}
            {incident.slaBreached ? "SLA Breached" : "Within SLA"} · Target{" "}
            {formatDurationMinutes(incident.slaTargetMinutes)}
          </Badge>
          <Badge tone="neutral">
            {incident.service.name} ({incident.service.tier})
          </Badge>
        </div>

        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">{incident.title}</h1>
        <p className="max-w-4xl text-sm leading-relaxed text-ink-secondary">{incident.summary}</p>
      </div>

      {/* Action feedback alerts */}
      {actionData?.error ? (
        <Alert
          variant="danger"
          title={`Action rejected (${actionData.error.code})`}
          data-testid="workbench-error-alert"
        >
          {actionData.error.message}
        </Alert>
      ) : null}

      {actionData?.ok && actionData.message ? (
        <Alert variant="success" title="Updated" data-testid="workbench-success-alert">
          {actionData.message}
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Primary Operations Column */}
        <div className="space-y-6 lg:col-span-8">
          {/* Lifecycle State Machine Panel */}
          <Card data-testid="lifecycle-panel">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-accent-primary" aria-hidden="true" />
                Incident Lifecycle &amp; Governance
              </CardTitle>
              <CardDescription>
                Enforced state machine transitions, SEV1 postmortem governance, and live OpenSearch
                indexing.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {nextStatuses.length === 0 ? (
                <Alert variant="info" title="Incident Closed">
                  CLOSED is a terminal operational state. No further status transitions are
                  permitted.
                </Alert>
              ) : (
                <Form method="post" className="space-y-4">
                  <HiddenField name="intent" value="transition-status" />
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Select
                      label="Next Status"
                      name="targetStatus"
                      value={effectiveTarget}
                      onChange={(e) => setSelectedTransition(e.target.value as IncidentStatus)}
                      options={nextStatuses.map((st) => ({
                        value: st,
                        label: `${incident.status} -> ${st}`
                      }))}
                    />
                    <div className="flex items-end">
                      <Button
                        type="submit"
                        variant="primary"
                        disabled={isSubmitting}
                        data-testid="submit-transition-btn"
                      >
                        {isSubmitting ? "Applying..." : `Transition to ${effectiveTarget}`}
                      </Button>
                    </div>
                  </div>

                  {needsPostmortem ? (
                    <Textarea
                      label="Postmortem summary"
                      name="postmortemSummary"
                      defaultValue={incident.postmortemSummary ?? ""}
                      rows={3}
                      hint="SEV1 resolution/closure requires a postmortem summary (>=20 characters) by the assigned commander or a LEAD responder."
                      placeholder="Summarize root cause, customer impact, and remediation actions..."
                    />
                  ) : null}

                  {needsReopenReason ? (
                    <Input
                      label="Reopen reason"
                      name="reason"
                      hint="Reopening a RESOLVED incident requires an explanation (>=10 characters)."
                      placeholder="Explain why symptoms recurred or remediation was incomplete..."
                    />
                  ) : null}
                </Form>
              )}
            </CardContent>
          </Card>

          {/* Runbooks Panel */}
          <Card data-testid="runbooks-section">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-accent-primary" aria-hidden="true" />
                Runbooks &amp; OpenSearch Recommendations
              </CardTitle>
              <CardDescription>
                Linked remediation playbooks plus contextual recommendations queried from the
                OpenSearch runbooks index.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Linked Runbooks ({incident.linkedRunbooks.length})
                </h3>
                {incident.linkedRunbooks.length === 0 ? (
                  <p className="text-xs text-ink-muted">
                    No runbooks linked yet. Link one from the OpenSearch suggestions below.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {incident.linkedRunbooks.map((rb) => (
                      <div
                        key={rb.id}
                        className="rounded-md border border-line-subtle bg-surface-subtle/50 p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-ink-primary">{rb.title}</span>
                          <Badge tone="info">{rb.id}</Badge>
                        </div>
                        <p className="text-xs text-ink-secondary">{rb.summary}</p>
                        <ol className="list-decimal space-y-1 pl-5 text-xs text-ink-secondary">
                          {rb.steps.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ol>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3 border-t border-line-subtle pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Recommended by OpenSearch ({recommendedRunbooks.length})
                </h3>
                {recommendedRunbooks.length === 0 ? (
                  <p className="text-xs text-ink-muted">
                    All relevant runbooks are already linked to this incident.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {recommendedRunbooks.map((rb) => (
                      <div
                        key={rb.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line-subtle bg-surface-panel px-3.5 py-2.5"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-accent-primary">
                              {rb.id}
                            </span>
                            <span className="text-sm font-medium text-ink-primary">{rb.title}</span>
                          </div>
                          <p className="text-xs text-ink-muted">{rb.summary}</p>
                        </div>
                        <Form method="post">
                          <HiddenField name="intent" value="link-runbook" />
                          <HiddenField name="runbookId" value={rb.id} />
                          <Button type="submit" variant="secondary" size="sm" disabled={isSubmitting}>
                            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Link Runbook
                          </Button>
                        </Form>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Timeline Section */}
          <Card data-testid="timeline-section">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-accent-primary" aria-hidden="true" />
                Operational Timeline ({incident.timeline.length})
              </CardTitle>
              <CardDescription>
                Immutable audit history of declarations, transitions, escalations, and responder
                notes.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <Form method="post" className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <HiddenField name="intent" value="add-note" />
                <div className="flex-1">
                  <Input
                    label="Timeline note"
                    name="message"
                    placeholder="Record mitigation progress, diagnostic signal, or handoff note..."
                  />
                </div>
                <Button type="submit" variant="secondary" disabled={isSubmitting}>
                  <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
                  Post Note
                </Button>
              </Form>

              <ol className="space-y-3 border-t border-line-subtle pt-4">
                {sortedTimeline.map((evt) => (
                  <li
                    key={evt.id}
                    className="rounded-md border border-line-subtle bg-surface-subtle/40 px-3.5 py-2.5 space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <Badge tone="neutral">{evt.type}</Badge>
                        <span className="font-medium text-ink-primary">{evt.actorName}</span>
                      </div>
                      <span className="font-mono text-ink-muted">
                        {formatTimestamp(evt.timestamp)}
                      </span>
                    </div>
                    <p className="text-sm text-ink-secondary">{evt.message}</p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>

        {/* Right Command Sidebar */}
        <aside className="space-y-5 lg:col-span-4" aria-label="Incident command controls">
          <Card>
            <CardHeader>
              <CardTitle>Severity Control</CardTitle>
              <CardDescription>
                Recomputes SLA targets immediately and re-indexes into OpenSearch.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Form method="post" className="space-y-3">
                <HiddenField name="intent" value="escalate-severity" />
                <Select
                  label="Severity"
                  name="severity"
                  defaultValue={incident.severity}
                  key={`sev-${incident.severity}`}
                  options={SEVERITIES.map((s) => ({ value: s, label: s }))}
                />
                <Input
                  label="Escalation reason (optional)"
                  name="reason"
                  placeholder="e.g. Blast radius expanded to checkout"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  disabled={isSubmitting || incident.status === "CLOSED"}
                  className="w-full"
                >
                  Update Severity
                </Button>
              </Form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <UserCheck className="h-4 w-4 text-accent-primary" aria-hidden="true" />
                Command Ownership
              </CardTitle>
              <CardDescription>
                Current commander: {incident.commander.name} ({incident.commander.role})
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Form method="post" className="space-y-3">
                <HiddenField name="intent" value="assign-commander" />
                <Select
                  label="Incident Commander"
                  name="commanderId"
                  defaultValue={incident.commanderId}
                  key={`cmd-${incident.commanderId}`}
                  options={responders.map((r) => ({
                    value: r.id,
                    label: `${r.name} (${r.role})`
                  }))}
                />
                <Button type="submit" variant="secondary" disabled={isSubmitting} className="w-full">
                  Assign Commander
                </Button>
              </Form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Tags &amp; Postmortem</CardTitle>
              <CardDescription>
                Tags synchronize directly to OpenSearch facets and keyword search.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Form method="post" className="space-y-3">
                <HiddenField name="intent" value="update-details" />
                <Input
                  label="Tags"
                  name="tags"
                  defaultValue={incident.tags.join(", ")}
                  key={`tags-${incident.tags.join(",")}`}
                  hint="Comma-separated operational tags"
                />
                <Textarea
                  label="Postmortem Summary"
                  name="postmortemSummary"
                  defaultValue={incident.postmortemSummary ?? ""}
                  key={`pm-${incident.postmortemSummary ?? ""}`}
                  rows={4}
                  placeholder="Required (>=20 chars) before resolving or closing SEV1 incidents..."
                />
                <Button type="submit" variant="primary" disabled={isSubmitting} className="w-full">
                  Save Details
                </Button>
              </Form>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
