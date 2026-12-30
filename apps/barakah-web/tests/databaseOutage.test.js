/** With the database gone, the outage itself must still be answered for and alerted. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../lib/db.js", async (original) => ({
  ...(await original()),
  sql: vi.fn(async () => {
    throw new Error("connect ECONNREFUSED");
  }),
}));
const observability = await import("../lib/observability.js");
const { GET: health } = await import("../api/health.js");
const { noteHttpFailure, resetOpsStatusTimers } = await import("../lib/opsStatus.js");

let alert;
beforeEach(() => {
  vi.stubEnv("K_SERVICE", "barakah");
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("APP_ORIGIN", "https://barakah.example");
  resetOpsStatusTimers();
  alert = vi.spyOn(observability, "alertFailure").mockResolvedValue(undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
const ask = () => health(new Request("https://barakah.example/api/health", { headers: { "x-forwarded-for": "203.0.113.5" } }));

it("the health check says 503, not 'too many tries', and alerts once for one outage", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const first = await ask();
  expect(first.status).toBe(503);
  expect(await first.json()).toMatchObject({ db: "down" });
  expect(alert).not.toHaveBeenCalled();
  // The outside monitor asks every 5 minutes.
  for (let i = 0; i < 6; i++) {
    vi.setSystemTime(Date.now() + 5 * 60 * 1000);
    expect((await ask()).status).toBe(503);
  }
  expect(alert).toHaveBeenCalledTimes(1);
  expect(alert.mock.calls[0][0].message).toBe("The database keeps not answering");
  // A later, separate outage alerts again.
  vi.setSystemTime(Date.now() + 60 * 60 * 1000);
  await ask();
  await ask();
  expect(alert).toHaveBeenCalledTimes(2);
});

it("other server failures are counted without the database too", async () => {
  for (let i = 0; i < 5; i++) await noteHttpFailure({ status: 500, path: "/api/ledger" });
  expect(alert).toHaveBeenCalledTimes(1);
  expect(alert.mock.calls[0][0].message).toBe("The server keeps failing");
});

it("any other page says it cannot be reached, not 'too many tries'", async () => {
  const { POST: verify } = await import("../api/auth/mfa/verify.js");
  const res = await verify(new Request("https://barakah.example/api/auth/mfa/verify", { method: "POST", headers: { "content-type": "application/json", origin: "https://barakah.example", "x-forwarded-for": "203.0.113.6" }, body: JSON.stringify({ mfaToken: "a".repeat(48), code: "123456" }) }));
  expect(res.status).toBe(503);
  expect(res.headers.get("retry-after")).toBe("60");
});
