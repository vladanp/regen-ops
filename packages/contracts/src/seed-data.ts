import {
  computeSlaState,
  SEVERITY_RANK,
  type Incident,
  type Responder,
  type Runbook,
  type Service
} from "./domain.js";
import type { IncidentSearchDocument, RunbookSearchDocument } from "./opensearch-schema.js";

export const SEED_REFERENCE_TIME = "2026-12-06T08:00:00.000Z";

export const SEED_RESPONDERS: readonly Responder[] = [
  {
    id: "oncall-alice",
    name: "Alice Chen",
    email: "alice.chen@regenops.dev",
    role: "RESPONDER",
    team: "Core Commerce"
  },
  {
    id: "sre-bob",
    name: "Bob Morales",
    email: "bob.morales@regenops.dev",
    role: "SRE",
    team: "Platform Reliability"
  },
  {
    id: "lead-carol",
    name: "Carol Lindqvist",
    email: "carol.lindqvist@regenops.dev",
    role: "LEAD",
    team: "Incident Command"
  }
];

export const SEED_SERVICES: readonly Service[] = [
  {
    id: "checkout-api",
    name: "Checkout API",
    tier: "TIER1",
    ownerTeam: "Core Commerce",
    oncallResponderId: "oncall-alice",
    description: "Handles cart finalization, payment authorization orchestration, and order commit."
  },
  {
    id: "search-indexer",
    name: "Search Indexer",
    tier: "TIER1",
    ownerTeam: "Discovery Infrastructure",
    oncallResponderId: "sre-bob",
    description: "Streams domain mutations into OpenSearch clusters and manages shard rollovers."
  },
  {
    id: "auth-gateway",
    name: "Auth Gateway",
    tier: "TIER1",
    ownerTeam: "Identity & Trust",
    oncallResponderId: "lead-carol",
    description: "JWT verification, OAuth token exchange, and edge session revocation."
  },
  {
    id: "billing-ledger",
    name: "Billing Ledger",
    tier: "TIER2",
    ownerTeam: "FinOps Engineering",
    oncallResponderId: "oncall-alice",
    description: "Double-entry settlement ledger and invoice reconciliation pipelines."
  },
  {
    id: "edge-cdn",
    name: "Edge CDN Router",
    tier: "TIER2",
    ownerTeam: "Platform Reliability",
    oncallResponderId: "sre-bob",
    description: "Global POP traffic steering, TLS termination, and cache invalidation bus."
  },
  {
    id: "telemetry-ingest",
    name: "Telemetry Ingest",
    tier: "TIER3",
    ownerTeam: "Observability",
    oncallResponderId: "sre-bob",
    description: "OpenTelemetry collector fleet ingesting traces, metrics, and audit logs."
  }
];

