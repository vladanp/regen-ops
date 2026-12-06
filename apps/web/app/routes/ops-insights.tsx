import { opsInsightsGrain } from "@regen-ops/feature-ops-insights";
import type { Route } from "./+types/ops-insights";
import { boundaryContext } from "../context/boundary.server";

export function meta() {
  return [
    { title: "Operations Insights · regen-ops" },
    { name: "description", content: "OpenSearch incident aggregations and GraphQL service posture." }
  ];
}

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const { grainContext } = context.get(boundaryContext);
  return opsInsightsGrain.load({ request, params, ctx: grainContext });
}

export default function OpsInsightsRoute({ loaderData }: Route.ComponentProps) {
  const View = opsInsightsGrain.View;
  return <View loaderData={loaderData} actionData={undefined} />;
}
