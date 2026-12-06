# Feature Specification: `incident-search`

- **Grain ID**: `incident-search`
- **Package**: `@regen-ops/feature-incident-search`
- **Route**: `/`
- **Boundary Contract**: `IncidentSearchGrain` in `@regen-ops/contracts`

## 1. Purpose

Primary operational search and triage directory powered by **OpenSearch** (`_search` with BM25 full-text query, faceted `terms` aggregations, snippet highlighting, sorting, and pagination) plus a **GraphQL** mutation entry point to declare a new incident.

## 2. URL Query Parameters (Source of Truth)

The loader MUST parse and normalize URL query parameters deterministically:
- `q`: free-text query string (trimmed, default `""`)
- `severity`: repeatable or comma-separated `Severity` filter (`SEV1 | SEV2 | SEV3 | SEV4`)
- `status`: repeatable or comma-separated `IncidentStatus` filter
- `service`: repeatable or comma-separated `serviceId` filter
- `sort`: `relevance` (default when `q` is non-empty) | `updated_desc` (default when `q` is empty) | `severity_asc`
- `page`: 1-based positive integer (invalid/negative/NaN values normalize to `1`)
- `pageSize`: fixed at `10` (clamped between `1` and `25`)

All filter, search, sort, and page interactions MUST update URL search params so direct reloads and shared URLs SSR the exact same state.

## 3. Data Fetching Behavior

- Loader executes a single OpenSearch `_search` request against index `incidents` (and a lightweight GraphQL query for `services` + `responders` needed by the New Incident form and service labels—maximum 2 backend calls per load, no N+1).
- OpenSearch query MUST:
  - Apply `multi_match` across `title^3`, `summary^2`, `tags^2`, `id^4` when `q` is non-empty, or `match_all` when empty.
  - Apply `filter` terms clauses for active `severity`, `status`, and `service` filters.
  - Request `terms` aggregations for `severity`, `status`, and `serviceId` (with counts displayed in the facet sidebar).
  - Request `highlight` fragments for `title` and `summary` when `q` is non-empty.
- Action supports `intent="create-incident"` which calls GraphQL `createIncident` mutation, validates non-empty title (≥5 chars) and summary (≥10 chars), and redirects to `/incidents/:newId` (or returns structured field/domain error without losing form context).

## 4. Required UI & Accessible Controls

1. Single `<h1>` heading: `"Incident Directory"` (or containing `"Incident Directory"`).
2. Search form with accessible label `"Search incidents"` (`name="q"`) and submit button `"Search"`.
3. Facet controls using `@regen-ops/design-system` `FacetGroup` for **Severity**, **Status**, and **Service**, displaying live aggregation counts and a `"Clear filters"` control when any filter or query is active.
4. Sort selector labeled `"Sort by"` supporting Relevance, Recently Updated, and Highest Severity.
5. Result list rendering each matching incident with:
   - Clickable link to `/incidents/<id>` showing incident `id` and `title`
   - Severity and Status badges (`data-testid="incident-row-<id>"`)
   - Highlighted snippet when OpenSearch returns highlights (safely rendered without `dangerouslySetInnerHTML`, parsing `<em>` markers into `<mark>` or `<em>` React nodes!)
   - Service name, tags, SLA breach indicator when `slaBreached === true`.
6. Empty state via `@regen-ops/design-system` `EmptyState` when `total === 0` with a button/link to reset filters.
7. Pagination controls (`Previous` / `Next` + `"Page X of Y"`) when `total > pageSize`.
8. `"Declare Incident"` dialog/drawer trigger allowing operators to submit a new incident (title, summary, severity, service) via React Router form action.
