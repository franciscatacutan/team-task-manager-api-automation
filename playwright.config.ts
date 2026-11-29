import { defineConfig, devices } from "@playwright/test";
import { env } from "./src/config/env";

export default defineConfig({
  testDir: "./tests",
  outputDir: "./test-results",
  fullyParallel: false,
  forbidOnly: env.ci,
  retries: 0,
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: [
    ["./src/reporters/SecretRedactionReporter.ts"],
    [env.ci ? "github" : "list"],
    ["html", { open: "never", outputFolder: "playwright-report/latest" }],
  ],
  use: {
    actionTimeout: 10_000,
    navigationTimeout: 30_000,
    // Authentication traces can contain passwords, cookies, and access tokens.
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  projects: [
    { name: "api", testDir: "./tests/api", use: { baseURL: env.apiBaseUrl } },
    {
      name: "ui-chromium",
      testDir: "./tests/ui",
      use: { ...devices["Desktop Chrome"], baseURL: env.appBaseUrl },
    },
  ],
});
