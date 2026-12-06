import type { IncidentWorkbenchGrain } from "@regen-ops/contracts";
import { actWorkbench, type WorkbenchActionData } from "./actions.js";
import { loadWorkbench, type WorkbenchLoaderData } from "./loader.js";
import { WorkbenchView } from "./WorkbenchView.js";

export const incidentWorkbenchGrain: IncidentWorkbenchGrain<
  WorkbenchLoaderData,
  WorkbenchActionData
> = {
  id: "incident-workbench",
  title: "Incident Workbench",
  load: loadWorkbench,
  act: actWorkbench,
  View: WorkbenchView
};

export type { WorkbenchLoaderData, WorkbenchActionData };
