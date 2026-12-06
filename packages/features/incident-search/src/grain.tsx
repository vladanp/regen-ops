import { useState } from "react";
import { Form, Link, redirect, useNavigation, useSearchParams } from "react-router";
import { AlertTriangle, Clock, Plus, RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import {
  formatDurationMinutes,
  GraphQLBoundaryError,
  INCIDENT_STATUSES,
  SEVERITIES,
  type GrainActionArgs,
  type GrainLoadArgs,
  type GrainViewProps,
  type IncidentSearchDocument,
  type IncidentSearchGrain,
  type OpenSearchAggBucket,
  type Severity
} from "@regen-ops/contracts";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  EmptyState,
  FacetGroup,
  HiddenField,
  HighlightedText,
  Input,
  Select,
  severityTone,
  statusTone,
  Textarea
} from "@regen-ops/design-system";
import {
  buildOpenSearchRequest,
  parseSearchUrl,
  serializeSearchFilters,
  type SearchFilterState,
  type SortMode
} from "./query.js";

const SERVICES_AND_RESPONDERS_QUERY = /* GraphQL */ `
  query DirectoryMetadata {
    services {
      id
      name
      tier
    }
    responders {
      id
      name
      role
    }
  }
`;

const CREATE_INCIDENT_MUTATION = /* GraphQL */ `
  mutation CreateIncident($input: CreateIncidentInput!) {
    createIncident(input: $input) {
      id
    }
  }
`;

export interface IncidentSearchHitView {
  readonly doc: IncidentSearchDocument;
  readonly score: number | null;
  readonly highlightedTitle?: string;
  readonly highlightedSummary?: string;
}

export interface IncidentSearchLoaderData {
  readonly filters: SearchFilterState;
  readonly total: number;
  readonly tookMs: number;
  readonly hits: readonly IncidentSearchHitView[];
  readonly facets: {
    readonly severity: readonly OpenSearchAggBucket[];
    readonly status: readonly OpenSearchAggBucket[];
    readonly service: readonly OpenSearchAggBucket[];
  };
  readonly services: readonly { readonly id: string; readonly name: string; readonly tier: string }[];
  readonly responders: readonly { readonly id: string; readonly name: string; readonly role: string }[];
}

export interface IncidentSearchActionData {
  readonly ok: boolean;
  readonly error?: { readonly code: string; readonly message: string };
}

async function load({ request, ctx }: GrainLoadArgs): Promise<IncidentSearchLoaderData> {
  const url = new URL(request.url);
  const filters = parseSearchUrl(url);
  const osBody = buildOpenSearchRequest(filters);

  const [searchRes, meta] = await Promise.all([
    ctx.opensearchClient.search<IncidentSearchDocument>("incidents", osBody),
    ctx.graphqlClient.query<{
      services: { id: string; name: string; tier: string }[];
      responders: { id: string; name: string; role: string }[];
    }>(SERVICES_AND_RESPONDERS_QUERY)
  ]);

  return {
    filters,
    total: searchRes.hits.total.value,
    tookMs: searchRes.took,
    hits: searchRes.hits.hits.map((h) => ({
      doc: h._source,
      score: h._score,
      highlightedTitle: h.highlight?.title?.[0],
      highlightedSummary: h.highlight?.summary?.[0]
    })),
    facets: {
      severity: searchRes.aggregations?.by_severity?.buckets ?? [],
      status: searchRes.aggregations?.by_status?.buckets ?? [],
      service: searchRes.aggregations?.by_service?.buckets ?? []
    },
    services: meta.services,
    responders: meta.responders
  };
}

async function act({ request, ctx }: GrainActionArgs): Promise<IncidentSearchActionData | Response> {
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");

  if (intent !== "create-incident") {
    return {
      ok: false,
      error: { code: "VALIDATION_ERROR", message: `Unsupported action intent "${intent}".` }
    };
  }

  const title = String(formData.get("title") ?? "").trim();
  const summary = String(formData.get("summary") ?? "").trim();
  const severity = String(formData.get("severity") ?? "SEV2") as Severity;
  const serviceId = String(formData.get("serviceId") ?? "");
  const rawTags = String(formData.get("tags") ?? "");
  const tags = rawTags
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  try {
    const res = await ctx.graphqlClient.query<{ createIncident: { id: string } }>(
      CREATE_INCIDENT_MUTATION,
      {
        input: { title, summary, severity, serviceId, tags }
      }
    );
    return redirect(`/incidents/${res.createIncident.id}`);
  } catch (err) {
    if (err instanceof GraphQLBoundaryError) {
      return { ok: false, error: { code: err.code, message: err.message } };
    }
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: err instanceof Error ? err.message : "Failed to declare incident."
      }
    };
  }
}

