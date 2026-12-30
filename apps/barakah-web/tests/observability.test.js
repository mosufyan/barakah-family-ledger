import { afterEach, describe, expect, it, vi } from "vitest";
import { wrapApi } from "../lib/apiRoute.js";
import { json } from "../lib/http.js";
import {
  getCounters,
  getRequestId,
  incCounter,
  logEvent,
  resetCounters,
  resolveRequestId,
  runWithObs,
  withRequestIdHeader,
} from "../lib/observability.js";

describe("observability", () => {
  afterEach(() => {
    resetCounters();
    vi.restoreAllMocks();
  });

  it("mints or propagates request ids", () => {
    const minted = resolveRequestId({ headers: { get: () => null } });
    expect(minted).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );

    const req = new Request("https://example.test/api/x", {
      headers: { "x-request-id": "req-test-123" },
    });
    expect(resolveRequestId(req)).toBe("req-test-123");
  });

  it("exposes request id inside runWithObs and stamps json()", async () => {
    await runWithObs({ requestId: "abc-123", path: "/api/t", method: "GET" }, async () => {
      expect(getRequestId()).toBe("abc-123");
      const res = json({ ok: true });
      expect(res.headers.get("x-request-id")).toBe("abc-123");
    });
  });

  it("wrapApi stamps X-Request-Id and increments http counter", async () => {
    const handler = wrapApi(async () => json({ ok: true }), { route: "/api/uptime" });
    const res = await handler(
      new Request("https://old-address.example.test/api/uptime", {
        headers: { "x-request-id": "wrap-1" },
      })
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("x-request-id")).toBe("wrap-1");
    expect(getCounters().http).toBe(1);
  });

  it("wrapApi catches throws as safe 500 with request id", async () => {
    const handler = wrapApi(async () => {
      throw new Error("boom secret stack");
    });
    const res = await handler(
      new Request("https://old-address.example.test/api/x", {
        headers: { "x-request-id": "err-1" },
      })
    );
    expect(res.status).toBe(500);
    expect(res.headers.get("x-request-id")).toBe("err-1");
    const body = await res.json();
    expect(body.error).not.toMatch(/boom|stack/i);
    expect(getCounters().http_5xx).toBe(1);
  });

  it("withRequestIdHeader does not overwrite existing", () => {
    const base = new Response("{}", {
      headers: { "content-type": "application/json", "x-request-id": "keep" },
    });
    const next = withRequestIdHeader(base, "other");
    expect(next.headers.get("x-request-id")).toBe("keep");
  });

  it("incCounter accumulates", () => {
    incCounter("auth_fail");
    incCounter("auth_fail", 2);
    expect(getCounters().auth_fail).toBe(3);
  });

  it("logEvent writes JSON lines", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    logEvent("info", "http", { status: 200 });
    expect(spy).toHaveBeenCalled();
    const payload = JSON.parse(spy.mock.calls[0][0]);
    expect(payload.msg).toBe("http");
    expect(payload.status).toBe(200);
  });
});
