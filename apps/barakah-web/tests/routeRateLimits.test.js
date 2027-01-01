/**
 * Every route that has a limit keeps to it: once the limit is reached the route answers 429 with a
 * plain message and a wait in seconds, and changes nothing. A second part counts real requests
 * through the real limiter on the routes that save shared money data.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

// While `full` is on, every limit counts as reached.
const limits = vi.hoisted(() => ({ full: false }));
vi.mock("../lib/rateLimit.js", async (real) => {
  const actual = await real();
  return {
    ...actual,
    takeToken: async (...args) => (limits.full ? { ok: false, retryAfterSec: 42 } : actual.takeToken(...args)),
    takeGlobalToken: async (...args) => (limits.full ? { ok: false, retryAfterSec: 42 } : actual.takeGlobalToken(...args)),
  };
});

const { error, rateLimited, retryAfterHeader } = await import("../lib/http.js");
const { consumeQuota } = await import("../lib/assistant/quotas.js");
const { createAppSession } = await import("../lib/appOwner.js");
const { sql, withHousehold } = await import("../lib/db.js");
const { readLedgerRow } = await import("../lib/ledgerStore.js");
const { makeTwoHouseholds, snapshotHousehold } = await import("./helpers/households.js");
const { madeUpMember } = await import("./helpers/owner.js");
const { INTERNALS, everyHandler } = await import("./helpers/routeTable.js");

// These tests choose their household themselves.
globalThis.ownHouseholds = true;
// Nothing here may reach the internet (exchange rates, email, push).
vi.stubGlobal("fetch", async () => {
  throw new Error("no network in tests");
});

const ORIGIN = "http://localhost";
let a;
let handlers;
let appCookie;

/** Routes with no limit of their own, and why that is safe. */
const NO_LIMIT = {
  "GET /api/auth/apple/callback": "turned off: answers 503 and does nothing",
  "POST /api/auth/apple/callback": "turned off: answers 503 and does nothing",
  "GET /api/auth/apple/start": "turned off: answers 503 and does nothing",
  "GET /api/auth/google/callback": "turned off: answers 503 and does nothing",
  "GET /api/auth/google/start": "turned off: answers 503 and does nothing",
  "GET /api/auth/me": "limited only on the hosted server, where callers share addresses; reads the caller's own session",
  "GET /api/session": "limited only on the hosted server; reads the caller's own session",
  "POST /api/auth/logout": "limited only on the hosted server; only ends the caller's own session",
  "GET /api/uptime": "a fixed answer for the uptime monitor",
  "GET /api/grant": "one small read for a signed-in member",
  "POST /api/grant": "the owner for Family, or anyone for their own Daily; each change is written to Activity, and a wrong password or code is counted (lib/reauth.js)",
  "DELETE /api/grant": "the owner for Family, or anyone for their own Daily; each change is written to Activity, and a wrong password or code is counted (lib/reauth.js)",
  "GET /api/handover": "one small read for a signed-in member",
  "DELETE /api/handover": "the household's owner only",
  "GET /api/push": "hands out the public key only",
  "POST /api/console/logout": "only ends the caller's own console session",
  "GET /api/console/authenticator": "the Barakah admin only; a yes or no and a count, never the secret",
  "GET /api/console/become": "a yes or no for a signed-in owner",
  "GET /api/console/assistant": "the Barakah admin only, behind a password and a fresh code",
  "PUT /api/console/assistant": "the Barakah admin only, behind a password and a fresh code; each change is logged",
  "GET /api/console/household": "the Barakah admin only",
  "POST /api/console/household": "the Barakah admin only; each action is logged",
  "GET /api/console/households": "the Barakah admin only",
  "GET /api/console/log": "the Barakah admin only",
  "GET /api/console/me": "the Barakah admin only",
  "GET /api/console/money": "the Barakah admin only, with the household's grant; each look is logged",
  "GET /api/console/access": "the Barakah admin only",
  "POST /api/console/access": "the Barakah admin only; one open ask at a time, and a day's wait after a no",
  "GET /api/console/family": "the Barakah admin only, with the owner's grant; looks are logged",
  "POST /api/console/family": "the Barakah admin only, with the owner's grant to edit; each change is logged",
  "GET /api/console/daily": "the Barakah admin only, with that person's grant; looks are logged",
  "POST /api/console/daily": "the Barakah admin only, with that person's grant to edit; each change is logged",
  "GET /api/console/requests": "the Barakah admin only",
  "POST /api/console/requests": "the Barakah admin only; each action is logged",
  "GET /api/console/starts": "the Barakah admin only",
  "POST /api/console/starts": "the Barakah admin only; each link is logged",
  "DELETE /api/console/starts": "the Barakah admin only; each withdrawal is logged",
  "GET /api/console/totals": "the Barakah admin only",
  "GET /api/access-request": "the household's owner only; a list of at most 50",
  "GET /api/invites": "the household's owner only; a list of at most 50",
  "GET /api/shares": "the household's owner only",
  "GET /api/auth/bootstrap": "a yes or no about first setup; the setup itself is limited",
  "GET /api/auth/providers": "limited only on the hosted server; a fixed list",
  "GET /api/health": "limited only on the hosted server; says whether the database answers",
  "POST /api/console/become": "who may ask is checked first (the first household's owner); its limit is counted in tests/appOwner.test.js",
  "POST /api/console/login": "has its own limit by failed sign-ins per email and per address (tests/appOwner.test.js)",
};

