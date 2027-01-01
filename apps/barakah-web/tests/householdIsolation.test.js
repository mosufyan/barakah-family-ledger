import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { readDailyBook } from "../lib/dailyBook.js";
import { sql, withHousehold } from "../lib/db.js";
import { readLedgerRow, writeLedger } from "../lib/ledgerStore.js";
import { madeUpDaily, makeTwoHouseholds, snapshotHousehold } from "./helpers/households.js";

// These tests choose their household themselves.
globalThis.ownHouseholds = true;

const root = join(import.meta.dirname, "..");
const METHODS = ["GET", "POST", "PUT", "DELETE", "PATCH"];

/** Routes this test leaves out, each with why. A new route must be probed or listed here. */
const LEFT_OUT = {
  "api/ops/alert-smoke.js": "sends a test alert to the operator; holds no household data",
};

function routes(dir = join(root, "api")) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? routes(path) : name.endsWith(".js") ? [relative(root, path)] : [];
  });
}

let a;
let b;
let before;

/** Everything of B's that no one in A may change. */
async function snapshot(home) {
  return withHousehold(home.id, async () => ({
    ledger: (await readLedgerRow()).payload,
    dailies: await Promise.all(Object.values(home.people).map(async (id) => (await readDailyBook(id)).book)),
    members: await sql(`select id, role, status, email, name, password_hash, totp_secret from household_members where household_id = $1 order by id`, [home.id]),
    invites: await sql(`select id, revoked_at, accepted_at from household_invites where household_id = $1 order by id`, [home.id]),
    shares: await sql(`select id, revoked_at, body <> '' as has_file from secure_shares where household_id = $1 order by id`, [home.id]),
    chats: await sql(`select id, status from assistant_live_sessions where household_id = $1 order by id`, [home.id]),
    drafts: await sql(`select id from assistant_drafts where household_id = $1 order by id`, [home.id]),
    settings: await sql(`select key, value from household_settings where household_id = $1 order by key`, [home.id]),
    recovery: await sql(`select key_id from data_recovery where household_id = $1`, [home.id]),
  }));
}

/** Every way a request might name something of B's. */
function aimsAt(home) {
  const ids = [home.people.owner, home.people.editor, home.people.contributor, home.people.viewer, home.ids.share, home.ids.invite, home.ids.draft, home.ids.chat];
  return ids.map((id) => ({
    query: `?id=${encodeURIComponent(id)}&memberId=${encodeURIComponent(id)}&sessionId=${encodeURIComponent(id)}&member=${encodeURIComponent(id)}`,
    body: { id, memberId: id, member: id, sessionId: id, draftId: id, shareId: id, inviteId: id, role: "viewer", action: "approve", message: "hello", text: "hello" },
  }));
}

function secretsOf(home) {
  return [home.mark, home.mark.toLowerCase(), home.ids.share, home.ids.invite, home.ids.draft, home.ids.chat].filter(Boolean);
}

beforeAll(async () => {
  ({ a, b } = await makeTwoHouseholds());
  before = await snapshot(b);
}, 120_000);

describe("two households share nothing", () => {
  it("can find each household's own things, so the checks below can see a leak", async () => {
    const { GET } = await import("../api/ledger.js");
    const res = await GET(new Request("http://localhost/api/ledger", { headers: { cookie: await b.cookie("owner") } }));
    expect(await res.text()).toContain(b.mark);
  });

  it("probes every route, or says why not", () => {
    const missing = routes().filter((file) => !(file in LEFT_OUT));
    expect(missing.length).toBeGreaterThan(50);
  });

  it("never shows or changes another household's things, from any route, for any role", { timeout: 300_000 }, async () => {
    const leaks = [];
    const secrets = secretsOf(b);
    for (const file of routes()) {
      if (file in LEFT_OUT) continue;
      const mod = await import(`../${file}`);
      const path = `/${file.replace(/\.js$/, "")}`;
      for (const method of METHODS) {
        if (typeof mod[method] !== "function") continue;
        for (const role of ["owner", "editor", "contributor", "viewer"]) {
          for (const aim of aimsAt(b)) {
            const init = { method, headers: { cookie: await a.cookie(role), origin: "http://localhost", "content-type": "application/json" } };
            if (method !== "GET") init.body = JSON.stringify(aim.body);
            let text = "";
            try {
              text = await (await mod[method](new Request(`http://localhost${path}${aim.query}`, init))).text();
            } catch (reason) {
              text = String(reason?.message || reason);
            }
            const found = secrets.find((s) => text.includes(s));
            if (found) leaks.push(`${method} ${path} as ${role}: shows ${found}`);
          }
        }
      }
    }
    expect(leaks).toEqual([]);
    expect(await snapshot(b)).toEqual(before);
  });
});

