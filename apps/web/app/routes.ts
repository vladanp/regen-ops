import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/incident-search.tsx"),
  route("incidents/:incidentId", "routes/incident-workbench.tsx"),
  route("insights", "routes/ops-insights.tsx"),
  route("design-system", "routes/design-system.tsx"),
  route("provenance", "routes/provenance.tsx"),
  route("provenance/artifact/*", "routes/provenance-artifact.tsx"),
  route("set-actor", "routes/set-actor.tsx")
] satisfies RouteConfig;
