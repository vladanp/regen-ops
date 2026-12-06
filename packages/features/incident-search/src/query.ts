import {
  INCIDENT_STATUSES,
  SEVERITIES,
  type IncidentStatus,
  type OpenSearchQueryClause,
  type OpenSearchSearchRequest,
  type Severity
} from "@regen-ops/contracts";

export type SortMode = "relevance" | "updated_desc" | "severity_asc";

export interface SearchFilterState {
  readonly q: string;
  readonly severity: readonly Severity[];
  readonly status: readonly IncidentStatus[];
  readonly service: readonly string[];
  readonly sort: SortMode;
  readonly page: number;
  readonly pageSize: number;
}

function parseListParam(params: URLSearchParams, key: string): string[] {
  const values = params
    .getAll(key)
    .flatMap((v) => v.split(","))
    .map((v) => v.trim())
    .filter(Boolean);
  return Array.from(new Set(values));
}

export function parseSearchUrl(url: URL): SearchFilterState {
  const q = (url.searchParams.get("q") ?? "").trim();

  const severitySet = new Set<string>(SEVERITIES);
  const statusSet = new Set<string>(INCIDENT_STATUSES);

  const severity = parseListParam(url.searchParams, "severity").filter((v): v is Severity =>
    severitySet.has(v)
  );
  const status = parseListParam(url.searchParams, "status").filter((v): v is IncidentStatus =>
    statusSet.has(v)
  );
  const service = parseListParam(url.searchParams, "service");

  const rawSort = url.searchParams.get("sort");
  const sort: SortMode =
    rawSort === "relevance" || rawSort === "updated_desc" || rawSort === "severity_asc"
      ? rawSort
      : q.length > 0
        ? "relevance"
        : "updated_desc";

  const rawPage = Number.parseInt(url.searchParams.get("page") ?? "1", 10);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;

  const rawPageSize = Number.parseInt(url.searchParams.get("pageSize") ?? "10", 10);
  const pageSize = Number.isFinite(rawPageSize)
    ? Math.max(1, Math.min(25, rawPageSize))
    : 10;

  return { q, severity, status, service, sort, page, pageSize };
}

export function buildOpenSearchRequest(filters: SearchFilterState): OpenSearchSearchRequest {
  const must: OpenSearchQueryClause[] = [];
  const filter: OpenSearchQueryClause[] = [];

  if (filters.q.length > 0) {
    must.push({
      multi_match: {
        query: filters.q,
        fields: ["id^4", "title^3", "summary^2", "tags^2", "serviceName"]
      }
    });
  } else {
    must.push({ match_all: {} });
  }

  if (filters.severity.length > 0) {
    filter.push({ terms: { severity: filters.severity } });
  }
  if (filters.status.length > 0) {
    filter.push({ terms: { status: filters.status } });
  }
  if (filters.service.length > 0) {
    filter.push({ terms: { serviceId: filters.service } });
  }

  const sort: OpenSearchSearchRequest["sort"] =
    filters.sort === "severity_asc"
      ? [{ severityRank: "asc" }, { updatedAt: "desc" }]
      : filters.sort === "updated_desc"
        ? [{ updatedAt: "desc" }]
        : [{ _score: "desc" }, { updatedAt: "desc" }];

  return {
    from: (filters.page - 1) * filters.pageSize,
    size: filters.pageSize,
    query: { bool: { must, filter } },
    sort,
    aggs: {
      by_severity: { terms: { field: "severity", size: 10 } },
      by_status: { terms: { field: "status", size: 10 } },
      by_service: { terms: { field: "serviceId", size: 20 } }
    },
    ...(filters.q.length > 0
      ? {
          highlight: {
            fields: {
              title: {},
              summary: {}
            }
          }
        }
      : {})
  };
}

export function serializeSearchFilters(filters: SearchFilterState): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  for (const s of filters.severity) params.append("severity", s);
  for (const st of filters.status) params.append("status", st);
  for (const svc of filters.service) params.append("service", svc);
  if (filters.sort) params.set("sort", filters.sort);
  if (filters.page > 1) params.set("page", String(filters.page));
  return params;
}