describe("a Contributor, in their own household and in another", () => {
  const YEAR = "2026";
  let ip = 0;
  /** One request as somebody of household A, the way an app sends it. */
  async function as(role, file, method, { query = "", body } = {}) {
    const mod = await import(join(root, "api", `${file}.js`));
    const init = { method, headers: { cookie: await a.cookie(role), origin: "http://localhost", "content-type": "application/json", "x-real-ip": `10.7.0.${ip++ & 255}` } };
    if (method !== "GET") init.body = JSON.stringify(body ?? {});
    const res = await mod[method](new Request(`http://localhost/api/${file}${query}`, init));
    const text = await res.text();
    return { status: res.status, text, ...JSON.parse(text) };
  }
  /** Family with one line, two years, Zakat and a fixed rate, so every kind of change has something to change. */
  const family = () => ({
    homes: ["US", "IN"],
    years: {
      [YEAR]: { id: YEAR, label: YEAR, summary: { fxRate: 90 }, fxFrozen: true, usaItems: [{ id: "f1", label: `${a.mark} rent`, amount: 50, category: "groceries" }], zakatAssets: [{ id: "z1", category: "cash", label: `${a.mark} savings`, amount: 70, currency: "USD", country: "US" }] },
      2025: { id: "2025", label: "2025", summary: { fxRate: 80 }, fxFrozen: true },
    },
  });

  beforeAll(async () => {
    await sql("delete from rate_limit_buckets");
    // The sweep above signs people out and may turn things off in A: only B was promised to stay as it was.
    await withHousehold(a.id, () => writeLedger({ ledger: family(), memberId: a.people.owner }));
  });

  it("keeps their own Daily: sees it, changes it, and shares it", async () => {
    const mine = await as("contributor", "daily", "GET");
    expect(mine.status).toBe(200);
    const book = madeUpDaily(`${a.mark}mine`);
    const saved = await as("contributor", "daily", "PUT", { body: { book, expectedUpdatedAt: mine.updatedAt, today: "2026-12-20" } });
    expect(saved.status, saved.error).toBe(200);
    expect((await as("contributor", "daily", "GET")).book.entries.map((e) => e.note)).toContain(`${a.mark}mine groceries`);
    expect((await as("contributor", "daily", "POST", { body: { on: true, private: [], people: [{ id: a.people.owner, edit: false }] } })).status).toBe(200);
    expect((await as("owner", "daily", "GET", { query: `?of=${a.people.contributor}` })).status).toBe(200);
    expect((await as("editor", "daily", "GET", { query: `?of=${a.people.contributor}` })).status).toBe(404);
  });

  it("sees Family and Zakat, and no change to them is saved, sent whole or drafted by the assistant", async () => {
    const seen = await as("contributor", "ledger", "GET");
    expect(seen.status).toBe(200);
    expect(seen.text).toContain(`${a.mark} rent`);
    expect(seen.text).toContain(`${a.mark} savings`);
    const was = await snapshotHousehold(a);
    const put = (role, change) => {
      const ledger = structuredClone(seen.ledger);
      change(ledger);
      return as(role, "ledger", "PUT", { body: { ledger, expectedUpdatedAt: seen.updatedAt } });
    };
    const changes = {
      "a line": (l) => { l.years[YEAR].usaItems[0].amount = 51; },
      Zakat: (l) => { l.years[YEAR].zakatAssets[0].amount = 71; },
      "a rate": (l) => { l.years[YEAR].summary.fxRate = 91; },
      "a rate set free": (l) => { l.years[YEAR].fxFrozen = false; },
      "a year deleted": (l) => { delete l.years["2025"]; },
      "nothing at all": () => {},
    };
    for (const [what, change] of Object.entries(changes)) expect((await put("contributor", change)).status, what).toBe(403);
    const drafts = {
      txn_add: { label: "x", amount: 5 }, zakat_asset_add: { label: "Gold", amount: 5 }, fx_set: { rate: 91 }, fx_freeze: {}, year_add: { yearId: "2027" }, year_delete: { yearId: "2025" },
      backup_download: {}, restore_backup: { ledger: family() }, reset_ledger: {}, invite_create: { email: "new@example.test", role: "editor" }, member_set_role: { id: a.people.viewer, role: "editor" },
    };
    for (const [action, payload] of Object.entries(drafts)) {
      const r = await as("contributor", "assistant/draft", "POST", { body: { intent: { action, payload } } });
      expect([r.status, r.draft], action).toEqual([403, undefined]);
    }
    expect(await snapshotHousehold(a)).toEqual(was);
    // The same change is good when someone who may makes it, so the refusals above are about the role.
    expect((await put("editor", changes["a line"])).status).toBe(200);
  });

  it("may not touch people, invites, recovery, shares, the assistant's settings, or the Barakah admin's access to Family", async () => {
    const was = await snapshotHousehold(a);
    const tries = [
      ["members", "POST", { body: { id: a.people.viewer, role: "editor" } }],
      ["members", "POST", { body: { id: a.people.contributor, role: "editor" } }],
      ["members", "DELETE", { query: `?id=${a.people.viewer}`, body: { id: a.people.viewer } }],
      ["invites", "GET", {}], ["invites", "POST", { body: { email: "new@example.test", role: "viewer" } }], ["invites", "DELETE", { query: `?id=${a.ids.invite}` }],
      ["access-request", "GET", {}],
      ["owner/recovery", "GET", {}], ["owner/recovery", "POST", { body: { action: "create", password: "made-up-password-1" } }],
      ["owner/sign-ins", "GET", {}], ["owner/assistant/policy", "PUT", { body: { memberOverrides: { [a.people.contributor]: { add: true, ledgerOps: true } } } }],
      ["shares", "GET", {}], ["handover", "DELETE", {}],
      ["grant", "POST", { body: { what: "family", can: "view", hours: 24 } }], ["grant", "POST", { body: { hours: 24 } }],
      ["grant", "POST", { body: { what: "daily", can: "view", hours: 24, person: a.people.owner } }], ["grant", "DELETE", { query: "?what=family" }],
    ];
    for (const [file, method, more] of tries) expect((await as("contributor", file, method, more)).status, `${method} ${file} ${JSON.stringify(more)}`).toBe(403);
    expect(await snapshotHousehold(a)).toEqual(was);
    // Their own Daily is theirs to open.
    expect((await as("contributor", "grant", "POST", { body: { what: "daily", can: "view", hours: 24 } })).status).toBe(200);
    expect((await as("contributor", "grant", "DELETE", { query: "?what=daily" })).status).toBe(200);
  });

  it("finds nothing at all of another household, in any role's Daily or Family", async () => {
    const was = await snapshotHousehold(b);
    for (const id of Object.values(b.people)) {
      const query = `?of=${id}&household=${b.id}&id=${id}`;
      const daily = await as("contributor", "daily", "GET", { query });
      expect([daily.status, daily.book, daily.text.includes(b.mark)]).toEqual([404, undefined, false]);
      const put = await as("contributor", "daily", "PUT", { body: { of: id, book: madeUpDaily("x"), expectedUpdatedAt: null, today: "2026-12-20" } });
      expect([put.status, put.text.includes(b.mark)]).toEqual([404, false]);
    }
    for (const file of ["ledger", "members", "activity", "grant", "handover"]) {
      const r = await as("contributor", file, "GET", { query: `?household=${b.id}&householdId=${b.id}` });
      expect([r.status, r.text.includes(b.mark)], file).toEqual([200, false]);
    }
    expect(await snapshotHousehold(b)).toEqual(was);
  });
});
