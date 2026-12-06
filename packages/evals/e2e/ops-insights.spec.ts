import { expect, test } from "@playwright/test";
import {
  captureScreenshotIfRequested,
  captureTelemetryIfRequested,
  expectZeroCriticalA11yViolations,
  resetBackends
} from "./helpers.js";

test.describe("E2E Oracle: ops-insights & conserved routes", () => {
  test.beforeEach(async () => {
    await resetBackends();
  });

  test("renders /insights KPIs, tier filtering, and passes WCAG 2.1 AA", async ({ page }) => {
    const start = performance.now();
    const res = await page.goto("/insights");
    const loadMs = performance.now() - start;

    expect(res?.status()).toBe(200);
    expect(Number(res?.headers()["x-regen-backend-calls"] ?? "99")).toBeLessThanOrEqual(2);
    captureTelemetryIfRequested(res, loadMs);
    await captureScreenshotIfRequested(page);

    await expect(page.getByRole("heading", { level: 1, name: /operations insights/i })).toBeVisible();
    await expect(page.getByTestId("kpi-total-incidents")).toContainText("16");

    await expectZeroCriticalA11yViolations(page, "ops-insights");

    await page.getByLabel(/filter by tier/i).selectOption("TIER1");
    await expect(page).toHaveURL(/tier=TIER1/);
    await expect(page.getByRole("link", { name: "Checkout API" })).toBeVisible();
  });

  test("renders /design-system and /provenance cleanly with zero WCAG violations", async ({
    page
  }) => {
    await page.goto("/design-system");
    await expect(page.getByRole("heading", { level: 1, name: /ui conservation layer/i })).toBeVisible();
    await expectZeroCriticalA11yViolations(page, "design-system");

    await page.goto("/provenance");
    await expect(
      page.getByRole("heading", { level: 1, name: /boundaries & regeneration provenance/i })
    ).toBeVisible();
    await expectZeroCriticalA11yViolations(page, "provenance");
  });
});
