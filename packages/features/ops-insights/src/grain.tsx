import { Link, useSearchParams } from "react-router";
import { Activity, ArrowUpRight, BarChart3, Layers } from "lucide-react";
import {
  INCIDENT_STATUSES,
  SERVICE_TIERS,
  SEVERITIES,
  type GrainLoadArgs,
  type GrainViewProps,
  type OpsInsightsGrain,
  type ServiceTier
} from "@regen-ops/contracts";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  ProgressBar,
  Select,
  severityTone,
  StatTile,
  statusTone
} from "@regen-ops/design-system";

const SERVICES_QUERY = /* GraphQL */ `
  query InsightsServices($tier: ServiceTier) {
    services(tier: $tier) {
      id
      name
      tier
      ownerTeam
      oncallResponder {
        id
        name
        role
      }
    }
  }
`;

export interface ServiceReliabilityRow {
  readonly id: string;
  readonly name: string;
  readonly tier: ServiceTier;
  readonly ownerTeam: string;
  readonly oncallName: string;
  readonly incidentCount: number;
}

export interface OpsInsightsLoaderData {
  readonly tierFilter: ServiceTier | "ALL";
  readonly totalIncidents: number;
  readonly activeIncidents: number;
  readonly openSev1Count: number;
  readonly slaBreachedCount: number;
  readonly slaBreachRatePct: number;
  readonly bySeverity: readonly { readonly key: string; readonly count: number }[];
  readonly byStatus: readonly { readonly key: string; readonly count: number }[];
  readonly byDay: readonly { readonly day: string; readonly count: number }[];
  readonly services: readonly ServiceReliabilityRow[];
}

async function load({ request, ctx }: GrainLoadArgs): Promise<OpsInsightsLoaderData> {
  const url = new URL(request.url);
  const rawTier = url.searchParams.get("tier");
  const tierSet = new Set<string>(SERVICE_TIERS);
  const tierFilter: ServiceTier | "ALL" =
    rawTier && tierSet.has(rawTier) ? (rawTier as ServiceTier) : "ALL";

  const [aggRes, gqlRes] = await Promise.all([
    ctx.opensearchClient.search("incidents", {
      size: 0,
      query: { match_all: {} },
      aggs: {
        by_severity: { terms: { field: "severity", size: 10 } },
        by_status: { terms: { field: "status", size: 10 } },
        by_service: { terms: { field: "serviceId", size: 20 } },
        by_sla_breached: { terms: { field: "slaBreached", size: 4 } },
        by_day: { date_histogram: { field: "createdAt", calendar_interval: "day" } }
      }
    }),
    ctx.graphqlClient.query<{
      services: {
        id: string;
        name: string;
        tier: ServiceTier;
        ownerTeam: string;
        oncallResponder: { id: string; name: string; role: string };
      }[];
    }>(SERVICES_QUERY, tierFilter === "ALL" ? {} : { tier: tierFilter })
  ]);

  const totalIncidents = aggRes.hits.total.value;
  const sevMap = new Map(
    (aggRes.aggregations?.by_severity?.buckets ?? []).map((b) => [String(b.key), b.doc_count])
  );
  const statusMap = new Map(
    (aggRes.aggregations?.by_status?.buckets ?? []).map((b) => [String(b.key), b.doc_count])
  );
  const serviceMap = new Map(
    (aggRes.aggregations?.by_service?.buckets ?? []).map((b) => [String(b.key), b.doc_count])
  );
  const slaMap = new Map(
    (aggRes.aggregations?.by_sla_breached?.buckets ?? []).map((b) => [String(b.key), b.doc_count])
  );

  const closedCount = statusMap.get("CLOSED") ?? 0;
  const activeIncidents = Math.max(0, totalIncidents - closedCount);
  const openSev1Count = sevMap.get("SEV1") ?? 0;
  const slaBreachedCount = slaMap.get("true") ?? 0;
  const slaBreachRatePct =
    totalIncidents > 0 ? Math.round((slaBreachedCount / totalIncidents) * 100) : 0;

  const bySeverity = SEVERITIES.map((sev) => ({
    key: sev,
    count: sevMap.get(sev) ?? 0
  }));
  const byStatus = INCIDENT_STATUSES.map((st) => ({
    key: st,
    count: statusMap.get(st) ?? 0
  }));
  const byDay = (aggRes.aggregations?.by_day?.buckets ?? []).map((b) => ({
    day: b.key_as_string ?? String(b.key),
    count: b.doc_count
  }));

  const services: ServiceReliabilityRow[] = gqlRes.services
    .map((svc) => ({
      id: svc.id,
      name: svc.name,
      tier: svc.tier,
      ownerTeam: svc.ownerTeam,
      oncallName: svc.oncallResponder.name,
      incidentCount: serviceMap.get(svc.id) ?? 0
    }))
    .sort((a, b) => b.incidentCount - a.incidentCount || a.name.localeCompare(b.name));

  return {
    tierFilter,
    totalIncidents,
    activeIncidents,
    openSev1Count,
    slaBreachedCount,
    slaBreachRatePct,
    bySeverity,
    byStatus,
    byDay,
    services
  };
}