function buildBucketMap(buckets: readonly OpenSearchAggBucket[]): Map<string, number> {
  return new Map(buckets.map((b) => [String(b.key), b.doc_count]));
}

function IncidentSearchView({
  loaderData,
  actionData
}: GrainViewProps<IncidentSearchLoaderData, IncidentSearchActionData>) {
  const { filters, total, tookMs, hits, facets, services } = loaderData;
  const [, setSearchParams] = useSearchParams();
  const navigation = useNavigation();
  const [dialogOpen, setDialogOpen] = useState(Boolean(actionData && !actionData.ok));

  const isSubmitting = navigation.state === "submitting";
  const totalPages = Math.max(1, Math.ceil(total / filters.pageSize));
  const hasActiveFilters =
    filters.q.length > 0 ||
    filters.severity.length > 0 ||
    filters.status.length > 0 ||
    filters.service.length > 0;

  const sevCounts = buildBucketMap(facets.severity);
  const statusCounts = buildBucketMap(facets.status);
  const serviceCounts = buildBucketMap(facets.service);

  function updateFilters(patch: Partial<SearchFilterState>) {
    const next: SearchFilterState = {
      ...filters,
      ...patch,
      page: patch.page ?? 1
    };
    setSearchParams(serializeSearchFilters(next));
  }

  function toggleValue<T extends string>(current: readonly T[], value: T): T[] {
    return current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
  }

  function clearAllFilters() {
    setSearchParams(new URLSearchParams());
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line-subtle pb-4">
        <div className="space-y-1">
          <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
            OpenSearch Index · incidents
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Incident Directory
          </h1>
          <p className="text-sm text-ink-secondary">
            Full-text BM25 search, faceted filtering, and live GraphQL mutation sync.
          </p>
        </div>

        <Dialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          title="Declare New Incident"
          description="Creates a canonical incident in GraphQL and immediately indexes it into OpenSearch."
          trigger={
            <Button variant="primary" data-testid="declare-incident-trigger">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Declare Incident
            </Button>
          }
        >
          <Form method="post" className="space-y-4">
            <HiddenField name="intent" value="create-incident" />
            {actionData?.error ? (
              <Alert variant="danger" title={`Error (${actionData.error.code})`}>
                {actionData.error.message}
              </Alert>
            ) : null}
            <Input
              label="Incident Title"
              name="title"
              required
              placeholder="e.g. Payment webhook retries stalling in eu-west-1"
            />
            <Textarea
              label="Operational Summary"
              name="summary"
              required
              rows={3}
              placeholder="Describe impact, symptoms, and initial blast radius..."
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                label="Severity"
                name="severity"
                defaultValue="SEV2"
                options={SEVERITIES.map((s) => ({ value: s, label: s }))}
              />
              <Select
                label="Affected Service"
                name="serviceId"
                defaultValue={services[0]?.id ?? "checkout-api"}
                options={services.map((s) => ({ value: s.id, label: `${s.name} (${s.tier})` }))}
              />
            </div>
            <Input
              label="Tags (comma-separated)"
              name="tags"
              placeholder="payments, timeout, eu-west-1"
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={isSubmitting}>
                {isSubmitting ? "Declaring..." : "Create Incident"}
              </Button>
            </div>
          </Form>
        </Dialog>
      </div>

      {/* Search Bar & Sort */}
      <Card>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Form method="get" className="flex flex-1 items-end gap-2">
            {filters.severity.map((s) => (
              <HiddenField key={`sev-${s}`} name="severity" value={s} />
            ))}
            {filters.status.map((st) => (
              <HiddenField key={`st-${st}`} name="status" value={st} />
            ))}
            {filters.service.map((svc) => (
              <HiddenField key={`svc-${svc}`} name="service" value={svc} />
            ))}
            <HiddenField name="sort" value={filters.sort} />
            <div className="flex-1">
              <Input
                label="Search incidents"
                name="q"
                defaultValue={filters.q}
                key={filters.q}
                placeholder="Search by ID (INC-1001), symptoms, tags, or service..."
              />
            </div>
            <Button type="submit" variant="primary">
              <Search className="h-4 w-4" aria-hidden="true" />
              Search
            </Button>
          </Form>

          <div className="w-full sm:w-52">
            <Select
              label="Sort by"
              value={filters.sort}
              onChange={(e) => updateFilters({ sort: e.target.value as SortMode })}
              options={[
                { value: "relevance", label: "Relevance (BM25)" },
                { value: "updated_desc", label: "Recently Updated" },
                { value: "severity_asc", label: "Highest Severity" }
              ]}
            />
          </div>
        </CardContent>
      </Card>

      {/* Main Split: Facet Sidebar + Results */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="space-y-5 lg:col-span-3" aria-label="Search facets">
          <Card>
            <CardContent className="space-y-5">
              <div className="flex items-center justify-between border-b border-line-subtle pb-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  Facets
                </span>
                {hasActiveFilters ? (
                  <Button variant="ghost" size="sm" onClick={clearAllFilters}>
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Clear filters
                  </Button>
                ) : null}
              </div>

              <FacetGroup
                title="Severity"
                testId="facet-severity"
                options={SEVERITIES.map((sev) => ({
                  value: sev,
                  label: sev,
                  count: sevCounts.get(sev) ?? 0,
                  active: filters.severity.includes(sev)
                }))}
                onToggle={(v) =>
                  updateFilters({ severity: toggleValue(filters.severity, v as Severity) })
                }
              />

              <FacetGroup
                title="Status"
                testId="facet-status"
                options={INCIDENT_STATUSES.map((st) => ({
                  value: st,
                  label: st,
                  count: statusCounts.get(st) ?? 0,
                  active: filters.status.includes(st)
                }))}
                onToggle={(v) =>
                  updateFilters({
                    status: toggleValue(filters.status, v as (typeof INCIDENT_STATUSES)[number])
                  })
                }
              />

              <FacetGroup
                title="Service"
                testId="facet-service"
                options={services.map((svc) => ({
                  value: svc.id,
                  label: svc.name,
                  count: serviceCounts.get(svc.id) ?? 0,
                  active: filters.service.includes(svc.id)
                }))}
                onToggle={(v) => updateFilters({ service: toggleValue(filters.service, v) })}
              />
            </CardContent>
          </Card>
        </aside>

        <section className="space-y-4 lg:col-span-9" aria-label="Incident results">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span data-testid="search-result-count">
              Showing <strong className="font-mono text-ink-primary">{hits.length}</strong> of{" "}
              <strong className="font-mono text-ink-primary">{total}</strong> incidents
              {filters.q ? ` matching "${filters.q}"` : ""}
            </span>
            <span className="font-mono">OpenSearch took {tookMs}ms</span>
          </div>

          {hits.length === 0 ? (
            <EmptyState
              title="No matching incidents"
              description="No incidents matched your current search query and facet selection. Clear active filters to inspect the full operational directory."
              action={
                <Button variant="secondary" onClick={clearAllFilters}>
                  Reset Filters
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {hits.map(({ doc, highlightedTitle, highlightedSummary }) => (
                <Card key={doc.id} data-testid={`incident-row-${doc.id}`}>
                  <CardContent className="space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-accent-primary">
                            {doc.id}
                          </span>
                          <Badge tone={severityTone(doc.severity)}>{doc.severity}</Badge>
                          <Badge tone={statusTone(doc.status)}>{doc.status}</Badge>
                          {doc.slaBreached ? (
                            <Badge tone="danger">
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              SLA Breached
                            </Badge>
                          ) : null}
                        </div>
                        <h2 className="text-base font-semibold leading-snug text-ink-primary">
                          <Link
                            to={`/incidents/${doc.id}`}
                            className="hover:text-accent-primary hover:underline"
                          >
                            {highlightedTitle ? (
                              <HighlightedText snippet={highlightedTitle} />
                            ) : (
                              doc.title
                            )}
                          </Link>
                        </h2>
                      </div>
                      <Button asChild variant="secondary" size="sm">
                        <Link to={`/incidents/${doc.id}`}>Open Workbench</Link>
                      </Button>
                    </div>

                    <p className="text-sm leading-relaxed text-ink-secondary">
                      {highlightedSummary ? (
                        <HighlightedText snippet={highlightedSummary} />
                      ) : (
                        doc.summary
                      )}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2.5 text-xs text-ink-muted">
                      <div className="flex flex-wrap items-center gap-3">
                        <span>
                          Service: <strong className="text-ink-secondary">{doc.serviceName}</strong>
                        </span>
                        <span>
                          Commander:{" "}
                          <strong className="text-ink-secondary">{doc.commanderName}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          SLA {formatDurationMinutes(doc.slaTargetMinutes)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {doc.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-sm bg-surface-subtle px-1.5 py-0.5 font-mono text-xs text-ink-secondary"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {total > filters.pageSize ? (
            <div className="flex items-center justify-between border-t border-line-subtle pt-4">
              <span className="font-mono text-xs text-ink-muted">
                Page {filters.page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={filters.page <= 1}
                  onClick={() => updateFilters({ page: filters.page - 1 })}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={filters.page >= totalPages}
                  onClick={() => updateFilters({ page: filters.page + 1 })}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

export const incidentSearchGrain: IncidentSearchGrain<
  IncidentSearchLoaderData,
  IncidentSearchActionData
> = {
  id: "incident-search",
  title: "Incident Directory",
  load,
  act,
  View: IncidentSearchView
};

export { parseSearchUrl, buildOpenSearchRequest, serializeSearchFilters };
