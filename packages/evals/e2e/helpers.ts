import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, type Response } from "@playwright/test";

export const GRAPHQL_BASE_URL =
  process.env.GRAPHQL_BASE_URL ?? `http://127.0.0.1:${process.env.GRAPHQL_PORT ?? "4001"}`;

export async function resetBackends(): Promise<void> {
  const res = await fetch(`${GRAPHQL_BASE_URL}/__test/reset`, { method: "POST" });
  if (!res.ok) {
    throw new Error(`Backend reset failed (${res.status}) at ${GRAPHQL_BASE_URL}/__test/reset`);
  }
}

export async function expectZeroCriticalA11yViolations(page: Page, contextName: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  const serious = results.violations.filter(
    (v) => v.impact === "critical" || v.impact === "serious"
  );
  expect(
    serious,
    `axe-core WCAG violations on ${contextName}: ${JSON.stringify(
      serious.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length })),
      null,
      2
    )}`
  ).toEqual([]);
}

export function captureTelemetryIfRequested(response: Response | null, loadDurationMs: number): void {
  const outPath = process.env.REGEN_TELEMETRY_OUT;
  if (!outPath || !response) return;

  const rawHeader = response.headers()["x-regen-telemetry"];
  if (!rawHeader) return;

  const parsed = JSON.parse(rawHeader) as {
    totalBackendCalls: number;
    graphqlCalls: number;
    opensearchCalls: number;
    operations: string[];
    totalDurationMs: number;
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(
    outPath,
    `${JSON.stringify(
      {
        totalBackendCalls: parsed.totalBackendCalls,
        graphqlCalls: parsed.graphqlCalls,
        opensearchCalls: parsed.opensearchCalls,
        loadDurationMs: Math.round(loadDurationMs * 100) / 100,
        operations: parsed.operations
      },
      null,
      2
    )}\n`,
    "utf8"
  );
}

export async function captureScreenshotIfRequested(page: Page): Promise<void> {
  const outPath = process.env.REGEN_SCREENSHOT_OUT;
  if (!outPath) return;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await page.screenshot({ path: outPath, fullPage: true });
}
