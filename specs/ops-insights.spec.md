# Feature Specification: `ops-insights`

- **Grain ID**: `ops-insights`
- **Package**: `@regen-ops/feature-ops-insights`
- **Route**: `/insights`
- **Boundary Contract**: `OpsInsightsGrain` in `@regen-ops/contracts`

## 1. Purpose

Operational health overview combining **OpenSearch aggregations** (incident counts by severity, status, service, SLA breach rate, and daily volume histogram) with **GraphQL** service ownership metadata (`services` and on-call leads).

## 2. Data Fetching Behavior

- Loader executes:
  1. One OpenSearch `_search` request (`size: 0`) against `incidents` with `terms` aggregations (`by_severity`, `by_status`, `by_service`, `by_sla_breached`) and a `date_histogram` (`by_day`).
  2. One GraphQL query fetching `services` with owner team, tier, and on-call responder details.
- Total backend calls per load MUST be `<= 2`.
- Supports optional URL filter `?tier=TIER1|TIER2|TIER3` to scope the service reliability table.

## 3. Required UI & Accessible Controls

1. Single `<h1>` heading `"Operations Insights"`.
2. Top-level KPI `StatTile` strip displaying:
   - Total Incidents
   - Active (Non-Closed) Incidents
   - Open SEV-1 Incidents
   - SLA Breach Rate (%)
3. Severity & Status Breakdown cards with clear numeric counts and semantic progress bars/badges, plus deep links back to `/?severity=SEV1` or `/?status=INVESTIGATING` so operators can pivot directly into `incident-search`.
4. Service Reliability Table (`DataTable` from `@regen-ops/design-system`) joining OpenSearch `by_service` aggregation counts with GraphQL service ownership (`name`, `tier`, `ownerTeam`, `oncall`, `incidentCount`), with a tier filter (`All Tiers`, `TIER1`, `TIER2`, `TIER3`) stored in URL query param `tier` and link into `/?service=<id>`.
5. Daily Incident Volume breakdown list/bar representation from OpenSearch `date_histogram` buckets.