export const SEED_RUNBOOKS: readonly Runbook[] = [
  {
    id: "RB-101",
    title: "Checkout Payment Timeout & Pool Saturation Recovery",
    serviceId: "checkout-api",
    summary: "Mitigate upstream payment processor latency spikes and drain exhausted DB connection pools.",
    steps: [
      "Verify p99 latency on payment-gateway circuit breaker dashboard.",
      "Reduce checkout-api worker concurrency flag from 64 to 32 via feature console.",
      "Recycle saturated read/write PgBouncer pools in us-east-1.",
      "Confirm 5xx rate drops below 0.2% for 5 consecutive minutes."
    ],
    tags: ["checkout", "payments", "timeout", "database", "pool"],
    updatedAt: "2026-12-01T10:00:00.000Z"
  },
  {
    id: "RB-102",
    title: "Checkout Webhook Dead-Letter Replay",
    serviceId: "checkout-api",
    summary: "Safely replay stuck payment settlement webhooks without double-charging orders.",
    steps: [
      "Inspect DLQ partition lag and confirm idempotency key store is healthy.",
      "Run replay CLI in dry-run mode for the affected 15-minute window.",
      "Execute bounded replay at 200 msg/sec and watch ledger reconciliation lag."
    ],
    tags: ["checkout", "webhooks", "dlq", "idempotency"],
    updatedAt: "2026-11-28T14:30:00.000Z"
  },
  {
    id: "RB-201",
    title: "OpenSearch Shard Relocation & Bulk Queue Backpressure",
    serviceId: "search-indexer",
    summary: "Relieve rejected bulk indexing tasks when OpenSearch hot nodes reach JVM heap pressure.",
    steps: [
      "Check _cat/thread_pool/write and JVM old-gen pressure on hot data nodes.",
      "Pause non-critical backfill consumers to preserve live mutation sync latency.",
      "Trigger force-merge on frozen indices and rebalance unassigned replicas."
    ],
    tags: ["opensearch", "indexing", "backpressure", "jvm", "shards"],
    updatedAt: "2026-12-03T09:15:00.000Z"
  },
  {
    id: "RB-202",
    title: "OpenSearch Mapping Conflict Rollover",
    serviceId: "search-indexer",
    summary: "Roll over write alias when an incompatible field mapping blocks document indexing.",
    steps: [
      "Identify rejecting field via search-indexer dead-letter error payload.",
      "Create versioned target index with explicit mapping and switch write alias.",
      "Trigger asynchronous reindex job from canonical GraphQL store."
    ],
    tags: ["opensearch", "mapping", "alias", "reindex"],
    updatedAt: "2026-11-25T16:45:00.000Z"
  },
  {
    id: "RB-301",
    title: "Auth Gateway JWKS Cache Stale Key Recovery",
    serviceId: "auth-gateway",
    summary: "Flush poisoned JWKS verification caches after emergency signing-key rotation.",
    steps: [
      "Confirm active kid list from identity provider discovery endpoint.",
      "Broadcast JWKS cache flush to all auth-gateway edge pods.",
      "Verify 401 token-signature error rate returns to baseline."
    ],
    tags: ["auth", "jwks", "jwt", "tokens", "rotation"],
    updatedAt: "2026-12-04T11:20:00.000Z"
  },
  {
    id: "RB-302",
    title: "OAuth Session Store Redis Failover",
    serviceId: "auth-gateway",
    summary: "Promote replica shard when primary Redis session cluster stalls.",
    steps: [
      "Validate replication offset across standby nodes.",
      "Execute controlled sentinel failover and monitor reconnect burst.",
      "Confirm login latency p95 stays below 180ms."
    ],
    tags: ["auth", "redis", "failover", "sessions"],
    updatedAt: "2026-11-22T08:00:00.000Z"
  },
  {
    id: "RB-401",
    title: "Billing Ledger Reconciliation Drift Audit",
    serviceId: "billing-ledger",
    summary: "Isolate out-of-balance journal batches and pause automated settlement payouts.",
    steps: [
      "Freeze automated payout cron via ops control plane.",
      "Run checksum diff between settlement stream and ledger journal partitions.",
      "Apply compensating journal entries with dual-approval audit log."
    ],
    tags: ["billing", "ledger", "reconciliation", "drift"],
    updatedAt: "2026-11-30T17:10:00.000Z"
  },
  {
    id: "RB-501",
    title: "Edge CDN Origin Shield Purging & Failover",
    serviceId: "edge-cdn",
    summary: "Bypass degraded origin shield POPs and route traffic to healthy secondary region.",
    steps: [
      "Check synthetic probe failure heatmap by POP.",
      "Shift affected POP traffic weight to 0% in edge routing table.",
      "Purge stale 502 cached responses across global edge nodes."
    ],
    tags: ["cdn", "edge", "failover", "cache", "502"],
    updatedAt: "2026-12-02T19:00:00.000Z"
  },
  {
    id: "RB-601",
    title: "Telemetry Collector Ring-Buffer Drop Mitigation",
    serviceId: "telemetry-ingest",
    summary: "Scale OpenTelemetry ingest workers and enable adaptive tail sampling during trace storms.",
    steps: [
      "Check dropped span counter per collector deployment.",
      "Lower non-error trace sampling ratio from 25% to 5%.",
      "Scale collector HPA floor from 6 to 12 replicas."
    ],
    tags: ["telemetry", "otel", "spans", "sampling"],
    updatedAt: "2026-12-01T12:00:00.000Z"
  }
];

interface SeedIncidentSpec {
  id: string;
  title: string;
  summary: string;
  severity: Incident["severity"];
  status: Incident["status"];
  serviceId: string;
  commanderId: string;
  tags: string[];
  runbookIds: string[];
  postmortemSummary: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  note?: string;
}

