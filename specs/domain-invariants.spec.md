# Domain Invariants Specification (`regen-ops`)

This specification defines durable domain rules for the **Incident & Runbook Ops Hub**. Any implementation—whether `gen-1` or regenerated later—must uphold these invariants.

## 1. Entities

- **Incident**: Operational incident tracked across a service, with `id` (e.g. `INC-1001`), `title`, `summary`, `severity` (`SEV1 | SEV2 | SEV3 | SEV4`), `status` (`OPEN | INVESTIGATING | MITIGATED | RESOLVED | CLOSED`), `serviceId`, `commanderId`, `tags`, `runbookIds`, `postmortemSummary`, `createdAt`, `updatedAt`, `resolvedAt`, `slaTargetMinutes`, `slaBreached`, and `timeline` (`TimelineEvent[]`).
- **Runbook**: Operational remediation guide linked to a service, with `id`, `title`, `serviceId`, `summary`, `steps`, `tags`, `updatedAt`.
- **Service**: Owned software system (`id`, `name`, `tier`, `ownerTeam`, `oncallResponderId`).
- **Responder**: Demo operator identity injected by the protected router middleware:
  - `oncall-alice` (`Alice Chen`, role `RESPONDER`)
  - `sre-bob` (`Bob Morales`, role `SRE`)
  - `lead-carol` (`Carol Lindqvist`, role `LEAD`)

## 2. Incident State Machine (Hard Invariant)

Allowed status transitions:
- `OPEN` -> `INVESTIGATING`
- `INVESTIGATING` -> `MITIGATED` | `RESOLVED`
- `MITIGATED` -> `INVESTIGATING` | `RESOLVED`
- `RESOLVED` -> `CLOSED` | `INVESTIGATING`
- `CLOSED` -> *(terminal; no outgoing transitions)*

Additional transition rules:
1. **Reopen Rule**: Transitioning `RESOLVED` -> `INVESTIGATING` MUST provide a `reason` of at least **10 trimmed characters**. Otherwise rejected with error code `REOPEN_REASON_REQUIRED`.
2. **SEV-1 Resolution & Closure Governance**:
   - Transitioning a `SEV1` incident to `RESOLVED` or `CLOSED` requires:
     a. A non-empty `postmortemSummary` of at least **20 trimmed characters** (either already saved on the incident or supplied with the transition). Otherwise rejected with `POSTMORTEM_REQUIRED`.
     b. Actor authorization: the active responder MUST be either the incident's assigned `commanderId` OR have role `LEAD` (`lead-carol`). Otherwise rejected with `UNAUTHORIZED_SEV1_TRANSITION`.
3. **Invalid Transition**: Any transition not listed above is rejected with `INVALID_STATUS_TRANSITION`.

## 3. SLA Calculation Invariants

Deterministic resolution SLA targets by severity (in minutes):
- `SEV1`: `120` minutes (2h)
- `SEV2`: `360` minutes (6h)
- `SEV3`: `1440` minutes (24h)
- `SEV4`: `4320` minutes (72h)

`slaBreached` is `true` iff elapsed minutes between `createdAt` and (`resolvedAt ?? referenceNow`) strictly exceed `slaTargetMinutes`.
Escalating or de-escalating severity MUST immediately recompute `slaTargetMinutes` and `slaBreached`, and append a `SEVERITY_CHANGED` timeline entry.

## 4. Cross-Store Consistency (GraphQL -> OpenSearch)

Every GraphQL mutation that creates or modifies an Incident (`createIncident`, `transitionIncidentStatus`, `escalateIncidentSeverity`, `assignIncidentCommander`, `updateIncidentDetails`, `linkRunbook`, `addTimelineNote`) MUST synchronously index the updated incident document into OpenSearch (`PUT /incidents/_doc/:id`) before returning. Subsequent OpenSearch `_search` requests MUST immediately reflect updated status, severity, tags, commander, and summary text.

## 5. UI Conservation & Accessibility

- Disposable feature grains MUST compose exclusively from `@regen-ops/design-system`.
- All rendered routes MUST pass `axe-core` WCAG 2.1 AA with zero critical or serious violations.
- Every route MUST render a single `<h1>` heading and semantic landmarks.
- Domain/API errors MUST be rendered via `@regen-ops/design-system` `Alert` components with human-readable error copy—never unhandled crashes.
