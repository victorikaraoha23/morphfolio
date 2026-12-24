import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://localhost:3100";

export default defineConfig({
  testDir: "./tests/e2e",
  testIgnore: ["**/oauth/**"],
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? "github" : "list",
  timeout: 30_000,
  expect: { timeout: 7_500 },
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure"
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] }
    }
  ],
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      ...process.env,
      NODE_ENV: "development",
      DATABASE_URL: process.env.DATABASE_URL ?? "postgres://postgres@127.0.0.1:5432/morphfolio_test",
      MORPHFOLIO_E2E_DATABASE_DRIVER: "pg",
      MORPHFOLIO_DATABASE_SESSIONS_ENABLED: "true",
      MORPHFOLIO_OWNER_EMAIL: "e2e-owner@example.test",
      MORPHFOLIO_OWNER_GITHUB_ID: "900000001",
      MORPHFOLIO_OWNER_GITHUB_LOGIN: "e2e-owner",
      GITHUB_APP_CLIENT_ID: ""
    }
  }
});
