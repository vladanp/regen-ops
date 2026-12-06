import { render, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { opsInsightsGrain } from "@regen-ops/feature-ops-insights";
import { startLiveEvalEnvironment, type LiveEvalEnvironment } from "../test-harness.js";

describe("Oracle: ops-insights (black-box aggregation & service ownership invariants)", () => {
  let env: LiveEvalEnvironment;

  beforeAll(async () => {
    env = await startLiveEvalEnvironment();
  });

  beforeEach(async () => {
    await env.reset();
  });

  afterAll(async () => {
    await env.close();
  });

  it("loads OpenSearch aggregations and GraphQL services in <= 2 backend calls and honors tier filter", async () => {
    const { ctx, telemetry } = env.createContext();
    const data = await opsInsightsGrain.load({
      request: new Request("http://localhost/insights?tier=TIER1"),
      params: {},
      ctx
    });

    expect(telemetry.length).toBeLessThanOrEqual(2);
    expect(telemetry.filter((t) => t.backend === "opensearch")).toHaveLength(1);
    expect(telemetry.filter((t) => t.backend === "graphql")).toHaveLength(1);

    const View = opsInsightsGrain.View;
    const Stub = createRoutesStub([
      {
        path: "/insights",
        Component: () => <View loaderData={data} actionData={undefined} />
      }
    ]);
    render(<Stub initialEntries={["/insights?tier=TIER1"]} />);

    expect(screen.getByRole("heading", { level: 1, name: /operations insights/i })).toBeInTheDocument();
    expect(screen.getByTestId("kpi-total-incidents")).toHaveTextContent("16");
    expect(screen.getByText("Checkout API")).toBeInTheDocument();
    expect(screen.queryByText("Telemetry Ingest")).not.toBeInTheDocument();
  });
});
