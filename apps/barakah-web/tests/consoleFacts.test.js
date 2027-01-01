import { beforeAll, describe, expect, it, vi } from "vitest";
import { noteLoginFailure } from "../lib/securityEvents.js";

// Count every time anything is decrypted while the console answers.
const opens = vi.hoisted(() => ({ count: 0 }));
vi.mock("../lib/dataCrypto.js", async (real) => {
  const actual = await real();
  return {
    ...actual,
    open: (...args) => { opens.count += 1; return actual.open(...args); },
    openText: (...args) => { opens.count += 1; return actual.openText(...args); },
  };
});

const { GET: households } = await import("../api/console/households.js");
const { GET: totals } = await import("../api/console/totals.js");
const { GET: log } = await import("../api/console/log.js");
const { createAppSession, logConsole } = await import("../lib/appOwner.js");
const { sql, withHousehold } = await import("../lib/db.js");
const { makeRecovery } = await import("../lib/vault.js");
const { makeTwoHouseholds } = await import("./helpers/households.js");

// These tests choose their household themselves.
globalThis.ownHouseholds = true;

let a;
let b;
let app;
const get = async (handler, path, cookie = app) => handler(new Request(`http://localhost${path}`, { headers: { cookie } }));

beforeAll(async () => {
  ({ a, b } = await makeTwoHouseholds());
  await withHousehold(a.id, () => makeRecovery(a.people.owner));
  await noteLoginFailure(`${a.people.editor}@example.test`);
  await sql(`insert into app_owners (id, email, password_hash, totp_secret) values (1, 'app@example.test', 'x', 'x') on conflict do nothing`);
  app = (await createAppSession()).cookie.split(";")[0];
  await logConsole({ action: "test_note", householdId: a.id });
  await logConsole({ action: "test_note", householdId: b.id });
}, 120_000);

describe("what the console shows", () => {
  it("needs the console sign-in, not a household's", async () => {
    for (const handler of [households, totals, log]) {
      expect((await get(handler, "/api/console/x", "")).status).toBe(401);
      expect((await get(handler, "/api/console/x", await a.cookie("owner"))).status).toBe(401);
    }
  });

  it("shows facts about each household, and none of its money, words or emails", async () => {
    opens.count = 0;
    const bodies = [];
    for (const [handler, path] of [[households, "/api/console/households"], [totals, "/api/console/totals"], [log, "/api/console/log"]]) {
      const res = await get(handler, path);
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-store");
      bodies.push(await res.text());
    }
    const all = bodies.join("\n");
    for (const home of [a, b]) {
      for (const secret of [`${home.mark} ledger`, `${home.mark}owner groceries`, `${home.mark} share`, `${home.mark} chat`, `${home.mark} draft`, "98.76", "@example.test", home.ids.share]) {
        expect(all).not.toContain(secret);
      }
    }
    expect(opens.count).toBe(0);

    const facts = JSON.parse(bodies[0]).households;
    const rivera = facts.find((f) => f.id === a.id);
    const okafor = facts.find((f) => f.id === b.id);
    expect(rivera).toMatchObject({ name: "Made-up Rivera", status: "active", members: 4, recoveryKey: true, grant: null, handover: null, failedSignInsLast14: 1 });
    expect(okafor).toMatchObject({ members: 4, recoveryKey: false, failedSignInsLast14: 0 });
    expect(rivera.owner.name).toBe(`${a.mark} owner`);
    expect(rivera.storageBytes).toBeGreaterThan(0);
    expect(Object.keys(rivera).sort()).toEqual(
      ["access", "createdAt", "failedSignInsLast14", "grant", "handover", "id", "lastUsedAt", "members", "name", "owner", "recoveryKey", "signInsLast7", "status", "storageBytes"].sort()
    );
    const sums = JSON.parse(bodies[1]);
    expect(sums.households).toBeGreaterThanOrEqual(3);
    expect(sums.members).toBeGreaterThanOrEqual(6);
  });

  it("lists the log newest first, a page at a time, and for one household", async () => {
    const rows = (await (await get(log, "/api/console/log")).json()).log;
    expect(rows.length).toBeGreaterThan(0);
    const times = rows.map((r) => new Date(r.at).getTime());
    expect([...times].sort((x, y) => y - x)).toEqual(times);
    const one = (await (await get(log, `/api/console/log?household=${encodeURIComponent(a.id)}`)).json()).log;
    expect(one.every((r) => r.householdId === a.id)).toBe(true);
  });
});
