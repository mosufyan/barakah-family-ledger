import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { readDailyBook } from "../lib/dailyBook.js";
import { sql, withHousehold } from "../lib/db.js";
import { readLedgerRow } from "../lib/ledgerStore.js";
import { makeTwoHouseholds } from "./helpers/households.js";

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
  const ids = [home.people.owner, home.people.editor, home.people.viewer, home.ids.share, home.ids.invite, home.ids.draft, home.ids.chat];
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

  it("never shows or changes another household's things, from any route, for any role", { timeout: 240_000 }, async () => {
    const leaks = [];
    const secrets = secretsOf(b);
    for (const file of routes()) {
      if (file in LEFT_OUT) continue;
      const mod = await import(`../${file}`);
      const path = `/${file.replace(/\.js$/, "")}`;
      for (const method of METHODS) {
        if (typeof mod[method] !== "function") continue;
        for (const role of ["owner", "editor", "viewer"]) {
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
