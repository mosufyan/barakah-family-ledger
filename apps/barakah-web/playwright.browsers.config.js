import { devices } from "@playwright/test";
import base from "./playwright.config.js";

/**
 * The specs that matter most, on Safari's engine (WebKit) and Firefox, at desktop and phone sizes. GitHub runs
 * them on every pull request, beside the whole suite on Chromium. By hand, install the browsers once, then:
 *   npx playwright install webkit firefox
 *   E2E_BROWSER=webkit npm run test:e2e:browsers -- --project=desktop
 * One size at a time: both on one server would share one test owner and count each other's passkeys.
 * The projects keep the names "desktop" and "phone", because some specs choose their data by them.
 *
 * Left to Chromium: export-contents makes a real PDF and push delivers a real alert, and Playwright can do
 * neither elsewhere. The assistant, guides and the rest only repeat what these specs already prove here.
 */
const firefox = process.env.E2E_BROWSER === "firefox";
// Firefox has no phone mode in Playwright: a phone-sized window with touch stands in.
const phone = firefox ? { ...devices["Desktop Firefox"], viewport: { width: 390, height: 844 }, hasTouch: true } : devices["iPhone 14"];
const SPECS = [
  "a11y", "layout", "focus", "features",
  "auth", "account-security", "security", "passkeys",
  "daily", "daily-forms", "daily-import", "daily-share", "sync",
  "family-faults", "settings", "households", "console", "share", "secureShare", "sharedFile",
];
// The iPhone app opens this page in Safari's own window, so Firefox never shows it.
if (!firefox) SPECS.push("passkey-app");

export default {
  ...base,
  testMatch: SPECS.map((name) => `**/${name}.spec.js`),
  testIgnore: [],
  // Firefox is slower to drive, and a console sign-in may wait half a minute for a code nobody has used.
  timeout: 120_000,
  projects: [
    { name: "desktop", use: { ...devices[firefox ? "Desktop Firefox" : "Desktop Safari"] } },
    { name: "phone", use: phone },
  ],
};
