import { GraphQLError } from "graphql";
import {
  computeSlaState,
  createSeedIncidents,
  incidentToSearchDocument,
  SEED_REFERENCE_TIME,
  SEED_RESPONDERS,
  SEED_RUNBOOKS,
  SEED_SERVICES,
  validateStatusTransition,
  type DomainErrorCode,
  type Incident,
  type IncidentStatus,
  type OpenSearchClient,
  type Responder,
  type Runbook,
  type Service,
  type ServiceTier,
  type Severity
} from "@regen-ops/contracts";

function domainError(code: DomainErrorCode, message: string): never {
  throw new GraphQLError(message, {
    extensions: { code }
  });
}

export class IncidentDomainStore {
  private incidents = new Map<string, Incident>();
  private readonly services = new Map<string, Service>();
  private readonly responders = new Map<string, Responder>();
  private readonly runbooks = new Map<string, Runbook>();
  private nextIdNum = 1017;
  private eventSeq = 100;
  private referenceNowIso = SEED_REFERENCE_TIME;

  constructor(private readonly opensearchClient?: OpenSearchClient) {
    this.reset();
  }

  reset(referenceNowIso = SEED_REFERENCE_TIME): void {
    this.referenceNowIso = referenceNowIso;
    this.incidents = new Map(createSeedIncidents(referenceNowIso).map((i) => [i.id, i]));
    this.services.clear();
    for (const s of SEED_SERVICES) this.services.set(s.id, s);
    this.responders.clear();
    for (const r of SEED_RESPONDERS) this.responders.set(r.id, r);
    this.runbooks.clear();
    for (const rb of SEED_RUNBOOKS) this.runbooks.set(rb.id, rb);
    this.nextIdNum = 1017;
    this.eventSeq = 100;
  }

  resolveActor(actorId?: string | null): Responder {
    if (actorId && this.responders.has(actorId)) {
      return this.responders.get(actorId)!;
    }
    return this.responders.get("oncall-alice")!;
  }

  listResponders(): Responder[] {
    return Array.from(this.responders.values());
  }

  getResponder(id: string): Responder {
    const found = this.responders.get(id);
    if (!found) domainError("NOT_FOUND", `Responder "${id}" not found.`);
    return found;
  }

  listServices(tier?: ServiceTier | null): Service[] {
    const all = Array.from(this.services.values());
    return tier ? all.filter((s) => s.tier === tier) : all;
  }

  getService(id: string): Service {
    const found = this.services.get(id);
    if (!found) domainError("NOT_FOUND", `Service "${id}" not found.`);
    return found;
  }

  listRunbooks(serviceId?: string | null): Runbook[] {
    const all = Array.from(this.runbooks.values());
    return serviceId ? all.filter((r) => r.serviceId === serviceId) : all;
  }

  getRunbook(id: string): Runbook {
    const found = this.runbooks.get(id);
    if (!found) domainError("NOT_FOUND", `Runbook "${id}" not found.`);
    return found;
  }

  getIncident(id: string): Incident | null {
    return this.incidents.get(id) ?? null;
  }

