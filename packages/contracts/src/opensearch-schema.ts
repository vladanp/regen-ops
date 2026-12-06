import type { IncidentStatus, Severity } from "./domain.js";

export const OPENSEARCH_INDICES = {
  incidents: "incidents",
  runbooks: "runbooks"
} as const;

export type OpenSearchIndexName = (typeof OPENSEARCH_INDICES)[keyof typeof OPENSEARCH_INDICES];

export interface IncidentSearchDocument {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly severity: Severity;
  readonly severityRank: number;
  readonly status: IncidentStatus;
  readonly serviceId: string;
  readonly serviceName: string;
  readonly commanderId: string;
  readonly commanderName: string;
  readonly tags: readonly string[];
  readonly runbookIds: readonly string[];
  readonly slaTargetMinutes: number;
  readonly slaBreached: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly resolvedAt: string | null;
}

export interface RunbookSearchDocument {
  readonly id: string;
  readonly title: string;
  readonly serviceId: string;
  readonly summary: string;
  readonly steps: readonly string[];
  readonly tags: readonly string[];
  readonly updatedAt: string;
}

export const INCIDENTS_INDEX_MAPPING = {
  mappings: {
    properties: {
      id: { type: "keyword" },
      title: { type: "text" },
      summary: { type: "text" },
      severity: { type: "keyword" },
      severityRank: { type: "integer" },
      status: { type: "keyword" },
      serviceId: { type: "keyword" },
      serviceName: { type: "keyword" },
      commanderId: { type: "keyword" },
      commanderName: { type: "keyword" },
      tags: { type: "keyword" },
      runbookIds: { type: "keyword" },
      slaTargetMinutes: { type: "integer" },
      slaBreached: { type: "boolean" },
      createdAt: { type: "date" },
      updatedAt: { type: "date" },
      resolvedAt: { type: "date" }
    }
  }
} as const;

export const RUNBOOKS_INDEX_MAPPING = {
  mappings: {
    properties: {
      id: { type: "keyword" },
      title: { type: "text" },
      serviceId: { type: "keyword" },
      summary: { type: "text" },
      steps: { type: "text" },
      tags: { type: "keyword" },
      updatedAt: { type: "date" }
    }
  }
} as const;

export interface OpenSearchQueryClause {
  readonly match_all?: Record<string, never>;
  readonly multi_match?: {
    readonly query: string;
    readonly fields: readonly string[];
  };
  readonly term?: Record<string, string | number | boolean>;
  readonly terms?: Record<string, readonly (string | number | boolean)[]>;
  readonly range?: Record<string, { readonly gte?: string | number; readonly lte?: string | number }>;
  readonly bool?: {
    readonly must?: readonly OpenSearchQueryClause[];
    readonly filter?: readonly OpenSearchQueryClause[];
    readonly should?: readonly OpenSearchQueryClause[];
    readonly minimum_should_match?: number;
  };
}

export interface OpenSearchAggregationSpec {
  readonly terms?: { readonly field: string; readonly size?: number };
  readonly date_histogram?: { readonly field: string; readonly calendar_interval: "day" | "week" };
  readonly range?: {
    readonly field: string;
    readonly ranges: readonly { readonly key?: string; readonly from?: number; readonly to?: number }[];
  };
}

export interface OpenSearchSearchRequest {
  readonly from?: number;
  readonly size?: number;
  readonly query?: OpenSearchQueryClause;
  readonly sort?: readonly (string | Record<string, "asc" | "desc" | { readonly order: "asc" | "desc" }>)[];
  readonly aggs?: Record<string, OpenSearchAggregationSpec>;
  readonly highlight?: {
    readonly fields: Record<string, Record<string, unknown>>;
    readonly pre_tags?: readonly string[];
    readonly post_tags?: readonly string[];
  };
}

export interface OpenSearchHit<TDoc> {
  readonly _index: string;
  readonly _id: string;
  readonly _score: number | null;
  readonly _source: TDoc;
  readonly highlight?: Record<string, readonly string[]>;
}

export interface OpenSearchAggBucket {
  readonly key: string | number | boolean;
  readonly key_as_string?: string;
  readonly doc_count: number;
}

export interface OpenSearchAggResult {
  readonly buckets: readonly OpenSearchAggBucket[];
}

export interface OpenSearchSearchResponse<TDoc> {
  readonly took: number;
  readonly timed_out: boolean;
  readonly hits: {
    readonly total: { readonly value: number; readonly relation: "eq" };
    readonly max_score: number | null;
    readonly hits: readonly OpenSearchHit<TDoc>[];
  };
  readonly aggregations?: Record<string, OpenSearchAggResult>;
}

export interface OpenSearchClient {
  search<TDoc>(
    index: OpenSearchIndexName,
    body: OpenSearchSearchRequest
  ): Promise<OpenSearchSearchResponse<TDoc>>;
  indexDocument<TDoc extends { readonly id: string }>(
    index: OpenSearchIndexName,
    doc: TDoc
  ): Promise<{ readonly result: "created" | "updated"; readonly _id: string }>;
  health(): Promise<{ readonly status: "green" | "yellow" | "red"; readonly indices: Record<string, number> }>;
}

export interface HttpOpenSearchClientOptions {
  readonly endpoint: string;
  readonly fetchImpl?: typeof fetch;
  readonly onTelemetry?: (event: {
    backend: "opensearch";
    operation: string;
    durationMs: number;
    status: number;
  }) => void;
}

export function createHttpOpenSearchClient(options: HttpOpenSearchClientOptions): OpenSearchClient {
  const fetchFn = options.fetchImpl ?? fetch;
  const baseUrl = options.endpoint.replace(/\/$/, "");

  return {
    async search<TDoc>(
      index: OpenSearchIndexName,
      body: OpenSearchSearchRequest
    ): Promise<OpenSearchSearchResponse<TDoc>> {
      const start = performance.now();
      const response = await fetchFn(`${baseUrl}/${index}/_search`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json"
        },
        body: JSON.stringify(body)
      });
      const durationMs = Math.round((performance.now() - start) * 100) / 100;
      options.onTelemetry?.({
        backend: "opensearch",
        operation: `${index}/_search`,
        durationMs,
        status: response.status
      });
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`OpenSearch _search on "${index}" failed (${response.status}): ${text}`);
      }
      return (await response.json()) as OpenSearchSearchResponse<TDoc>;
    },

    async indexDocument<TDoc extends { readonly id: string }>(
      index: OpenSearchIndexName,
      doc: TDoc
    ): Promise<{ readonly result: "created" | "updated"; readonly _id: string }> {
      const start = performance.now();
      const response = await fetchFn(`${baseUrl}/${index}/_doc/${encodeURIComponent(doc.id)}`, {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          accept: "application/json"
        },
        body: JSON.stringify(doc)
      });
      const durationMs = Math.round((performance.now() - start) * 100) / 100;
      options.onTelemetry?.({
        backend: "opensearch",
        operation: `${index}/_doc/${doc.id}`,
        durationMs,
        status: response.status
      });
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`OpenSearch indexDocument failed (${response.status}): ${text}`);
      }
      return (await response.json()) as { result: "created" | "updated"; _id: string };
    },

    async health() {
      const response = await fetchFn(`${baseUrl}/_cluster/health`);
      if (!response.ok) {
        throw new Error(`OpenSearch health check failed (${response.status})`);
      }
      return (await response.json()) as {
        status: "green" | "yellow" | "red";
        indices: Record<string, number>;
      };
    }
  };
}
