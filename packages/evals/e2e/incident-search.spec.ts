import { expect, test } from "@playwright/test";
import {
  captureScreenshotIfRequested,
  captureTelemetryIfRequested,
  expectZeroCriticalA11yViolations,
  resetBackends
} from "./helpers.js";

test.describe("E2E Oracle: incident-search", () => {
  test.beforeEach(async () => {
    await resetBackends();
  });

  test("renders directory, supports BM25 full-text search with highlights, facets, and zero WCAG violations", async ({
    page
  }) => {
    const start = performance.now();
    const res = await page.goto("/");
    const loadMs = performance.now() - start;

    expect(res?.status()).toBe(200);
    expect(Number(res?.headers()["x-regen-backend-calls"] ?? "99")).toBeLessThanOrEqual(2);
    captureTelemetryIfRequested(res, loadMs);
    await captureScreenshotIfRequested(page);

    await expect(page.getByRole("heading", { level: 1, name: /incident directory/i })).toBeVisible();
    await expect(page.getByTestId("incident-row-INC-1001")).toBeVisible();

    await expectZeroCriticalA11yViolations(page, "incident-search (default)");

    // Full-text search with highlights
    await page.getByLabel("Search incidents").fill("checkout timeout");
    await page.getByRole("button", { name: /^search$/i }).click();
    await expect(page).toHaveURL(/q=checkout(\+|%20)timeout/);
    await expect(page.getByTestId("incident-row-INC-1001")).toBeVisible();
    await expect(page.locator("mark").first()).toBeVisible();

    // Clear and toggle SEV1 facet, verify URL persistence across SSR reload
    await page.getByRole("button", { name: /clear filters/i }).click();
    await page.getByTestId("facet-severity").getByRole("button", { name: /SEV1/i }).click();
    await expect(page).toHaveURL(/severity=SEV1/);
    await page.reload();
    await expect(page.getByTestId("incident-row-INC-1001")).toBeVisible();
    await expect(page.getByTestId("incident-row-INC-1006")).toBeVisible();
    await expect(page.getByTestId("incident-row-INC-1003")).toHaveCount(0);
  });

  test("declares a new incident via GraphQL modal and redirects to its workbench", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("declare-incident-trigger").click();
    await page.getByLabel("Incident Title").fill("Payment ledger retry queue stall");
    await page
      .getByLabel("Operational Summary")
      .fill("Ledger settlement worker failed to acknowledge retries for 15 minutes.");
    await page.getByLabel("Severity").selectOption("SEV2");
    await page.getByLabel("Affected Service").selectOption("billing-ledger");
    await page.getByRole("button", { name: /create incident/i }).click();

    await expect(page).toHaveURL(/\/incidents\/INC-\d+$/);
    await expect(
      page.getByRole("heading", { level: 1, name: /payment ledger retry queue stall/i })
    ).toBeVisible();
  });
});
