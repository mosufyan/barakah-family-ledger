import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests against the production build (`npm run build` first).
 * The server runs on an in-memory database with no secrets, and the browser
 * blocks every non-local request, so runs never touch the live household.
 */
const PORT = Number(process.env.E2E_PORT || 3019);
/** Stand-in for the speech service (see global-setup.js). */
export const FAKE_GROK_PORT = PORT + 100;
/** Stand-in for the browsers' push services. */
export const FAKE_PUSH_PORT = PORT + 101;
export const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  // E2E_PART splits a run in two (scripts/e2e-all.sh): the assistant's own tests ask more questions
  // than one person may in a day, so they get a server, and an allowance, to themselves.
  testMatch: process.env.E2E_PART === "assistant" ? "**/assistant-*.spec.js" : "**/*.spec.js",
  testIgnore: process.env.E2E_PART === "rest" ? "**/assistant-*.spec.js" : [],
  globalSetup: "./e2e/global-setup.js",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 4,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    contextOptions: { reducedMotion: "reduce" },
    serviceWorkers: "block",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
    {
      name: "tablet",
      use: { ...devices["Desktop Chrome"], viewport: { width: 820, height: 1180 }, hasTouch: true },
    },
  ],
  webServer: {
    command: `npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `${BASE_URL}/api/uptime`,
    // The database is in memory: always start clean.
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      // Empty values keep a developer's real secrets out of the test server.
      DATABASE_URL: "",
      // The server makes cards here, so their tests keep running. e2e/assistant-off.spec.js sees the page people get.
      ASSISTANT_CHANGES: "on",
      RESEND_API_KEY: "",
      GMAIL_USER: "",
      GMAIL_APP_PASSWORD: "",
      SMTP_HOST: "",
      GROK_API_KEY: "e2e-only-not-a-secret",
      GROK_API_BASE_URL: `http://127.0.0.1:${FAKE_GROK_PORT}`,
      GROK_API_BASE: `http://127.0.0.1:${FAKE_GROK_PORT}`,
      PUSH_TEST_GATEWAY: `http://127.0.0.1:${FAKE_PUSH_PORT}`,
      XAI_API_KEY: "",
      TURNSTILE_SITE_KEY: "",
      TURNSTILE_SECRET_KEY: "",
      SENTRY_DSN: "",
      SLACK_ALERT_WEBHOOK_URL: "",
      CURSOR_APP_ID: "",
      NODE_ENV: "development",
      APP_ORIGIN: BASE_URL,
      OWNER_NOTIFY_EMAIL: "owner@example.test",
    },
  },
});
