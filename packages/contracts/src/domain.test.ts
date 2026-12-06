import { describe, expect, it } from "vitest";
import {
  ALLOWED_STATUS_TRANSITIONS,
  computeSlaState,
  validateStatusTransition
} from "./domain.js";

describe("domain invariants", () => {
  it("enforces SEV1 postmortem and commander/LEAD authorization on RESOLVED", () => {
    const incident = {
      status: "INVESTIGATING" as const,
      severity: "SEV1" as const,
      commanderId: "oncall-alice",
      postmortemSummary: null
    };

    const unauthorized = validateStatusTransition({
      incident,
      targetStatus: "RESOLVED",
      actor: { id: "sre-bob", role: "SRE" },
      postmortemSummary: "Root cause identified and fully mitigated across all regions."
    });
    expect(unauthorized.valid).toBe(false);
    if (!unauthorized.valid) {
      expect(unauthorized.code).toBe("UNAUTHORIZED_SEV1_TRANSITION");
    }

    const missingPostmortem = validateStatusTransition({
      incident,
      targetStatus: "RESOLVED",
      actor: { id: "oncall-alice", role: "RESPONDER" },
      postmortemSummary: "too short"
    });
    expect(missingPostmortem.valid).toBe(false);
    if (!missingPostmortem.valid) {
      expect(missingPostmortem.code).toBe("POSTMORTEM_REQUIRED");
    }

    const allowedLead = validateStatusTransition({
      incident,
      targetStatus: "RESOLVED",
      actor: { id: "lead-carol", role: "LEAD" },
      postmortemSummary: "Mitigated PgBouncer exhaustion and capped worker concurrency."
    });
    expect(allowedLead.valid).toBe(true);
  });

  it("enforces reopen reason length for RESOLVED -> INVESTIGATING", () => {
    const res = validateStatusTransition({
      incident: {
        status: "RESOLVED",
        severity: "SEV2",
        commanderId: "sre-bob",
        postmortemSummary: "Fixed rollover schedule"
      },
      targetStatus: "INVESTIGATING",
      actor: { id: "sre-bob", role: "SRE" },
      reason: "short"
    });
    expect(res.valid).toBe(false);
    if (!res.valid) {
      expect(res.code).toBe("REOPEN_REASON_REQUIRED");
    }
  });

  it("treats CLOSED as terminal", () => {
    expect(ALLOWED_STATUS_TRANSITIONS.CLOSED).toEqual([]);
  });

  it("computes SLA breach deterministically", () => {
    const breached = computeSlaState("SEV1", "2026-12-06T04:00:00.000Z", "2026-12-06T07:00:00.000Z");
    expect(breached.slaTargetMinutes).toBe(120);
    expect(breached.slaBreached).toBe(true);

    const healthy = computeSlaState("SEV2", "2026-12-06T04:00:00.000Z", "2026-12-06T07:00:00.000Z");
    expect(healthy.slaTargetMinutes).toBe(360);
    expect(healthy.slaBreached).toBe(false);
  });
});