/** A body good enough to get past the checks that come before the limit. */
const BODIES = {
  "POST /api/push": { action: "test", subscription: { endpoint: "https://push.example.test/x", keys: { p256dh: "BNcR", auth: "tBHI" } } },
  "POST /api/share": { action: "open", id: "s0000000000000000", token: "x", code: "123456" },
  "POST /api/access-request": { firstName: "Made", lastName: "Up", email: "made-up@example.test", reason: "A made-up reason for this test." },
  "POST /api/auth/mfa/verify": { mfaToken: "a".repeat(40), code: "123456" },
};

function call(h, cookie, body) {
  const init = { method: h.method, headers: { "content-type": "application/json", origin: ORIGIN, "x-real-ip": "10.42.0.1" } };
  if (cookie) init.headers.cookie = cookie;
  if (h.method !== "GET") init.body = JSON.stringify(body ?? BODIES[`${h.method} ${h.path}`] ?? { email: "made-up@example.test", password: "made-up-password-1", message: "hello", question: "hello" });
  return h.handler(new Request(`${ORIGIN}${h.path}`, init));
}

const cookieFor = async (who) => (who === "app" ? appCookie : who === "public" ? "" : a.cookie("owner"));

beforeAll(async () => {
  ({ a } = await makeTwoHouseholds());
  handlers = await everyHandler();
  await sql(`insert into app_owners (id, email, password_hash, totp_secret) values (1, 'app@example.test', 'x', 'x') on conflict do nothing`);
  appCookie = (await createAppSession()).cookie.split(";")[0];
}, 120_000);

describe("every limit, once it is reached", () => {
  it("answers 429 with a plain message and the wait, and changes nothing", { timeout: 120_000 }, async () => {
    const before = await snapshotHousehold(a);
    const problems = [];
    limits.full = true;
    try {
      for (const h of handlers) {
        const key = `${h.method} ${h.path}`;
        const res = await call(h, await cookieFor(h.who));
        const text = await res.text();
        if (key in NO_LIMIT) {
          if (res.status === 429) problems.push(`${key}: listed as having no limit, but has one`);
          continue;
        }
        if (res.status !== 429) {
          problems.push(`${key}: ${res.status} ${text.slice(0, 80)}`);
          continue;
        }
        const body = JSON.parse(text);
        if (body.ok !== false || typeof body.error !== "string" || INTERNALS.test(body.error)) problems.push(`${key}: message ${text.slice(0, 80)}`);
        else if (!/\b42\s?s\b|42 seconds|try again|later|too many/i.test(body.error)) problems.push(`${key}: does not say to wait: ${body.error}`);
        // The wait in seconds, for apps and scripts: the limiter said 42.
        if (res.headers.get("retry-after") !== "42") problems.push(`${key}: Retry-After is ${res.headers.get("retry-after")}`);
        if ("retryAfterSec" in body) problems.push(`${key}: the wait belongs in the header, not the body`);
      }
    } finally {
      limits.full = false;
    }
    expect(problems).toEqual([]);
    expect(await snapshotHousehold(a)).toEqual(before);
  });
});

