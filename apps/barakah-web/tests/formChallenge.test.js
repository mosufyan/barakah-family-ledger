import { afterEach, describe, expect, it } from "vitest";
import { assertSameOrigin } from "../lib/formChallenge.js";

describe("assertSameOrigin", () => {
  const prevOrigin = process.env.APP_ORIGIN;

  afterEach(() => {
    if (prevOrigin == null) delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN = prevOrigin;
  });

  it("accepts known live-app origins", () => {
    const req = new Request("https://old-address.example.test/api", {
      headers: { origin: "https://old-address.example.test" },
    });
    expect(assertSameOrigin(req).ok).toBe(true);
  });

  it("rejects sibling Live App hosts that are not this deployment", () => {
    const req = new Request("https://old-address.example.test/api", {
      headers: { origin: "https://family-ledger.apps.grok.bot" },
    });
    expect(assertSameOrigin(req).ok).toBe(false);
  });

  it("rejects foreign origins", () => {
    const req = new Request("https://old-address.example.test/api", {
      headers: { origin: "https://evil.example" },
    });
    expect(assertSameOrigin(req).ok).toBe(false);
  });

  it("rejects missing origin/referer", () => {
    const req = new Request("https://old-address.example.test/api");
    expect(assertSameOrigin(req).ok).toBe(false);
  });

  it("accepts APP_ORIGIN when configured", () => {
    process.env.APP_ORIGIN = "https://custom.example";
    const req = new Request("https://other.internal/api", {
      headers: { origin: "https://custom.example" },
    });
    expect(assertSameOrigin(req).ok).toBe(true);
  });

  it("does not trust X-Forwarded-Host on hosted", () => {
    const prevApp = process.env.CURSOR_APP_ID;
    process.env.CURSOR_APP_ID = "app_live";
    delete process.env.APP_ORIGIN;
    const req = new Request("https://old-address.example.test/api", {
      headers: {
        origin: "https://evil.example",
        "x-forwarded-host": "evil.example",
        "x-forwarded-proto": "https",
      },
    });
    expect(assertSameOrigin(req).ok).toBe(false);
    if (prevApp == null) delete process.env.CURSOR_APP_ID;
    else process.env.CURSOR_APP_ID = prevApp;
  });
});
