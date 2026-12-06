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