describe("the real limiter, counted", () => {
  const ledgerPut = () => handlers.find((h) => h.path === "/api/ledger" && h.method === "PUT");
  const dailyPut = () => handlers.find((h) => h.path === "/api/daily" && h.method === "PUT");

  it("lets 60 ledger saves a minute through for one person, then refuses the 61st with 429 and keeps the last good save", { timeout: 60_000 }, async () => {
    const cookie = await a.cookie("editor");
    let { updated_at: at } = await withHousehold(a.id, () => readLedgerRow());
    const statuses = [];
    for (let i = 0; i < 61; i += 1) {
      const res = await call(ledgerPut(), cookie, { ledger: { years: { 2026: { summary: { fxRate: 83 }, items: [{ id: `i${i}`, label: `Save ${i}`, amount: i + 1, category: "food" }] } } }, expectedUpdatedAt: at });
      statuses.push(res.status);
      const body = await res.json();
      if (res.status === 200) at = body.updatedAt;
      else expect(body.error).toMatch(/^Too many tries\. Try again in (a minute|\d+ minutes)\.$/);
    }
    expect(statuses.slice(0, 60).every((s) => s === 200)).toBe(true);
    expect(statuses[60]).toBe(429);
    const stored = (await withHousehold(a.id, () => readLedgerRow())).payload;
    expect(stored.years["2026"].items.map((x) => x.label)).toEqual(["Save 59"]);
    // Another person in the same household has a limit of their own.
    const other = await call(ledgerPut(), await a.cookie("owner"), { ledger: stored, expectedUpdatedAt: at });
    expect(other.status).toBe(200);
  });

  it("refuses the 61st Daily save in a minute with 429", { timeout: 60_000 }, async () => {
    const cookie = await a.cookie("viewer");
    const statuses = [];
    for (let i = 0; i < 61; i += 1) statuses.push((await call(dailyPut(), cookie, { book: null, expectedUpdatedAt: "not a date" })).status);
    expect(statuses.slice(0, 60).every((s) => s === 400)).toBe(true);
    expect(statuses[60]).toBe(429);
  });

  it("says how many seconds are left in the window in a Retry-After header", { timeout: 60_000 }, async () => {
    // The Daily limit above is still reached for this person: its one-minute window has not ended.
    const res = await call(dailyPut(), await a.cookie("viewer"), { book: null, expectedUpdatedAt: "not a date" });
    expect(res.status).toBe(429);
    const wait = Number(res.headers.get("retry-after"));
    expect(Number.isInteger(wait)).toBe(true);
    expect(wait).toBeGreaterThanOrEqual(1);
    expect(wait).toBeLessThanOrEqual(60);
  });
});

describe("the Retry-After header", () => {
  it("is whole seconds, at least 1, and a minute when the wait is not known", () => {
    expect(retryAfterHeader(42)).toBe("42");
    expect(retryAfterHeader(0.2)).toBe("1");
    expect(retryAfterHeader(undefined)).toBe("60");
    expect(retryAfterHeader(-5)).toBe("60");
    expect(retryAfterHeader(10 ** 9)).toBe("86400");
  });

  it("is on every 429, even one with no known wait, and on nothing else", async () => {
    expect(error(429, "Too many tries.").headers.get("retry-after")).toBe("60");
    expect(rateLimited(90).headers.get("retry-after")).toBe("90");
    expect(await rateLimited(90).json()).toEqual({ ok: false, error: "Too many tries. Try again in 2 minutes." });
    expect(error(400, "No.").headers.get("retry-after")).toBeNull();
  });

  it("tells a member who used up the day's questions how long until the day frees", async () => {
    const policy = { chatMaxQuestionsPerMember: 1, chatRateWindowHours: 24 };
    // A count belongs to a member of a household, so the member has to exist.
    const memberId = await madeUpMember(`retry-after-${Date.now()}`, a.id);
    const [first, second] = await withHousehold(a.id, async () => [
      await consumeQuota({ memberId, kind: "question", policy }),
      await consumeQuota({ memberId, kind: "question", policy }),
    ]);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(false);
    expect(second.retryAfterSec).toBeGreaterThan(24 * 3600 - 60);
    expect(second.retryAfterSec).toBeLessThanOrEqual(24 * 3600);
  });
});
