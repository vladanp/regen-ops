import type {
  Incident,
  Responder,
  Runbook,
  RunbookSearchDocument,
  Service
} from "@regen-ops/contracts";

export type WorkbenchIncident = Incident & {
  readonly service: Service;
  readonly commander: Responder;
  readonly linkedRunbooks: readonly Runbook[];
};

export interface WorkbenchLoaderData {
  readonly incidentId: string;
  readonly incident: WorkbenchIncident | null;
  readonly responders: readonly Responder[];
  readonly recommendedRunbooks: readonly RunbookSearchDocument[];
  readonly catalogRunbookCount: number;
  readonly elapsedMinutes: number;
  readonly actor: Responder;
}

export type WorkbenchIntent =
  | "transition-status"
  | "escalate-severity"
  | "assign-commander"
  | "update-details"
  | "link-runbook"
  | "add-note";

export type WorkbenchActionData =
  | {
      readonly ok: true;
      readonly intent: WorkbenchIntent;
      readonly message: string;
    }
  | {
      readonly ok: false;
      readonly intent: string;
      readonly error: {
        readonly code: string;
        readonly message: string;
      };
    };