function OpsInsightsView({ loaderData }: GrainViewProps<OpsInsightsLoaderData>) {
  const [, setSearchParams] = useSearchParams();
  const maxDayCount = Math.max(1, ...loaderData.byDay.map((d) => d.count));

  function onTierChange(value: string) {
    const next = new URLSearchParams();
    if (value !== "ALL") next.set("tier", value);
    setSearchParams(next);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line-subtle pb-4">
        <div className="space-y-1">
          <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
            OpenSearch Aggregations + GraphQL Service Graph
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Operations Insights
          </h1>
          <p className="text-sm text-ink-secondary">
            Live incident distribution, SLA compliance, and service ownership reliability posture.
          </p>
        </div>
        <Button asChild variant="secondary" size="sm">
          <Link to="/">
            Inspect Directory
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </Button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Total Incidents"
          value={loaderData.totalIncidents}
          detail="Indexed in OpenSearch"
          data-testid="kpi-total-incidents"
        />
        <StatTile
          label="Active Incidents"
          value={loaderData.activeIncidents}
          detail="Non-closed operational load"
          tone={loaderData.activeIncidents > 0 ? "warning" : "success"}
          data-testid="kpi-active-incidents"
        />
        <StatTile
          label="SEV1 Incidents"
          value={loaderData.openSev1Count}
          detail="Highest severity tier"
          tone={loaderData.openSev1Count > 0 ? "danger" : "success"}
          data-testid="kpi-sev1-incidents"
        />
        <StatTile
          label="SLA Breach Rate"
          value={`${loaderData.slaBreachRatePct}%`}
          detail={`${loaderData.slaBreachedCount} breached of ${loaderData.totalIncidents}`}
          tone={loaderData.slaBreachRatePct > 25 ? "danger" : "info"}
          data-testid="kpi-sla-breach-rate"
        />
      </div>

      {/* Severity & Status Breakdowns */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-accent-primary" aria-hidden="true" />
              Severity Distribution
            </CardTitle>
            <CardDescription>Click any severity level to pivot into Incident Directory.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loaderData.bySeverity.map((row) => (
              <div key={row.key} className="space-y-1">
                <div className="flex items-center justify-between">
                  <Link
                    to={`/?severity=${row.key}`}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-primary hover:underline"
                  >
                    <Badge tone={severityTone(row.key)}>{row.key}</Badge>
                    <span>Filter directory</span>
                  </Link>
                </div>
                <ProgressBar
                  label={row.key}
                  value={row.count}
                  max={loaderData.totalIncidents}
                  tone={severityTone(row.key)}
                  valueLabel={`${row.count} incidents`}
                />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-accent-primary" aria-hidden="true" />
              Lifecycle Status Breakdown
            </CardTitle>
            <CardDescription>Live state distribution across OpenSearch documents.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loaderData.byStatus.map((row) => (
              <div key={row.key} className="space-y-1">
                <div className="flex items-center justify-between">
                  <Link
                    to={`/?status=${row.key}`}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-primary hover:underline"
                  >
                    <Badge tone={statusTone(row.key)}>{row.key}</Badge>
                    <span>Filter directory</span>
                  </Link>
                </div>
                <ProgressBar
                  label={row.key}
                  value={row.count}
                  max={loaderData.totalIncidents}
                  tone={statusTone(row.key)}
                  valueLabel={`${row.count} incidents`}
                />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Service Reliability Table */}
      <Card>
        <CardHeader className="sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-accent-primary" aria-hidden="true" />
              Service Reliability Posture
            </CardTitle>
            <CardDescription>
              Joined from GraphQL service catalog and OpenSearch serviceId aggregations.
            </CardDescription>
          </div>
          <div className="w-44">
            <Select
              label="Filter by Tier"
              value={loaderData.tierFilter}
              onChange={(e) => onTierChange(e.target.value)}
              options={[
                { value: "ALL", label: "All Tiers" },
                { value: "TIER1", label: "TIER1 (Critical)" },
                { value: "TIER2", label: "TIER2 (Core)" },
                { value: "TIER3", label: "TIER3 (Supporting)" }
              ]}
            />
          </div>
        </CardHeader>
        <CardContent>
          <DataTable
            caption="Service reliability and incident ownership"
            rowKey={(r) => r.id}
            rows={loaderData.services}
            columns={[
              {
                id: "name",
                header: "Service",
                cell: (row) => (
                  <Link
                    to={`/?service=${row.id}`}
                    className="font-medium text-accent-primary hover:underline"
                  >
                    {row.name}
                  </Link>
                )
              },
              {
                id: "tier",
                header: "Tier",
                cell: (row) => (
                  <Badge tone={row.tier === "TIER1" ? "danger" : row.tier === "TIER2" ? "warning" : "neutral"}>
                    {row.tier}
                  </Badge>
                )
              },
              { id: "ownerTeam", header: "Owner Team", cell: (row) => row.ownerTeam },
              { id: "oncall", header: "On-Call", cell: (row) => row.oncallName },
              {
                id: "incidents",
                header: "Incidents",
                align: "right",
                cell: (row) => <span className="font-mono font-semibold">{row.incidentCount}</span>
              }
            ]}
          />
        </CardContent>
      </Card>

      {/* Daily Histogram */}
      <Card>
        <CardHeader>
          <CardTitle>Daily Incident Volume (OpenSearch date_histogram)</CardTitle>
          <CardDescription>Incidents grouped by UTC creation day.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {loaderData.byDay.map((bucket) => (
            <ProgressBar
              key={bucket.day}
              label={bucket.day}
              value={bucket.count}
              max={maxDayCount}
              tone="info"
              valueLabel={`${bucket.count} declared`}
            />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export const opsInsightsGrain: OpsInsightsGrain<OpsInsightsLoaderData> = {
  id: "ops-insights",
  title: "Operations Insights",
  load,
  View: OpsInsightsView
};
