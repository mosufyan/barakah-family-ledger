import { afterEach, describe, expect, it } from "vitest";
import { json, securityHeaders } from "../lib/http.js";
import { rejectCrossOrigin } from "../lib/csrf.js";

describe("securityHeaders", () => {
  const prevApp = process.env.CURSOR_APP_ID;
  const prevNode = process.env.NODE_ENV;

  afterEach(() => {
    if (prevApp == null) delete process.env.CURSOR_APP_ID;
    else process.env.CURSOR_APP_ID = prevApp;
    if (prevNode == null) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNode;
  });

  it("sets baseline API hardening headers", () => {
    delete process.env.CURSOR_APP_ID;
    delete process.env.NODE_ENV;
    const h = securityHeaders();
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["cache-control"]).toContain("no-store");
    expect(h["permissions-policy"]).toContain("microphone=()");
    expect(h["strict-transport-security"]).toBeUndefined();
  });

  it("adds HSTS when hosted", () => {
    process.env.CURSOR_APP_ID = "app_live";
    expect(securityHeaders()["strict-transport-security"]).toMatch(/max-age/);
  });

  it("json() includes security headers", async () => {
    const res = json({ ok: true });
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });
});

describe("rejectCrossOrigin", () => {
  it("rejects missing origin on mutating requests", () => {
    const req = new Request("https://old-address.example.test/api/auth/login", {
      method: "POST",
    });
    const res = rejectCrossOrigin(req);
    expect(res).toBeTruthy();
    expect(res.status).toBe(403);
  });

  it("accepts known live-app origin", () => {
    const req = new Request("https://old-address.example.test/api/auth/login", {
      method: "POST",
      headers: { origin: "https://old-address.example.test" },
    });
    expect(rejectCrossOrigin(req)).toBeNull();
  });
});
