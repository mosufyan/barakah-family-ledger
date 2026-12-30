import { describe, expect, it } from "vitest";
import {
  JSON_BODY_MAX_BYTES,
  error,
  json,
  readJson,
} from "../lib/http.js";

function makeRequest(body, headers = {}) {
  const payload = typeof body === "string" ? body : JSON.stringify(body);
  return new Request("https://example.test/api", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "content-length": String(Buffer.byteLength(payload)),
      ...headers,
    },
    body: payload,
  });
}

describe("json / error helpers", () => {
  it("returns JSON with no-store cache header", async () => {
    const res = json({ ok: true });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    await expect(res.json()).resolves.toEqual({ ok: true });
  });

  it("sanitizes 500 error messages", async () => {
    const res = error(500, "relation household_members does not exist");
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error).toBe("Something went wrong. Please try again.");
  });
});

describe("readJson", () => {
  it("parses valid JSON bodies", async () => {
    const req = makeRequest({ email: "a@b.com" });
    await expect(readJson(req)).resolves.toEqual({ email: "a@b.com" });
  });

  it("rejects oversize Content-Length", async () => {
    const req = makeRequest({ a: 1 }, { "content-length": String(JSON_BODY_MAX_BYTES + 1) });
    await expect(readJson(req)).resolves.toBeNull();
  });

  it("rejects bodies larger than maxBytes", async () => {
    const big = "x".repeat(2000);
    const req = makeRequest({ big });
    await expect(readJson(req, { maxBytes: 100 })).resolves.toBeNull();
  });

  it("returns null for invalid JSON", async () => {
    const req = makeRequest("{not-json");
    await expect(readJson(req)).resolves.toBeNull();
  });
});
