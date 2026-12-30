import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const main = readFileSync(join(root, "src/main.js"), "utf8");
const browserSentry = readFileSync(join(root, "src/sentry.js"), "utf8");
const serverSentry = readFileSync(join(root, "lib/sentry.js"), "utf8");
const apiRoute = readFileSync(join(root, "lib/apiRoute.js"), "utf8");

describe("Sentry setup", () => {
  it("depends on official Node and Browser SDKs", () => {
    expect(pkg.dependencies["@sentry/node"]).toBeTruthy();
    expect(pkg.dependencies["@sentry/browser"]).toBeTruthy();
  });

  it("initializes server Sentry from SENTRY_DSN", () => {
    expect(serverSentry).toMatch(/process\.env\.SENTRY_DSN/);
    expect(serverSentry).toMatch(/Sentry\.init/);
    expect(serverSentry).toMatch(/enableLogs:\s*true/);
    expect(apiRoute).toMatch(/initSentryServer/);
  });

  it("initializes browser Sentry before the app shell", () => {
    expect(main.indexOf('from "./sentry.js"')).toBeLessThan(main.indexOf('import "./style.css"'));
    expect(main).toMatch(/maybeTriggerSentryTest/);
    expect(browserSentry).toMatch(/@sentry\/browser/);
    expect(browserSentry).toMatch(/browserTracingIntegration/);
    // Session replay is off: it could record money on screen.
    expect(browserSentry).not.toMatch(/replayIntegration/);
    expect(browserSentry).toMatch(/enableLogs:\s*true/);
  });
});