  listIncidents(limit?: number | null): Incident[] {
    const all = Array.from(this.incidents.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
    return limit && limit > 0 ? all.slice(0, limit) : all;
  }

  private nextTimestamp(): string {
    // Advance deterministic reference clock slightly per mutation for clear timeline ordering
    const baseMs = Date.parse(this.referenceNowIso);
    this.eventSeq += 1;
    return new Date(baseMs + this.eventSeq * 1000).toISOString();
  }

  private async persistAndSync(updated: Incident): Promise<Incident> {
    this.incidents.set(updated.id, updated);
    if (this.opensearchClient) {
      try {
        const doc = incidentToSearchDocument(
          updated,
          this.listServices(),
          this.listResponders()
        );
        await this.opensearchClient.indexDocument("incidents", doc);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        domainError("OPENSEARCH_SYNC_FAILED", `Failed to sync incident ${updated.id} to OpenSearch: ${msg}`);
      }
    }
    return updated;
  }

  async createIncident(
    input: {
      title: string;
      summary: string;
      severity: Severity;
      serviceId: string;
      commanderId?: string | null;
      tags?: readonly string[] | null;
    },
    actor: Responder
  ): Promise<Incident> {
    const title = input.title.trim();
    const summary = input.summary.trim();
    if (title.length < 5) {
      domainError("VALIDATION_ERROR", "Incident title must be at least 5 characters.");
    }
    if (summary.length < 10) {
      domainError("VALIDATION_ERROR", "Incident summary must be at least 10 characters.");
    }
    const service = this.getService(input.serviceId);
    const commander = input.commanderId
      ? this.getResponder(input.commanderId)
      : this.getResponder(service.oncallResponderId);

    const id = `INC-${this.nextIdNum++}`;
    const now = this.nextTimestamp();
    const tags = Array.from(
      new Set((input.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean))
    );
    const sla = computeSlaState(input.severity, now, now, null);

    const incident: Incident = {
      id,
      title,
      summary,
      severity: input.severity,
      status: "OPEN",
      serviceId: service.id,
      commanderId: commander.id,
      tags,
      runbookIds: [],
      postmortemSummary: null,
      createdAt: now,
      updatedAt: now,
      resolvedAt: null,
      slaTargetMinutes: sla.slaTargetMinutes,
      slaBreached: sla.slaBreached,
      timeline: [
        {
          id: `evt-${id}-${this.eventSeq}`,
          type: "CREATED",
          actorId: actor.id,
          actorName: actor.name,
          timestamp: now,
          message: `Declared ${input.severity} incident on ${service.name}.`
        }
      ]
    };

    return this.persistAndSync(incident);
  }

  async transitionIncidentStatus(
    input: {
      incidentId: string;
      targetStatus: IncidentStatus;
      reason?: string | null;
      postmortemSummary?: string | null;
    },
    actor: Responder
  ): Promise<Incident> {
    const existing = this.incidents.get(input.incidentId);
    if (!existing) domainError("NOT_FOUND", `Incident "${input.incidentId}" not found.`);

    const validation = validateStatusTransition({
      incident: existing,
      targetStatus: input.targetStatus,
      actor,
      reason: input.reason,
      postmortemSummary: input.postmortemSummary
    });
    if (!validation.valid) {
      domainError(validation.code, validation.message);
    }

    const now = this.nextTimestamp();
    const nextPostmortem =
      input.postmortemSummary && input.postmortemSummary.trim().length > 0
        ? input.postmortemSummary.trim()
        : existing.postmortemSummary;

    const nextResolvedAt =
      input.targetStatus === "RESOLVED"
        ? now
        : input.targetStatus === "INVESTIGATING"
          ? null
          : existing.resolvedAt;

    const sla = computeSlaState(existing.severity, existing.createdAt, now, nextResolvedAt);
    const detailSuffix = input.reason?.trim() ? ` Reason: ${input.reason.trim()}` : "";

    const updated: Incident = {
      ...existing,
      status: input.targetStatus,
      postmortemSummary: nextPostmortem,
      resolvedAt: nextResolvedAt,
      updatedAt: now,
      slaTargetMinutes: sla.slaTargetMinutes,
      slaBreached: sla.slaBreached,
      timeline: [
        ...existing.timeline,
        {
          id: `evt-${existing.id}-${this.eventSeq}`,
          type: "STATUS_CHANGED",
          actorId: actor.id,
          actorName: actor.name,
          timestamp: now,
          message: `Transitioned status from ${existing.status} to ${input.targetStatus}.${detailSuffix}`
        }
      ]
    };

    return this.persistAndSync(updated);
  }

  async escalateIncidentSeverity(
    input: { incidentId: string; severity: Severity; reason?: string | null },
    actor: Responder
  ): Promise<Incident> {
    const existing = this.incidents.get(input.incidentId);
    if (!existing) domainError("NOT_FOUND", `Incident "${input.incidentId}" not found.`);
    if (existing.status === "CLOSED") {
      domainError("INVALID_STATUS_TRANSITION", "Cannot change severity on a CLOSED incident.");
    }

    const now = this.nextTimestamp();
    const sla = computeSlaState(input.severity, existing.createdAt, now, existing.resolvedAt);
    const reasonText = input.reason?.trim() ? ` (${input.reason.trim()})` : "";

    const updated: Incident = {
      ...existing,
      severity: input.severity,
      updatedAt: now,
      slaTargetMinutes: sla.slaTargetMinutes,
      slaBreached: sla.slaBreached,
      timeline: [
        ...existing.timeline,
        {
          id: `evt-${existing.id}-${this.eventSeq}`,
          type: "SEVERITY_CHANGED",
          actorId: actor.id,
          actorName: actor.name,
          timestamp: now,
          message: `Changed severity from ${existing.severity} to ${input.severity}${reasonText}.`
        }
      ]
    };

    return this.persistAndSync(updated);
  }

  async assignIncidentCommander(
    incidentId: string,
    commanderId: string,
    actor: Responder
  ): Promise<Incident> {
    const existing = this.incidents.get(incidentId);
    if (!existing) domainError("NOT_FOUND", `Incident "${incidentId}" not found.`);
    const commander = this.getResponder(commanderId);
    const now = this.nextTimestamp();

    const updated: Incident = {
      ...existing,
      commanderId: commander.id,
      updatedAt: now,
      timeline: [
        ...existing.timeline,
        {
          id: `evt-${existing.id}-${this.eventSeq}`,
          type: "COMMANDER_ASSIGNED",
          actorId: actor.id,
          actorName: actor.name,
          timestamp: now,
          message: `Assigned ${commander.name} (${commander.role}) as incident commander.`
        }
      ]
    };

    return this.persistAndSync(updated);
  }

  async updateIncidentDetails(
    input: { incidentId: string; tags: readonly string[]; postmortemSummary?: string | null },
    actor: Responder
  ): Promise<Incident> {
    const existing = this.incidents.get(input.incidentId);
    if (!existing) domainError("NOT_FOUND", `Incident "${input.incidentId}" not found.`);
    const now = this.nextTimestamp();

    const cleanedTags = Array.from(
      new Set(input.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))
    );
    const nextPostmortem =
      input.postmortemSummary !== undefined
        ? input.postmortemSummary?.trim() || null
        : existing.postmortemSummary;

    const updated: Incident = {
      ...existing,
      tags: cleanedTags,
      postmortemSummary: nextPostmortem,
      updatedAt: now,
      timeline: [
        ...existing.timeline,
        {
          id: `evt-${existing.id}-${this.eventSeq}`,
          type: "DETAILS_UPDATED",
          actorId: actor.id,
          actorName: actor.name,
          timestamp: now,
          message: `Updated tags (${cleanedTags.join(", ") || "none"}) and incident details.`
        }
      ]
    };

    return this.persistAndSync(updated);
  }

