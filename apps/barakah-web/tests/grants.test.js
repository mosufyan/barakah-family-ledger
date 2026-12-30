import { beforeAll, describe, expect, it } from "vitest";
import { GET as me } from "../api/auth/me.js";
import { GET as money } from "../api/console/money.js";
import { DELETE as revoke, GET as seeGrant, POST as grant } from "../api/grant.js";
import { createAppSession } from "../lib/appOwner.js";
import { sql, withHousehold } from "../lib/db.js";
import { activeGrant } from "../lib/grants.js";
import { writeLedger } from "../lib/ledgerStore.js";
import { yearMetrics } from "../src/calc.js";
import { makeTwoHouseholds } from "./helpers/households.js";

// These tests choose their household themselves.
globalThis.ownHouseholds = true;

const ORIGIN = "http://localhost";
const YEAR = {
  items: [{ amount: 9300, category: "shopping" }],
  income: [{ amount: 18600 }],
  usaItems: [{ amount: 40, category: "other" }],
  usaIncome: [{ amount: 800 }],
  usaInvestItems: [{ amount: 120 }],
  summary: { fxRate: 93, usaSavingsWithoutIndiaZakat: 0, indiaSavings: 0 },
};

let a;
let b;
let app;
const send = (handler, path, { method = "GET", body, cookie }) =>
  handler(new Request(`${ORIGIN}${path}`, { method, headers: { "content-type": "application/json", origin: ORIGIN, cookie }, ...(body ? { body: JSON.stringify(body) } : {}) }));
const look = (home) => send(money, `/api/console/money?household=${encodeURIComponent(home.id)}`, { cookie: app });

beforeAll(async () => {
  ({ a, b } = await makeTwoHouseholds());
  await withHousehold(a.id, () => writeLedger({ ledger: { years: { 2026: YEAR } }, memberId: a.people.owner }));
  await sql(`insert into app_owners (id, email, password_hash, totp_secret) values (1, 'app@example.test', 'x', 'x') on conflict do nothing`);
  app = (await createAppSession()).cookie.split(";")[0];
}, 120_000);

describe("help with money, only with a grant", () => {
  it("shows nothing without a grant", async () => {
    expect((await look(a)).status).toBe(403);
    expect(await activeGrant(a.id)).toBeNull();
  });

  it("only the household's owner can grant, for 1 hour, 1 day or 7 days", async () => {
    expect((await send(grant, "/api/grant", { method: "POST", body: { hours: 24 }, cookie: await a.cookie("editor") })).status).toBe(403);
    expect((await send(grant, "/api/grant", { method: "POST", body: { hours: 5 }, cookie: await a.cookie("owner") })).status).toBe(400);
    const res = await send(grant, "/api/grant", { method: "POST", body: { hours: 1 }, cookie: await a.cookie("owner") });
    expect(res.status).toBe(200);
    const { until } = await res.json();
    expect(Math.abs(new Date(until).getTime() - Date.now() - 3600_000)).toBeLessThan(60_000);
    const seen = await (await send(me, "/api/auth/me", { cookie: await a.cookie("viewer") })).json();
    expect(seen.household.grant).toEqual({ until });
    expect((await (await send(seeGrant, "/api/grant", { cookie: await a.cookie("viewer") })).json()).grant).toEqual({ until });
    const activity = await sql(`select count(*)::int as n from security_events where household_id = $1 and kind = 'grant_given'`, [a.id]);
    expect(activity[0].n).toBe(1);
  });

  it("shows totals that match the household's own figures, never single entries, and logs each look", async () => {
    const res = await look(a);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.json();
    const m = yearMetrics(YEAR);
    expect(body.years).toEqual([{ year: "2026", income: m.incomePool, expenses: m.spendPool, investments: m.investPool, left: m.net }]);
    expect(JSON.stringify(body)).not.toContain("shopping");
    expect((await look(b)).status).toBe(403);
    const logged = await sql(`select count(*)::int as n from app_console_log where household_id = $1 and action = 'money_viewed'`, [a.id]);
    expect(logged[0].n).toBe(1);
  });

  it("stops at once when the owner takes it back, or when it runs out", async () => {
    expect((await send(revoke, "/api/grant", { method: "DELETE", cookie: await a.cookie("editor") })).status).toBe(403);
    expect((await send(revoke, "/api/grant", { method: "DELETE", cookie: await a.cookie("owner") })).status).toBe(200);
    expect((await look(a)).status).toBe(403);
    await send(grant, "/api/grant", { method: "POST", body: { hours: 168 }, cookie: await a.cookie("owner") });
    expect((await look(a)).status).toBe(200);
    await withHousehold(a.id, () => sql(`update household_grants set expires_at = now() - interval '1 second' where household_id = $1`, [a.id]));
    expect((await look(a)).status).toBe(403);
    expect(await activeGrant(a.id)).toBeNull();
  });

  it("needs the console sign-in", async () => {
    expect((await send(money, `/api/console/money?household=${a.id}`, { cookie: await a.cookie("owner") })).status).toBe(401);
  });
});