const RAW_INCIDENTS: readonly SeedIncidentSpec[] = [
  {
    id: "INC-1001",
    title: "Checkout payment gateway timeouts causing 504 spikes in us-east-1",
    summary:
      "Elevated 504 responses on POST /v2/checkout/commit after upstream payment processor TLS handshake latency jumped to 4.2s, saturating PgBouncer pools.",
    severity: "SEV1",
    status: "INVESTIGATING",
    serviceId: "checkout-api",
    commanderId: "oncall-alice",
    tags: ["checkout", "payments", "timeout", "us-east-1", "database"],
    runbookIds: ["RB-101"],
    postmortemSummary: null,
    createdAt: "2026-12-06T04:30:00.000Z",
    updatedAt: "2026-12-06T07:15:00.000Z",
    resolvedAt: null,
    note: "Isolated pool saturation to checkout-api worker shard 3; preparing connection cap rollback."
  },
  {
    id: "INC-1002",
    title: "Search indexer bulk queue rejections during catalog rollover",
    summary:
      "OpenSearch hot nodes rejected 12% of bulk indexing writes while nightly alias rollover overlapped with peak merchandising imports.",
    severity: "SEV2",
    status: "RESOLVED",
    serviceId: "search-indexer",
    commanderId: "sre-bob",
    tags: ["opensearch", "indexing", "backpressure"],
    runbookIds: ["RB-201"],
    postmortemSummary:
      "Rescheduled nightly index rollover outside peak traffic and added dynamic bulk queue backpressure throttling.",
    createdAt: "2026-12-05T18:00:00.000Z",
    updatedAt: "2026-12-05T21:10:00.000Z",
    resolvedAt: "2026-12-05T21:10:00.000Z"
  },
  {
    id: "INC-1003",
    title: "Telemetry collector minor span drops during staging load test",
    summary:
      "Staging synthetic burst briefly exceeded ring-buffer quota on telemetry-ingest collectors; production telemetry unaffected.",
    severity: "SEV3",
    status: "CLOSED",
    serviceId: "telemetry-ingest",
    commanderId: "sre-bob",
    tags: ["telemetry", "otel", "staging"],
    runbookIds: ["RB-601"],
    postmortemSummary: "Isolated staging traffic onto dedicated collector pool with independent rate limits.",
    createdAt: "2026-12-03T10:00:00.000Z",
    updatedAt: "2026-12-03T14:00:00.000Z",
    resolvedAt: "2026-12-03T13:20:00.000Z"
  },
  {
    id: "INC-1004",
    title: "Auth gateway intermittent 401 errors after JWKS rotation",
    summary:
      "Subset of edge auth-gateway pods retained stale JWKS signing keys for 9 minutes following scheduled rotation.",
    severity: "SEV2",
    status: "OPEN",
    serviceId: "auth-gateway",
    commanderId: "lead-carol",
    tags: ["auth", "jwks", "jwt", "tokens"],
    runbookIds: ["RB-301"],
    postmortemSummary: null,
    createdAt: "2026-12-06T07:20:00.000Z",
    updatedAt: "2026-12-06T07:45:00.000Z",
    resolvedAt: null
  },
  {
    id: "INC-1005",
    title: "Billing ledger settlement lag exceeding 45 minute SLO",
    summary:
      "Double-entry reconciliation batch stalled on currency rounding mismatch for JPY refund events.",
    severity: "SEV2",
    status: "MITIGATED",
    serviceId: "billing-ledger",
    commanderId: "oncall-alice",
    tags: ["billing", "ledger", "reconciliation", "currency"],
    runbookIds: ["RB-401"],
    postmortemSummary: null,
    createdAt: "2026-12-05T22:00:00.000Z",
    updatedAt: "2026-12-06T05:30:00.000Z",
    resolvedAt: null
  },
  {
    id: "INC-1006",
    title: "Edge CDN eu-central POP serving stale 502 responses",
    summary:
      "Frankfurt edge POP cached upstream 502 gateway errors for 120 seconds due to missing Cache-Control header on origin fallback.",
    severity: "SEV1",
    status: "MITIGATED",
    serviceId: "edge-cdn",
    commanderId: "lead-carol",
    tags: ["cdn", "edge", "502", "eu-central", "cache"],
    runbookIds: ["RB-501"],
    postmortemSummary:
      "Drained Frankfurt POP traffic to Amsterdam shield and patched origin error response headers to emit no-store.",
    createdAt: "2026-12-06T06:40:00.000Z",
    updatedAt: "2026-12-06T07:40:00.000Z",
    resolvedAt: null
  },
  {
    id: "INC-1007",
    title: "Checkout webhook dead-letter queue accumulation for Klarna orders",
    summary:
      "Webhook consumer encountered schema validation failures on optional metadata field from Klarna v3 callbacks.",
    severity: "SEV3",
    status: "INVESTIGATING",
    serviceId: "checkout-api",
    commanderId: "oncall-alice",
    tags: ["checkout", "webhooks", "dlq"],
    runbookIds: ["RB-102"],
    postmortemSummary: null,
    createdAt: "2026-12-05T14:00:00.000Z",
    updatedAt: "2026-12-06T02:00:00.000Z",
    resolvedAt: null
  },
  {
    id: "INC-1008",
    title: "OpenSearch field mapping conflict on incident custom metadata",
    summary:
      "Dynamic mapping inferred numeric type for metadata.buildRef, rejecting alphanumeric commit SHAs.",
    severity: "SEV3",
    status: "RESOLVED",
    serviceId: "search-indexer",
    commanderId: "sre-bob",
    tags: ["opensearch", "mapping", "reindex"],
    runbookIds: ["RB-202"],
    postmortemSummary: "Locked explicit keyword mapping in index template and reindexed affected documents.",
    createdAt: "2026-12-04T09:00:00.000Z",
    updatedAt: "2026-12-04T15:30:00.000Z",
    resolvedAt: "2026-12-04T15:30:00.000Z"
  },
  {
    id: "INC-1009",
    title: "OAuth Redis primary latency spikes causing slow SSO redirects",
    summary:
      "Background RDB snapshot on Redis primary increased p99 session lookup time from 4ms to 620ms.",
    severity: "SEV2",
    status: "RESOLVED",
    serviceId: "auth-gateway",
    commanderId: "lead-carol",
    tags: ["auth", "redis", "latency", "sessions"],
    runbookIds: ["RB-302"],
    postmortemSummary: "Moved RDB snapshots to dedicated read replica and tuned AOF fsync interval.",
    createdAt: "2026-12-04T16:00:00.000Z",
    updatedAt: "2026-12-04T19:00:00.000Z",
    resolvedAt: "2026-12-04T19:00:00.000Z"
  },
  {
    id: "INC-1010",
    title: "Telemetry trace sampling dashboard showing delayed metrics",
    summary:
      "Clock skew on two collector pods caused trace buckets to appear 3 minutes behind real time.",
    severity: "SEV4",
    status: "OPEN",
    serviceId: "telemetry-ingest",
    commanderId: "sre-bob",
    tags: ["telemetry", "clock-skew", "metrics"],
    runbookIds: [],
    postmortemSummary: null,
    createdAt: "2026-12-05T09:00:00.000Z",
    updatedAt: "2026-12-05T10:15:00.000Z",
    resolvedAt: null
  },
  {
    id: "INC-1011",
    title: "Billing invoice PDF export returning empty currency symbol",
    summary:
      "Locale fallback dropped CHF symbol on German-Swiss enterprise monthly invoice exports.",
    severity: "SEV4",
    status: "CLOSED",
    serviceId: "billing-ledger",
    commanderId: "oncall-alice",
    tags: ["billing", "pdf", "locale"],
    runbookIds: [],
    postmortemSummary: "Added Intl.NumberFormat fallback test coverage across all supported billing currencies.",
    createdAt: "2026-12-02T11:00:00.000Z",
    updatedAt: "2026-12-02T17:00:00.000Z",
    resolvedAt: "2026-12-02T16:30:00.000Z"
  },
  {
    id: "INC-1012",
    title: "Edge CDN TLS certificate renewal warning for legacy subdomain",
    summary:
      "ACME DNS-01 verification failed twice on static-legacy.regenops.dev due to stale TXT delegation record.",
    severity: "SEV3",
    status: "MITIGATED",
    serviceId: "edge-cdn",
    commanderId: "sre-bob",
    tags: ["cdn", "tls", "certificates"],
    runbookIds: [],
    postmortemSummary: null,
    createdAt: "2026-12-05T06:00:00.000Z",
    updatedAt: "2026-12-05T12:45:00.000Z",
    resolvedAt: null
  },
  {
    id: "INC-1013",
    title: "Checkout tax calculation fallback triggered for EU VAT lookups",
    summary:
      "Third-party VAT registry rate-limited validation requests; checkout fell back to cached rate tables cleanly.",
    severity: "SEV3",
    status: "RESOLVED",
    serviceId: "checkout-api",
    commanderId: "oncall-alice",
    tags: ["checkout", "tax", "vat", "rate-limit"],
    runbookIds: [],
    postmortemSummary: "Increased local VAT cache TTL from 15m to 6h with background refresh jitter.",
    createdAt: "2026-12-03T18:00:00.000Z",
    updatedAt: "2026-12-03T20:10:00.000Z",
    resolvedAt: "2026-12-03T20:10:00.000Z"
  },
  {
    id: "INC-1014",
    title: "Search relevance regression on hyphenated incident IDs",
    summary:
      "Standard analyzer tokenized INC-1001 into separate terms, lowering exact ID lookup ranking below body mentions.",
    severity: "SEV2",
    status: "CLOSED",
    serviceId: "search-indexer",
    commanderId: "sre-bob",
    tags: ["opensearch", "relevance", "analyzer"],
    runbookIds: ["RB-202"],
    postmortemSummary: "Boosted keyword id^4 subfield in search query contract and added exact-ID evaluation tests.",
    createdAt: "2026-12-01T13:00:00.000Z",
    updatedAt: "2026-12-01T18:30:00.000Z",
    resolvedAt: "2026-12-01T18:00:00.000Z"
  },
  {
    id: "INC-1015",
    title: "Auth gateway audit log delivery backlog to SIEM",
    summary:
      "Transient network partition delayed audit event flush by 22 minutes; zero audit records lost.",
    severity: "SEV4",
    status: "RESOLVED",
    serviceId: "auth-gateway",
    commanderId: "lead-carol",
    tags: ["auth", "audit", "siem"],
    runbookIds: [],
    postmortemSummary: "Added secondary syslog egress path and backlog alert threshold at 5 minutes.",
    createdAt: "2026-12-02T20:00:00.000Z",
    updatedAt: "2026-12-02T23:00:00.000Z",
    resolvedAt: "2026-12-02T23:00:00.000Z"
  },
  {
    id: "INC-1016",
    title: "Billing ledger duplicate webhook alert noise in Slack",
    summary:
      "Idempotent duplicate retries emitted warning-level logs that triggered on-call pager rules unnecessarily.",
    severity: "SEV4",
    status: "OPEN",
    serviceId: "billing-ledger",
    commanderId: "oncall-alice",
    tags: ["billing", "alerting", "idempotency"],
    runbookIds: ["RB-401"],
    postmortemSummary: null,
    createdAt: "2026-12-06T03:00:00.000Z",
    updatedAt: "2026-12-06T03:30:00.000Z",
    resolvedAt: null
  }
];

