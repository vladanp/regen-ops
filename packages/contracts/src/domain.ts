import { z } from "zod";

export const SEVERITIES = ["SEV1", "SEV2", "SEV3", "SEV4"] as const;
export type Severity = (typeof SEVERITIES)[number];

export const INCIDENT_STATUSES = [
  "OPEN",
  "INVESTIGATING",
  "MITIGATED",
  "RESOLVED",
  "CLOSED"
] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export const SERVICE_TIERS = ["TIER1", "TIER2", "TIER3"] as const;
export type ServiceTier = (typeof SERVICE_TIERS)[number];

export const RESPONDER_ROLES = ["RESPONDER", "SRE", "LEAD"] as const;
export type ResponderRole = (typeof RESPONDER_ROLES)[number];

export const TIMELINE_EVENT_TYPES = [
  "CREATED",
  "STATUS_CHANGED",
  "SEVERITY_CHANGED",
  "COMMANDER_ASSIGNED",
  "RUNBOOK_LINKED",
  "DETAILS_UPDATED",
  "NOTE"
] as const;
export type TimelineEventType = (typeof TIMELINE_EVENT_TYPES)[number];

export const DOMAIN_ERROR_CODES = [
  "NOT_FOUND",
  "VALIDATION_ERROR",
  "INVALID_STATUS_TRANSITION",
  "REOPEN_REASON_REQUIRED",
  "POSTMORTEM_REQUIRED",
  "UNAUTHORIZED_SEV1_TRANSITION",
  "OPENSEARCH_SYNC_FAILED"
] as const;
export type DomainErrorCode = (typeof DOMAIN_ERROR_CODES)[number];

export const SeveritySchema = z.enum(SEVERITIES);
export const IncidentStatusSchema = z.enum(INCIDENT_STATUSES);
export const ServiceTierSchema = z.enum(SERVICE_TIERS);
export const ResponderRoleSchema = z.enum(RESPONDER_ROLES);

export interface Responder {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: ResponderRole;
  readonly team: string;
}

export interface Service {
  readonly id: string;
  readonly name: string;
  readonly tier: ServiceTier;
  readonly ownerTeam: string;
  readonly oncallResponderId: string;
  readonly description: string;
}

export interface Runbook {
  readonly id: string;
  readonly title: string;
  readonly serviceId: string;
  readonly summary: string;
  readonly steps: readonly string[];
  readonly tags: readonly string[];
  readonly updatedAt: string;
}

export interface TimelineEvent {
  readonly id: string;
  readonly type: TimelineEventType;
  readonly actorId: string;
  readonly actorName: string;
  readonly timestamp: string;
  readonly message: string;
}

export interface Incident {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly severity: Severity;
  readonly status: IncidentStatus;
  readonly serviceId: string;
  readonly commanderId: string;
  readonly tags: readonly string[];
  readonly runbookIds: readonly string[];
  readonly postmortemSummary: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly resolvedAt: string | null;
  readonly slaTargetMinutes: number;
  readonly slaBreached: boolean;
  readonly timeline: readonly TimelineEvent[];
}

export const ALLOWED_STATUS_TRANSITIONS: Record<IncidentStatus, readonly IncidentStatus[]> = {
  OPEN: ["INVESTIGATING"],
  INVESTIGATING: ["MITIGATED", "RESOLVED"],
  MITIGATED: ["INVESTIGATING", "RESOLVED"],
  RESOLVED: ["CLOSED", "INVESTIGATING"],
  CLOSED: []
};

export const SLA_TARGET_MINUTES: Record<Severity, number> = {
  SEV1: 120,
  SEV2: 360,
  SEV3: 1440,
  SEV4: 4320
};

export const SEVERITY_RANK: Record<Severity, number> = {
  SEV1: 1,
  SEV2: 2,
  SEV3: 3,
  SEV4: 4
};

export const REOPEN_REASON_MIN_LENGTH = 10;
export const POSTMORTEM_MIN_LENGTH = 20;

export function computeSlaState(
  severity: Severity,
  createdAtIso: string,
  referenceIso: string,
  resolvedAtIso: string | null = null
): { slaTargetMinutes: number; slaBreached: boolean; elapsedMinutes: number } {
  const slaTargetMinutes = SLA_TARGET_MINUTES[severity];
  const createdMs = Date.parse(createdAtIso);
  const endMs = resolvedAtIso ? Date.parse(resolvedAtIso) : Date.parse(referenceIso);
  const elapsedMinutes = Math.max(0, Math.round((endMs - createdMs) / 60_000));
  return {
    slaTargetMinutes,
    slaBreached: elapsedMinutes > slaTargetMinutes,
    elapsedMinutes
  };
}

export interface TransitionValidationInput {
  readonly incident: Pick<Incident, "status" | "severity" | "commanderId" | "postmortemSummary">;
  readonly targetStatus: IncidentStatus;
  readonly actor: Pick<Responder, "id" | "role">;
  readonly reason?: string | null;
  readonly postmortemSummary?: string | null;
}

export type TransitionValidationResult =
  | { readonly valid: true }
  | { readonly valid: false; readonly code: DomainErrorCode; readonly message: string };

export function validateStatusTransition(input: TransitionValidationInput): TransitionValidationResult {
  const { incident, targetStatus, actor, reason, postmortemSummary } = input;
  const allowed = ALLOWED_STATUS_TRANSITIONS[incident.status];

  if (!allowed.includes(targetStatus)) {
    return {
      valid: false,
      code: "INVALID_STATUS_TRANSITION",
      message: `Cannot transition incident from ${incident.status} to ${targetStatus}. Allowed next states: ${
        allowed.length > 0 ? allowed.join(", ") : "none (CLOSED is terminal)"
      }.`
    };
  }

  if (incident.status === "RESOLVED" && targetStatus === "INVESTIGATING") {
    const trimmedReason = (reason ?? "").trim();
    if (trimmedReason.length < REOPEN_REASON_MIN_LENGTH) {
      return {
        valid: false,
        code: "REOPEN_REASON_REQUIRED",
        message: `Reopening a RESOLVED incident requires a reason of at least ${REOPEN_REASON_MIN_LENGTH} characters.`
      };
    }
  }

  if (incident.severity === "SEV1" && (targetStatus === "RESOLVED" || targetStatus === "CLOSED")) {
    const isAuthorized = actor.id === incident.commanderId || actor.role === "LEAD";
    if (!isAuthorized) {
      return {
        valid: false,
        code: "UNAUTHORIZED_SEV1_TRANSITION",
        message: `Only the assigned incident commander (${incident.commanderId}) or a LEAD responder can mark a SEV1 incident as ${targetStatus}.`
      };
    }

    const effectivePostmortem = (postmortemSummary ?? incident.postmortemSummary ?? "").trim();
    if (effectivePostmortem.length < POSTMORTEM_MIN_LENGTH) {
      return {
        valid: false,
        code: "POSTMORTEM_REQUIRED",
        message: `Resolving or closing a SEV1 incident requires a postmortem summary of at least ${POSTMORTEM_MIN_LENGTH} characters.`
      };
    }
  }

  return { valid: true };
}

export function formatDurationMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hours}h` : `${hours}h ${rem}m`;
}