  async linkRunbook(incidentId: string, runbookId: string, actor: Responder): Promise<Incident> {
    const existing = this.incidents.get(incidentId);
    if (!existing) domainError("NOT_FOUND", `Incident "${incidentId}" not found.`);
    const runbook = this.getRunbook(runbookId);
    if (existing.runbookIds.includes(runbook.id)) {
      return existing;
    }

    const now = this.nextTimestamp();
    const updated: Incident = {
      ...existing,
      runbookIds: [...existing.runbookIds, runbook.id],
      updatedAt: now,
      timeline: [
        ...existing.timeline,
        {
          id: `evt-${existing.id}-${this.eventSeq}`,
          type: "RUNBOOK_LINKED",
          actorId: actor.id,
          actorName: actor.name,
          timestamp: now,
          message: `Linked runbook ${runbook.id}: ${runbook.title}.`
        }
      ]
    };

    return this.persistAndSync(updated);
  }

  async addTimelineNote(incidentId: string, message: string, actor: Responder): Promise<Incident> {
    const existing = this.incidents.get(incidentId);
    if (!existing) domainError("NOT_FOUND", `Incident "${incidentId}" not found.`);
    const trimmed = message.trim();
    if (trimmed.length === 0) {
      domainError("VALIDATION_ERROR", "Timeline note cannot be empty.");
    }

    const now = this.nextTimestamp();
    const updated: Incident = {
      ...existing,
      updatedAt: now,
      timeline: [
        ...existing.timeline,
        {
          id: `evt-${existing.id}-${this.eventSeq}`,
          type: "NOTE",
          actorId: actor.id,
          actorName: actor.name,
          timestamp: now,
          message: trimmed
        }
      ]
    };

    return this.persistAndSync(updated);
  }
}
