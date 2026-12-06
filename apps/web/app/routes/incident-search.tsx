import { incidentSearchGrain } from "@regen-ops/feature-incident-search";
import type { Route } from "./+types/incident-search";
import { boundaryContext } from "../context/boundary.server";

export function meta() {
  return [
    { title: "Incident Directory · regen-ops" },
    { name: "description", content: "OpenSearch-powered incident directory and triage hub." }
  ];
}

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const { grainContext } = context.get(boundaryContext);
  return incidentSearchGrain.load({ request, params, ctx: grainContext });
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const { grainContext } = context.get(boundaryContext);
  return incidentSearchGrain.act!({ request, params, ctx: grainContext });
}

export default function IncidentSearchRoute({ loaderData, actionData }: Route.ComponentProps) {
  const View = incidentSearchGrain.View;
  return <View loaderData={loaderData} actionData={actionData} />;
}
