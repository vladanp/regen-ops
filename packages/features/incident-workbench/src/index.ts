import type {
  Incident,
  IncidentWorkbenchGrain,
  Responder,
  Runbook,
  RunbookSearchDocument,
  Service
} from "@regen-ops/contracts";
import { actWorkbench } from "./actions.js";
import { WorkbenchView } from "./components/WorkbenchView.js";
import { loadWorkbench } from "./loader.js";

export const incidentWorkbenchGrain: IncidentWorkbenchGrain<
  {
    readonly incidentId: string;
    readonly incident:
      | (Incident & {
          readonly service: Service;
          readonly commander: Responder;
          readonly linkedRunbooks: readonly Runbook[];
        })
      | null;
    readonly responders: readonly Responder[];
    readonly recommendedRunbooks: readonly RunbookSearchDocument[];
    readonly catalogRunbookCount: number;
    readonly elapsedMinutes: number;
    readonly actor: Responder;
  },
  | {
      readonly ok: true;
      readonly intent:
        | "transition-status"
        | "escalate-severity"
        | "assign-commander"
        | "update-details"
        | "link-runbook"
        | "add-note";
      readonly message: string;
    }
  | {
      readonly ok: false;
      readonly intent: string;
      readonly error: {
        readonly code: string;
        readonly message: string;
      };
    }
> = {
  id: "incident-workbench",
  title: "Incident Workbench",
  load: loadWorkbench,
  act: actWorkbench,
  View: WorkbenchView
};