export function createSeedIncidents(referenceNowIso = SEED_REFERENCE_TIME): Incident[] {
  const responderMap = new Map(SEED_RESPONDERS.map((r) => [r.id, r]));

  return RAW_INCIDENTS.map((raw) => {
    const sla = computeSlaState(raw.severity, raw.createdAt, referenceNowIso, raw.resolvedAt);
    const commander = responderMap.get(raw.commanderId) ?? SEED_RESPONDERS[0]!;

    const timeline: Incident["timeline"] = [
      {
        id: `evt-${raw.id}-1`,
        type: "CREATED",
        actorId: commander.id,
        actorName: commander.name,
        timestamp: raw.createdAt,
        message: `Declared ${raw.severity} incident on ${raw.serviceId}.`
      },
      ...(raw.note
        ? [
            {
              id: `evt-${raw.id}-2`,
              type: "NOTE" as const,
              actorId: commander.id,
              actorName: commander.name,
              timestamp: raw.updatedAt,
              message: raw.note
            }
          ]
        : [])
    ];

    return {
      id: raw.id,
      title: raw.title,
      summary: raw.summary,
      severity: raw.severity,
      status: raw.status,
      serviceId: raw.serviceId,
      commanderId: raw.commanderId,
      tags: [...raw.tags],
      runbookIds: [...raw.runbookIds],
      postmortemSummary: raw.postmortemSummary,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      resolvedAt: raw.resolvedAt,
      slaTargetMinutes: sla.slaTargetMinutes,
      slaBreached: sla.slaBreached,
      timeline
    };
  });
}

