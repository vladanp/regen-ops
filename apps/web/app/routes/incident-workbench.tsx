import { incidentWorkbenchGrain } from "@regen-ops/feature-incident-workbench";
import type { Route } from "./+types/incident-workbench";
import { boundaryContext } from "../context/boundary.server";

export function meta({ params }: Route.MetaArgs) {
  return [
    { title: `${params.incidentId ?? "Incident"} · Workbench · regen-ops` },
    { name: "description", content: "GraphQL-backed incident command workbench and runbook sync." }
  ];
}

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const { grainContext } = context.get(boundaryContext);
  return incidentWorkbenchGrain.load({ request, params, ctx: grainContext });
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const { grainContext } = context.get(boundaryContext);
  return incidentWorkbenchGrain.act!({ request, params, ctx: grainContext });
}

export default function IncidentWorkbenchRoute({ loaderData, actionData }: Route.ComponentProps) {
  const View = incidentWorkbenchGrain.View;
  return <View loaderData={loaderData} actionData={actionData} />;
}
