import { tmpdir } from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright for the E2E suite (M4-01, DECISIONS §2.22 decision 13). Chromium
 * only; run it through `bun run test:e2e` (scripts/test-e2e.ts), which builds,
 * starts `next start` on port 3200, creates the `fixture-test-e2e-` data and
 * passes the facts and the two fixture passwords through the environment.
 * Not in CI. Output (traces, screenshots) goes to the OS temp folder, never
 * into the repository; `trace` is kept only for failures, and a trace can
 * hold session cookies, so it is never committed or shared.
 *
 * Two projects: `desktop` (1280×800) and `mobile` (Pixel 7). Flows that do
 * not depend on the viewport run on `desktop` only.
 */
export const DEFAULT_BASE_URL = "http://localhost:3200";

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  outputDir: path.join(tmpdir(), "mahira-e2e-results"),
  use: {
    baseURL: (process.env.E2E_BASE_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, ""),
    trace: "retain-on-failure",
    screenshot: "off",
    video: "off",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
});
