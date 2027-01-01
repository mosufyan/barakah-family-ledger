/** Choosing how investments count, through the real routes: who may, what each person receives, and what older apps leave alone. Made-up people. */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as GET_DAILY, POST as POST_DAILY, PUT as PUT_DAILY } from "../api/daily.js";
import { GET as GET_LEDGER, PUT as PUT_LEDGER } from "../api/ledger.js";
import { DELETE as REMOVE, POST as SET_ROLE } from "../api/members.js";
import { createSession } from "../lib/auth.js";
import { lookAtDaily } from "../lib/adminAccess.js";
import { readDailyBook } from "../lib/dailyBook.js";
import { sql, withHousehold } from "../lib/db.js";
import { createHousehold } from "../lib/households.js";
import { writeLedger } from "../lib/ledgerStore.js";
import { freshBook } from "../src/daily/book.js";
import { listFor } from "../src/homes.js";
import { normalizeState } from "../src/model.js";

globalThis.ownHouseholds = true;
vi.stubGlobal("fetch", async () => { throw new Error("no network in tests"); });
const today = new Date().toISOString().slice(0, 10), year = Number(today.slice(0, 4));
const who = {};
let home, ip = 0;
const call = async (handler, method, person, body, path = "x") => {
  const r = await handler(new Request(`http://localhost/api/${path}`, { method, headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json", "x-real-ip": `10.8.${ip >> 8}.${ip++ & 255}`, cookie: who[person].cookie }, ...(method !== "GET" && { body: JSON.stringify(body ?? {}) }) }));
  return { status: r.status, ...(await r.json()) };
};
const wallet = (id, name, kind, more = {}) => ({ id, name, kind, icon: "x", color: "#3D7A9A", currency: "USD", country: "US", opening: 0, inNetWorth: true, archived: false, ...more });
const book = () => ({ ...freshBook(), wallets: [wallet("bank", "Everyday bank", "spending"), wallet("open", "Zebra college fund", "children", { invest: "529-plan", opening: 500, start: 0, cash: 250, yearCash: [{ year, cash: 0 }] }), wallet("hush", "Quokka secret fund", "children", { invest: "529-plan", opening: 77, start: 0 })],
  entries: [["a", 5000, "open"], ["b", 3000, "hush"]].map(([id, amount, to]) => ({ id, type: "transfer", date: `${year}-01-01`, amount, wallet: "bank", to, category: "transfer", note: "" })) });
const ledger = async (person = "owner") => { const got = await call(GET_LEDGER, "GET", person); return { ...got, state: normalizeState(got.ledger) }; };
const invested = async () => listFor((await ledger()).state.years[year], "US", "invest").reduce((s, x) => s + x.amount, 0);
const ask = (person, change, more = {}) => call(POST_DAILY, "POST", person, { invest: { country: "US", year, ...(change ? { change } : {}), ...more }, today, ...(more.at ? { expectedUpdatedAt: more.at } : {}) });
const choose = async (person, change) => { const seen = await ask(person, change); return ask(person, change, { save: true, after: seen.change.after, at: seen.updatedAt }); };
const SHOW = { groups: [{ kind: "529-plan", show: "worth" }] };

beforeAll(async () => {
  for (const role of ["owner", "editor", "contributor", "viewer"]) who[role] = {};
});
beforeEach(async () => {
  home = await createHousehold({ name: "Made-up investors" });
  for (const role of Object.keys(who)) {
    who[role] = { id: `inv${role}${Math.random().toString(36).slice(2, 10)}` };
    await sql(`insert into household_members (id, email, name, role, household_id) values ($1, $2, $3, $4, $5)`, [who[role].id, `${who[role].id}@example.test`, `Person ${role}`, role, home]);
    who[role].cookie = (await createSession(who[role].id)).cookie.split(";")[0];
  }
  await withHousehold(home, () => writeLedger({ ledger: normalizeState({ homes: ["US"], years: { [year]: { id: year, label: year } } }), memberId: who.owner.id }));
  for (const role of Object.keys(who)) expect((await call(PUT_DAILY, "PUT", role, { book: book(), expectedUpdatedAt: null, today })).status).toBe(200);
});

describe("choosing", () => {
  it("shows before and after, changes nothing until a yes, and refuses figures that moved", async () => {
    const [was, at] = [await ledger(), await call(GET_DAILY, "GET", "editor")];
    const seen = await ask("editor", { groups: [{ kind: "529-plan", count: "invested" }] });
    expect(seen).toMatchObject({ saved: false, change: { asks: true, before: 24000, after: 23750 } });
    expect([(await ledger()).updatedAt, (await call(GET_DAILY, "GET", "editor")).book]).toEqual([was.updatedAt, at.book]);
    const change = { groups: [{ kind: "529-plan", count: "invested" }] };
    for (const wrong of [{ save: true, after: 1, at: seen.updatedAt }, { save: true, after: 23750, at: "2020-01-01T00:00:00.000Z" }, { save: true, after: 23750 }]) expect((await ask("editor", change, wrong)).status).toBe(409);
    expect(await invested()).toBe(24000);
    expect(await ask("editor", change, { save: true, after: 23750, at: seen.updatedAt })).toMatchObject({ status: 200, saved: true });
    expect(await invested()).toBe(23750);
  });
  it("is for one's own Daily that counts: never a Viewer's, nor anything odd", async () => {
    expect((await ask("viewer")).status).toBe(403);
    expect((await ask("contributor", { groups: [{ kind: "529-plan", count: "pick" }] })).status).toBe(400);
    for (const change of [[], "x", { groups: {} }, { groups: [{ kind: "nope", count: "all" }] }, { groups: [{ kind: "529-plan", count: "constructor" }] }, { groups: [{ kind: "529-plan", show: "toString" }] }, { groups: [null] }, { wallets: [{ id: "elsewhere", count: "all" }] },
      { cash: [{ id: "open", year, amount: -1 }] }, { cash: [{ id: "open", year: 1, amount: 1 }] }, { cash: [{ id: "open", year, amount: 1e15 }] }, { surprise: [] }, { groups: Array(201).fill({ kind: "529-plan", count: "all" }) }]) expect([JSON.stringify(change).slice(0, 60), (await ask("owner", change)).status]).toEqual([JSON.stringify(change).slice(0, 60), 400]);
    for (const invest of [null, [], { country: "ZZ", year }, { country: "US", year: "2026" }, { country: "US", year, save: "yes" }, { country: "US", year, save: true }]) expect((await call(POST_DAILY, "POST", "owner", { invest, today })).status).toBe(400);
  });
});

describe("today's worth in Family", () => {
  const kept = async (person) => (await ledger(person)).ledger.investWorth;
  it("is there only after it is chosen, as one sum without names, for everyone alike", async () => {
    expect(await kept("viewer")).toBeUndefined();
    const total = await invested();
    await choose("editor", SHOW);
    for (const role of Object.keys(who)) {
      const got = await ledger(role);
      expect(got.ledger.investWorth).toEqual({ US: { [who.editor.id]: { "529-plan": { year, worth: 8577, invested: 8000, gain: 577 } } } });
      expect(JSON.stringify(got)).not.toMatch(/Zebra|Quokka/);
    }
    expect(await invested()).toBe(total);
  });
  it("loses a wallet the moment it is private, and goes when it is taken back", async () => {
    await choose("editor", SHOW);
    await call(POST_DAILY, "POST", "editor", { private: ["hush"], today });
    expect((await kept("owner")).US[who.editor.id]["529-plan"]).toMatchObject({ worth: 5500, gain: 500 });
    await call(POST_DAILY, "POST", "editor", { private: ["hush", "open"], today });
    expect(await kept("owner")).toBeUndefined();
    await call(POST_DAILY, "POST", "editor", { private: [], today });
    expect((await kept("owner")).US[who.editor.id]["529-plan"].worth).toBe(8577);
    await choose("editor", { groups: [{ kind: "529-plan", show: "invested" }] });
    expect(await kept("owner")).toBeUndefined();
  });
  it("goes when its person leaves, or becomes a Viewer", async () => {
    await choose("editor", SHOW);
    await choose("contributor", SHOW);
    expect((await call(REMOVE, "DELETE", "owner", {}, `members?id=${who.editor.id}`)).status).toBe(200);
    expect(Object.keys((await kept("owner")).US)).toEqual([who.contributor.id]);
    await call(SET_ROLE, "POST", "owner", { id: who.contributor.id, role: "viewer" });
    expect(await kept("owner")).toBeUndefined();
  });
  it("goes when the country is turned off, and waits for its person to choose again", async () => {
    await choose("editor", SHOW);
    const got = await ledger();
    const bare = { ...got.ledger, homes: ["IN"], years: { [year]: { id: String(year), label: String(year) } } };
    expect((await call(PUT_LEDGER, "PUT", "owner", { ledger: bare, expectedUpdatedAt: got.updatedAt })).status).toBe(200);
    expect(await kept("owner")).toEqual({ US: { [who.editor.id]: false } });
    await call(GET_DAILY, "GET", "editor");
    expect(await kept("owner")).toEqual({ US: { [who.editor.id]: false } });
    await choose("editor", SHOW);
    expect((await kept("owner")).US[who.editor.id]["529-plan"].worth).toBe(8577);
  });
  it("is never written by a device: not someone else's, and not by an older app that leaves it out", async () => {
    await choose("editor", SHOW);
    await choose("owner", { groups: [{ kind: "529-plan", count: "pick" }] });
    const got = await ledger();
    const { investWorth, investKinds, ...older } = got.ledger;
    for (const sent of [older, { ...older, investWorth: { US: { [who.owner.id]: { "529-plan": { year, worth: 1, invested: 1 } } } }, investKinds: {} }]) {
      const now = await ledger();
      expect((await call(PUT_LEDGER, "PUT", "owner", { ledger: sent, expectedUpdatedAt: now.updatedAt })).status).toBe(200);
      const after = (await ledger()).ledger;
      expect([after.investWorth, after.investKinds]).toEqual([investWorth, investKinds]);
    }
  });
});

describe("a Daily others see or an older app saves", () => {
  it("keeps its choices, what was put in and the cash from a save that leaves them out, and Family's figures too", async () => {
    await choose("editor", { ...SHOW, wallets: [{ id: "hush", count: "none" }] });
    const [mine, family] = [await call(GET_DAILY, "GET", "editor"), await ledger()];
    expect(mine.book.settings.invest).toHaveLength(2);
    const old = structuredClone(mine.book);
    delete old.settings.invest;
    for (const w of old.wallets) for (const key of ["start", "valuedOn", "yearCash"]) delete w[key];
    expect((await call(PUT_DAILY, "PUT", "editor", { book: old, expectedUpdatedAt: mine.updatedAt, today })).status).toBe(200);
    expect((await call(GET_DAILY, "GET", "editor")).book).toEqual(mine.book);
    const now = await ledger();
    expect([now.ledger.investWorth, now.ledger.years]).toEqual([family.ledger.investWorth, family.ledger.years]);
  });
  it("says nothing of them to people it is shared with, the Barakah admin included, and lets an editor save", async () => {
    await choose("editor", SHOW);
    await call(POST_DAILY, "POST", "editor", { on: true, private: ["hush"], today });
    const path = `daily?of=${who.editor.id}`;
    const seen = await call(GET_DAILY, "GET", "owner", null, path);
    expect(seen.status).toBe(200);
    expect(JSON.stringify([seen.book, seen.log])).not.toMatch(/yearCash|"invest":\[|Quokka|hush/);
    const next = { ...seen.book, entries: [...seen.book.entries, { id: "n", type: "expense", date: today, amount: 1, wallet: "bank", category: "groceries", note: "" }] };
    expect((await call(PUT_DAILY, "PUT", "owner", { of: who.editor.id, book: next, expectedUpdatedAt: seen.updatedAt, today })).status).toBe(200);
    const { book: kept } = await withHousehold(home, () => readDailyBook(who.editor.id));
    expect([kept.settings.invest.length, kept.wallets.find((w) => w.id === "open").yearCash]).toEqual([1, [{ year, cash: 0 }]]);
    expect((await ledger()).ledger.investWorth.US[who.editor.id]["529-plan"].worth).toBe(5500);
    // Without an open permission the admin gets nothing at all.
    expect((await lookAtDaily(home, { person: who.editor.id, today })).problem).toBeTruthy();
  });
});