export function incidentToSearchDocument(
  incident: Incident,
  services: readonly Service[] = SEED_SERVICES,
  responders: readonly Responder[] = SEED_RESPONDERS
): IncidentSearchDocument {
  const service = services.find((s) => s.id === incident.serviceId);
  const commander = responders.find((r) => r.id === incident.commanderId);

  return {
    id: incident.id,
    title: incident.title,
    summary: incident.summary,
    severity: incident.severity,
    severityRank: SEVERITY_RANK[incident.severity],
    status: incident.status,
    serviceId: incident.serviceId,
    serviceName: service?.name ?? incident.serviceId,
    commanderId: incident.commanderId,
    commanderName: commander?.name ?? incident.commanderId,
    tags: [...incident.tags],
    runbookIds: [...incident.runbookIds],
    slaTargetMinutes: incident.slaTargetMinutes,
    slaBreached: incident.slaBreached,
    createdAt: incident.createdAt,
    updatedAt: incident.updatedAt,
    resolvedAt: incident.resolvedAt
  };
}

export function runbookToSearchDocument(runbook: Runbook): RunbookSearchDocument {
  return {
    id: runbook.id,
    title: runbook.title,
    serviceId: runbook.serviceId,
    summary: runbook.summary,
    steps: [...runbook.steps],
    tags: [...runbook.tags],
    updatedAt: runbook.updatedAt
  };
}
