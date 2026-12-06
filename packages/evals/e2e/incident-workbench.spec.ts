import { expect, test } from "@playwright/test";
import {
  captureScreenshotIfRequested,
  captureTelemetryIfRequested,
  expectZeroCriticalA11yViolations,
  resetBackends
} from "./helpers.js";

test.describe("E2E Oracle: incident-workbench", () => {
  test.beforeEach(async () => {
    await resetBackends();
  });

  test("renders INC-1001 within backend budget, passes WCAG 2.1 AA, enforces SEV1 governance, and syncs resolution to OpenSearch", async ({
    page
  }) => {
    const start = performance.now();
    const res = await page.goto("/incidents/INC-1001");
    const loadMs = performance.now() - start;

    expect(res?.status()).toBe(200);
    expect(Number(res?.headers()["x-regen-graphql-calls"] ?? "99")).toBe(1);
    expect(Number(res?.headers()["x-regen-opensearch-calls"] ?? "99")).toBe(1);
    captureTelemetryIfRequested(res, loadMs);
    await captureScreenshotIfRequested(page);

    await expect(page.getByRole("heading", { level: 1 })).toContainText(/checkout payment gateway/i);
    await expect(page.getByTestId("workbench-severity-badge")).toHaveText("SEV1");
    await expect(page.getByTestId("workbench-status-badge")).toHaveText("INVESTIGATING");
    await expect(page.getByTestId("workbench-sla-status")).toContainText(/SLA Breached/i);

    await expectZeroCriticalA11yViolations(page, "incident-workbench (INC-1001)");

    // 1. Switch to Bob (SRE, not commander, not LEAD) and verify SEV1 resolution is rejected
    await page.getByTestId("actor-switcher").selectOption("sre-bob");
    await page.waitForLoadState("networkidle");

    await page.getByTestId("lifecycle-panel").getByLabel(/next status/i).selectOption("RESOLVED");
    await page
      .getByTestId("lifecycle-panel")
      .getByLabel(/postmortem summary/i)
      .fill("Drained saturated PgBouncer pools and capped checkout worker concurrency.");
    await page.getByTestId("lifecycle-panel").getByRole("button", { name: /transition|apply|resolve/i }).click();
    await expect(page.getByTestId("workbench-error-alert")).toContainText(
      /UNAUTHORIZED_SEV1_TRANSITION|assigned incident commander/i
    );

    // 2. Switch to Carol (LEAD), submit too-short postmortem -> expect POSTMORTEM_REQUIRED
    await page.getByTestId("actor-switcher").selectOption("lead-carol");
    await page.waitForLoadState("networkidle");

    await page.getByTestId("lifecycle-panel").getByLabel(/next status/i).selectOption("RESOLVED");
    await page.getByTestId("lifecycle-panel").getByLabel(/postmortem summary/i).fill("short");
    await page.getByTestId("lifecycle-panel").getByRole("button", { name: /transition|apply|resolve/i }).click();
    await expect(page.getByTestId("workbench-error-alert")).toContainText(
      /POSTMORTEM_REQUIRED|at least 20/i
    );

    // 3. Submit valid postmortem as LEAD -> succeeds & syncs immediately to OpenSearch!
    await page
      .getByTestId("lifecycle-panel")
      .getByLabel(/postmortem summary/i)
      .fill("Drained saturated PgBouncer pools and lowered checkout-api concurrency from 64 to 32.");
    await page.getByTestId("lifecycle-panel").getByRole("button", { name: /transition|apply|resolve/i }).click();

    await expect(page.getByTestId("workbench-status-badge")).toHaveText("RESOLVED");

    // Navigate back to OpenSearch directory and confirm INC-1001 is immediately RESOLVED there too
    await page.getByRole("link", { name: /back to directory/i }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId("incident-row-INC-1001")).toContainText("RESOLVED");
  });

  test("links an OpenSearch-recommended runbook, posts a timeline note, updates tags, and enforces terminal CLOSED state", async ({
    page
  }) => {
    await page.goto("/incidents/INC-1001");

    // Link RB-102 from OpenSearch recommendations
    const runbooks = page.getByTestId("runbooks-section");
    await expect(runbooks).toContainText("RB-102");
    await runbooks.getByRole("button", { name: /link runbook/i }).first().click();
    await expect(page.getByTestId("workbench-success-alert")).toBeVisible();

    // Post timeline note
    const timeline = page.getByTestId("timeline-section");
    await timeline.getByLabel(/timeline note/i).fill("Verified PgBouncer pool saturation cleared.");
    await timeline.getByRole("button", { name: /post note/i }).click();
    await expect(timeline).toContainText("Verified PgBouncer pool saturation cleared.");

    // Update tags and verify OpenSearch sync
    await page.getByLabel(/^tags$/i).fill("checkout, payments, regen-workbench-proof");
    await page.getByRole("button", { name: /save details/i }).click();
    await expect(page.getByTestId("workbench-success-alert")).toBeVisible();

    await page.goto("/?q=regen-workbench-proof");
    await expect(page.getByTestId("incident-row-INC-1001")).toBeVisible();

    // Terminal CLOSED incident
    await page.goto("/incidents/INC-1003");
    await expect(page.getByTestId("workbench-status-badge")).toHaveText("CLOSED");
    await expect(page.getByTestId("lifecycle-panel")).toContainText(/terminal|closed/i);
  });
});
