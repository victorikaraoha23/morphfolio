import { resolve } from "node:path";
import { defineConfig } from "@playwright/test";

const baseURL = "http://localhost:3101";
const oauthMock = resolve(process.cwd(), "tests/e2e/mock-github-oauth.mjs");
const existingNodeOptions = process.env.NODE_OPTIONS?.trim();

export default defineConfig({
  testDir: "./tests/e2e/oauth",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? "github" : "list",
  timeout: 30_000,
  expect: { timeout: 7_500 },
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure"
  },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3101",
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ...process.env,
      NODE_ENV: "development",
      DATABASE_URL: process.env.DATABASE_URL ?? "postgres://postgres@127.0.0.1:5432/morphfolio_test",
      MORPHFOLIO_E2E_DATABASE_DRIVER: "pg",
      MORPHFOLIO_DATABASE_SESSIONS_ENABLED: "true",
      MORPHFOLIO_OWNER_EMAIL: "e2e-oauth-owner@example.test",
      MORPHFOLIO_OWNER_GITHUB_ID: "900000002",
      MORPHFOLIO_OWNER_GITHUB_LOGIN: "e2e-first-login",
      GITHUB_APP_CLIENT_ID: "morphfolio-e2e-client",
      GITHUB_APP_CLIENT_SECRET: "morphfolio-e2e-secret",
      MORPHFOLIO_E2E_OAUTH_MOCK: "true",
      NODE_OPTIONS: [existingNodeOptions, `--import=${oauthMock}`].filter(Boolean).join(" ")
    }
  }
});