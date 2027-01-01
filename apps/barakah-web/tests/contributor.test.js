/** The four roles, held by the server: what a Contributor may do, and what a change of role does to Family. */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { GET as GET_DAILY, POST as SHARE, PUT as PUT_DAILY } from "../api/daily.js";
import { POST as INVITE } from "../api/invites.js";
import { GET as GET_LEDGER, PUT as PUT_LEDGER } from "../api/ledger.js";
import { DELETE as REMOVE, GET as MEMBERS, POST as SET_ROLE } from "../api/members.js";
import { createSession } from "../lib/auth.js";
import { sql, withHousehold } from "../lib/db.js";
import { createHousehold } from "../lib/households.js";
import { writeLedger } from "../lib/ledgerStore.js";
import { listFor } from "../src/homes.js";
import { freshBook } from "../src/daily/book.js";
import { normalizeState } from "../src/model.js";
import { editsFamily, feedsFamily, givenRole, mayEditShared, roleChangeNote, ROLE_IDS } from "../src/roles.js";

globalThis.ownHouseholds = true;
vi.stubGlobal("fetch", async () => { throw new Error("no network in tests"); });
const today = new Date().toISOString().slice(0, 10), year = today.slice(0, 4);
let home, ip = 0;
const who = {};
const signIn = async (role) => { who[role].cookie = (await createSession(who[role].id)).cookie.split(";")[0]; };
const call = async (handler, method, person, body, path = "x") => {
  const r = await handler(new Request(`http://localhost/api/${path}`, { method, headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json", "x-real-ip": `10.9.${ip >> 8}.${ip++ & 255}`, cookie: who[person].cookie }, ...(method !== "GET" && { body: JSON.stringify(body ?? {}) }) }));
  return { status: r.status, ...(await r.json()) };
};
const bookOf = (amount) => ({ ...freshBook(), wallets: [{ id: "w", name: "Bank", kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: "USD", country: "US", opening: 0, inNetWorth: true, archived: false }],
  entries: [{ id: "e", type: "expense", date: today, amount, category: "groceries", wallet: "w", note: "" }] });
const spent = async () => {
  const { ledger } = await call(GET_LEDGER, "GET", "owner");
  return listFor(normalizeState(ledger).years[year], "US", "expense").reduce((s, x) => s + x.amount, 0);
};

beforeAll(async () => {
  home = await createHousehold({ name: "Made-up roles" });
  for (const role of ROLE_IDS) {
    who[role] = { id: `role${role}${Math.random().toString(36).slice(2, 10)}` };
    await sql(`insert into household_members (id, email, name, role, household_id) values ($1, $2, $3, $4, $5)`, [who[role].id, `${who[role].id}@example.test`, `Person ${role}`, role, home]);
    await signIn(role);
  }
  await withHousehold(home, () => writeLedger({ ledger: normalizeState({ homes: ["US"], years: { [year]: { id: year, label: year, summary: { fxRate: 90 }, fxFrozen: true } } }), memberId: who.owner.id }));
});

describe("the rules", () => {
  it("are the ones agreed for each role", () => {
    const table = Object.fromEntries(ROLE_IDS.map((r) => [r, [editsFamily(r), feedsFamily(r), mayEditShared(r)]]));
    expect(table).toEqual({ owner: [true, true, true], editor: [true, true, true], contributor: [false, true, true], viewer: [false, false, false] });
  });
  it("never give out owner, or anything unknown", () => {
    for (const bad of ["owner", "admin", "", null, undefined, "Editor", "constructor", ["editor"], {}]) expect(givenRole(bad)).toBeNull();
  });
  it("say when a Daily starts or stops counting, and nothing otherwise", () => {
    expect(roleChangeNote("viewer", "contributor", "Sara")).toMatch(/start counting/);
    expect(roleChangeNote("editor", "viewer", "Sara")).toMatch(/stop counting/);
    expect(roleChangeNote("editor", "contributor", "Sara")).toBe("");
  });
});

describe("a Contributor", () => {
  it("has a Daily that counts in Family, as an Owner's and an Editor's do, and a Viewer's does not", async () => {
    const amounts = { owner: 1, editor: 20, contributor: 300, viewer: 4000 };
    for (const role of ROLE_IDS) expect(await call(PUT_DAILY, "PUT", role, { book: bookOf(amounts[role]), expectedUpdatedAt: null, today })).toMatchObject({ status: 200 });
    expect(await spent()).toBe(321);
    expect((await call(GET_DAILY, "GET", "viewer")).book.entries[0].amount).toBe(4000);
  });
  it("sees Family and cannot save it, invite, change a role, or take someone out", async () => {
    const seen = await call(GET_LEDGER, "GET", "contributor");
    expect(seen.status).toBe(200);
    expect(seen.member?.canEdit ?? seen.canEdit).toBe(false);
    for (const role of ["contributor", "viewer"]) {
      expect((await call(PUT_LEDGER, "PUT", role, { ledger: { years: {} }, expectedUpdatedAt: seen.updatedAt })).status).toBe(403);
      expect((await call(INVITE, "POST", role, { email: "new@example.test", role: "viewer" })).status).toBe(403);
      expect((await call(SET_ROLE, "POST", role, { id: who[role].id, role: "editor" })).status).toBe(403);
      expect((await call(REMOVE, "DELETE", role, {}, `members?id=${who.editor.id}`)).status).toBe(403);
    }
    expect((await call(MEMBERS, "GET", "contributor")).members).toHaveLength(4);
    expect(await spent()).toBe(321);
  });
  it("may change a Daily shared with them; a Viewer may not", async () => {
    expect((await call(SHARE, "POST", "owner", { on: true, private: [] })).status).toBe(200);
    const change = async (role) => {
      const there = await call(GET_DAILY, "GET", role, null, `daily?of=${who.owner.id}`);
      expect(there.of.canEdit).toBe(mayEditShared(role));
      const book = structuredClone(there.book);
      book.entries[0].amount = 2;
      return call(PUT_DAILY, "PUT", role, { of: who.owner.id, book, expectedUpdatedAt: there.updatedAt, today });
    };
    expect((await change("viewer")).status).toBe(403);
    expect(await spent()).toBe(321);
    expect((await change("contributor")).status).toBe(200);
    expect(await spent()).toBe(322);
  });
});

describe("changing a role", () => {
  const give = (role, to) => call(SET_ROLE, "POST", "owner", { id: who[role].id, role: to });
  it("puts a Viewer's Daily in Family when they become a Contributor, and takes it out again", async () => {
    const up = await give("viewer", "contributor");
    expect(up).toMatchObject({ status: 200, member: { role: "contributor" } });
    expect(up.message).toContain("is now a Contributor.");
    expect(await spent()).toBe(4322);
    expect((await call(GET_DAILY, "GET", "viewer")).status).toBe(401);
    expect(await give("viewer", "viewer")).toMatchObject({ status: 200, message: expect.not.stringContaining("still there") });
    expect(await spent()).toBe(322);
    await signIn("viewer");
    expect((await call(GET_DAILY, "GET", "viewer")).book.entries[0].amount).toBe(4000);
  });
  it("leaves Family alone between Editor and Contributor", async () => {
    expect((await give("editor", "contributor")).status).toBe(200);
    expect(await spent()).toBe(322);
    expect((await give("editor", "editor")).status).toBe(200);
    expect(await spent()).toBe(322);
  });
  it("refuses owner, unknown roles, and the owner's own role", async () => {
    for (const bad of ["owner", "admin", "", 5, ["editor"]]) expect((await give("viewer", bad)).status).toBe(400);
    expect((await give("owner", "viewer")).status).toBe(400);
    const rows = await sql(`select role from household_members where household_id = $1 order by role`, [home]);
    expect(rows.map((r) => r.role)).toEqual(["contributor", "editor", "owner", "viewer"]);
  });
});
