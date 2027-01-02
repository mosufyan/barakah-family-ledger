/** Each person's money in the household's Zakat, through the real routes: who may, what each person receives, and what older apps leave alone. Made-up people. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as GET_DAILY, POST as POST_DAILY, PUT as PUT_DAILY } from "../api/daily.js";
import { GET as GET_LEDGER, PUT as PUT_LEDGER } from "../api/ledger.js";
import { DELETE as REMOVE, POST as SET_ROLE } from "../api/members.js";
import { changeFamily, lookAtDaily, lookAtFamily } from "../lib/adminAccess.js";
import { createSession } from "../lib/auth.js";
import { readDailyBook } from "../lib/dailyBook.js";
import { sql, withHousehold } from "../lib/db.js";
import { giveGrant } from "../lib/grants.js";
import { createHousehold } from "../lib/households.js";
import { writeLedger } from "../lib/ledgerStore.js";
import { freshBook } from "../src/daily/book.js";
import { normalizeState } from "../src/model.js";
import { freezeZakat, zakatSheetOf } from "../src/zakatYear.js";

globalThis.ownHouseholds = true;
vi.stubGlobal("fetch", async () => { throw new Error("no network in tests"); });
const today = new Date().toISOString().slice(0, 10), year = Number(today.slice(0, 4));
const who = { owner: {}, editor: {}, contributor: {}, viewer: {}, nobody: { cookie: "" } };
const ROLES = ["owner", "editor", "contributor", "viewer"], FEEDS = ROLES.slice(0, 3);
let home, ip = 0;
const call = async (handler, method, person, body, path = "x") => {
  const r = await handler(new Request(`http://localhost/api/${path}`, { method, headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json", "x-real-ip": `10.9.${ip >> 8}.${ip++ & 255}`, cookie: who[person].cookie }, ...(method !== "GET" && { body: JSON.stringify(body ?? {}) }) }));
  return { status: r.status, ...(await r.json()) };
};
const wallet = (id, name, kind, more = {}) => ({ id, name, kind, icon: "x", color: "#3D7A9A", currency: "USD", country: "US", opening: 0, inNetWorth: true, archived: false, ...more });
const book = () => ({ ...freshBook(), wallets: [
  wallet("bank", "Zebra bank", "savings", { opening: 9000 }), wallet("hush", "Quokka savings", "savings", { opening: 777 }), wallet("ira", "Walrus pension", "retirement", { opening: 4000, start: 3000 }), wallet("car", "Ferret car loan", "debt", { opening: -6000 }),
], entries: [{ id: "e1", type: "expense", date: `${year}-01-01`, amount: 50, wallet: "bank", category: "groceries", note: "Ocelot snacks" }] });
const ledger = async (person = "owner") => { const got = await call(GET_LEDGER, "GET", person); return { ...got, state: normalizeState(got.ledger) }; };
const shared = async (person) => (await ledger(person)).ledger.zakatMoney?.[year];
const ask = (person, change, more = {}) => call(POST_DAILY, "POST", person, { zakat: { year, ...(change === undefined ? {} : { change }), ...more }, today });
const save = async (person, change) => { const got = await ledger(person); change(got.state); return call(PUT_LEDGER, "PUT", person, { ledger: got.state, expectedUpdatedAt: got.updatedAt }); };
const NAMES = /Zebra|Quokka|Walrus|Ferret|Ocelot|hush|"ira"|"car"/;

beforeEach(async () => {
  home = await createHousehold({ name: "Made-up givers" });
  for (const role of ROLES) {
    who[role] = { id: `zak${role}${Math.random().toString(36).slice(2, 10)}` };
    await sql(`insert into household_members (id, email, name, role, household_id) values ($1, $2, $3, $4, $5)`, [who[role].id, `${who[role].id}@example.test`, `Person ${role}`, role, home]);
    who[role].cookie = (await createSession(who[role].id)).cookie.split(";")[0];
  }
  await withHousehold(home, () => writeLedger({ ledger: normalizeState({ homes: ["US"], years: { [year - 1]: { id: String(year - 1) }, [year]: { id: String(year) } } }), memberId: who.owner.id }));
  for (const role of ROLES) expect((await call(PUT_DAILY, "PUT", role, { book: book(), expectedUpdatedAt: null, today })).status).toBe(200);
});

describe("who may", () => {
  it("nobody signed out, and never a Viewer, to look or to choose", async () => {
    for (const change of [undefined, { share: true }]) expect([(await ask("nobody", change)).status, (await ask("viewer", change)).status]).toEqual([401, 403]);
    expect(await shared()).toBeUndefined();
  });
  it("the owner, an Editor and a Contributor, each only for themselves", async () => {
    for (const role of FEEDS) {
      const seen = await ask(role);
      expect([seen.status, seen.zakat.share, seen.zakat.can]).toEqual([200, false, true]);
      expect((await shared()) ?? {}).not.toHaveProperty(who[role].id);
      // Naming someone else changes nothing: it is always the one signed in.
      expect(await ask(role, { share: true }, { of: who.owner.id, member: who.owner.id })).toMatchObject({ status: 200, zakat: { share: true } });
      expect(Object.keys(await shared()).sort()).toEqual(FEEDS.slice(0, FEEDS.indexOf(role) + 1).map((r) => who[r].id).sort());
    }
  });
  it("only from Barakah's own pages", async () => {
    const r = await POST_DAILY(new Request("http://localhost/api/daily", { method: "POST", headers: { origin: "https://evil.example", host: "localhost", "content-type": "application/json", cookie: who.owner.cookie }, body: JSON.stringify({ zakat: { year, change: { share: true } }, today }) }));
    expect([r.status, await shared()]).toEqual([403, undefined]);
  });
  it("someone who has no Daily yet is told so", async () => {
    const id = `zaknew${Math.random().toString(36).slice(2, 10)}`;
    await sql(`insert into household_members (id, email, name, role, household_id) values ($1, $2, $3, $4, $5)`, [id, `${id}@example.test`, "Person new", "editor", home]);
    who.newcomer = { id, cookie: (await createSession(id)).cookie.split(";")[0] };
    expect((await ask("newcomer", { share: true })).status).toBe(400);
  });
});

describe("what is asked for", () => {
  it("must make sense, and nothing is saved when it does not", async () => {
    const at = (await call(GET_DAILY, "GET", "owner")).updatedAt;
    for (const zakat of [null, [], "x", {}, { year: String(year) }, { year: 2026 }, { year: 2201 }, { year: year + 0.5 }, { year, change: null }, { year, change: [] }, { year, change: "yes" }, { year, change: 1 }]) {
      expect([zakat, (await call(POST_DAILY, "POST", "owner", { zakat, today })).status]).toEqual([zakat, 400]);
    }
    for (const change of [{}, { surprise: true }, { share: "yes" }, { share: null }, { include: null }, { include: { wallets: [], on: true } }, { include: { wallets: ["bank"], on: true } }, { include: { wallets: ["gone"], on: true } }, { include: { wallets: ["ira"] } },
      { debt: null }, { debt: { wallet: "bank", type: "loan" } }, { debt: { wallet: "car", type: "constructor" } }, { debt: { wallet: "car", type: "loan", monthly: -1 } }, { debt: { wallet: "car", type: "loan", monthly: "5" } }, { debt: { wallet: "car", type: "loan", monthly: 1e12 } }, { debt: { wallet: "car", type: "loan", all: 1 } },
      { sent: null }, { sent: { wallet: "bank", arrived: true } }, { sent: { wallet: "__proto__", arrived: true } }]) expect([change, (await ask("owner", change)).status]).toEqual([change, 400]);
    expect((await call(GET_DAILY, "GET", "owner")).updatedAt).toBe(at);
  });
});

describe("what people receive", () => {
  it("only sums for each country, the same for everyone; the accounts go to their own person", async () => {
    const mine = await ask("editor", { share: true });
    expect(JSON.stringify(mine.zakat)).toMatch(/Zebra bank/);
    for (const role of ROLES) {
      const got = await ledger(role);
      expect(got.ledger.zakatMoney[year][who.editor.id].homes.US).toMatchObject({ cash: 9727, debts: { loans: { owed: 6000, off: 0, ask: true } } });
      expect(JSON.stringify(got.ledger.zakatMoney)).not.toMatch(NAMES);
      if (role !== "editor") expect(JSON.stringify(got)).not.toMatch(NAMES);
    }
  });
  it("each choice reaches the household's sums, and a no takes all of it out", async () => {
    await ask("owner", { share: true });
    await ask("owner", { include: { wallets: ["ira"], on: true } });
    await ask("owner", { debt: { wallet: "car", type: "loan", monthly: 100 } });
    expect((await shared())[who.owner.id].homes.US).toMatchObject({ more: { retirement: { worth: 4000, put: 3000 } }, debts: { loans: { owed: 6000, off: 1200 } } });
    expect((await ask("owner", { share: false })).zakat.share).toBe(false);
    expect(await shared()).toBeUndefined();
    // What they chose is there when they come back.
    await ask("owner", { share: true });
    expect((await shared())[who.owner.id].homes.US.debts.loans.off).toBe(1200);
  });
  it("loses a wallet the moment it is private, in the years before too", async () => {
    await ask("editor", { share: true });
    expect((await shared())[who.editor.id].homes.US.cash).toBe(9727);
    await call(POST_DAILY, "POST", "editor", { private: ["hush"], today });
    expect((await shared())[who.editor.id]).toMatchObject({ part: true, homes: { US: { cash: 8950 } } });
    expect(JSON.stringify((await ask("editor")).zakat)).not.toMatch(/Quokka|777/);
  });
  it("goes when its person leaves or becomes a Viewer", async () => {
    for (const role of FEEDS) await ask(role, { share: true });
    expect((await call(REMOVE, "DELETE", "owner", {}, `members?id=${who.editor.id}`)).status).toBe(200);
    expect(Object.keys(await shared()).sort()).toEqual([who.contributor.id, who.owner.id].sort());
    await call(SET_ROLE, "POST", "owner", { id: who.contributor.id, role: "viewer" });
    expect(Object.keys(await shared())).toEqual([who.owner.id]);
    // Their old sign-in ended with the change; a new one is a Viewer's.
    expect((await ask("contributor", { share: true })).status).toBe(401);
    who.contributor.cookie = (await createSession(who.contributor.id)).cookie.split(";")[0];
    expect((await ask("contributor", { share: true })).status).toBe(403);
  });
  it("is not in a Daily that is shared, and an editor of it cannot choose for its owner", async () => {
    await ask("editor", { include: { wallets: ["ira"], on: true } });
    await call(POST_DAILY, "POST", "editor", { on: true, private: ["hush"], today });
    const seen = await call(GET_DAILY, "GET", "owner", null, `daily?of=${who.editor.id}`);
    expect([seen.status, seen.book.settings.zakat]).toEqual([200, undefined]);
    const next = { ...seen.book, settings: { ...seen.book.settings, zakat: { share: true } } };
    expect((await call(PUT_DAILY, "PUT", "owner", { of: who.editor.id, book: next, expectedUpdatedAt: seen.updatedAt, today })).status).toBe(403);
    expect(await shared()).toBeUndefined();
  });
  it("the Barakah admin sees none of it, with access or without", async () => {
    await ask("editor", { share: true });
    expect((await lookAtFamily(home, { page: "zakat", year: String(year) })).problem).toBeTruthy();
    await giveGrant(home, { memberId: who.owner.id, can: "edit", hours: 1 });
    await giveGrant(home, { memberId: who.editor.id, what: "daily", can: "view", hours: 1 });
    const family = await lookAtFamily(home, { page: "zakat", year: String(year) });
    expect(family.data.year).toBe(String(year));
    const daily = await lookAtDaily(home, { person: who.editor.id, today });
    expect(daily.data).toBeTruthy();
    expect(JSON.stringify([family, daily])).not.toMatch(/zakatMoney|"zakat":|"share":|9727/);
  });
  it("a line the admin changes leaves the sums and a weight's own price alone", async () => {
    await ask("editor", { share: true });
    const gold = { id: "ring", category: "gold", label: "Ring", amount: 900, currency: "USD", country: "US", manual: true, grams: 20, newGrams: 5, ownPrice: true, liveRatePerGram: 60, karat: "24", notes: "" };
    expect((await save("owner", (s) => { s.years[year].zakatAssets = [gold]; })).status).toBe(200);
    const before = await shared();
    await giveGrant(home, { memberId: who.owner.id, can: "edit", hours: 1 });
    const { data } = await lookAtFamily(home, { page: "zakat", year: String(year) });
    const [line] = data.lines;
    expect((await changeFamily(home, { page: "zakat", action: "change", year: String(year), updatedAt: data.updatedAt, line: { id: line.id, category: "gold", label: "Ring", amount: 900, currency: "USD", notes: "Kept safe" } })).problem).toBeUndefined();
    const now = await ledger();
    expect(now.state.years[year].zakatAssets[0]).toMatchObject({ grams: 20, newGrams: 5, ownPrice: true, notes: "Kept safe" });
    expect(now.ledger.zakatMoney[year]).toEqual(before);
  });
});

describe("what a device sends", () => {
  it("never writes anyone's sums, whoever sends it", async () => {
    await ask("editor", { share: true });
    const was = await shared();
    for (const role of ["owner", "editor"]) for (const zakatMoney of [undefined, {}, { [year]: { [who.owner.id]: { ...was[who.editor.id], homes: { US: { cash: 1 } } } } }]) {
      expect((await save(role, (s) => { s.zakatMoney = zakatMoney; })).status).toBe(200);
      expect(await shared()).toEqual(was);
    }
    for (const role of ["contributor", "viewer"]) expect((await save(role, () => {})).status).toBe(403);
  });
  it("from before these choices keeps them: a person's own, and the household's", async () => {
    await ask("editor", { share: true });
    await ask("editor", { include: { wallets: ["ira"], on: true } });
    const [mine, was] = [await call(GET_DAILY, "GET", "editor"), await shared()];
    const old = structuredClone(mine.book);
    delete old.settings.zakat;
    expect((await call(PUT_DAILY, "PUT", "editor", { book: old, expectedUpdatedAt: mine.updatedAt, today })).status).toBe(200);
    expect([(await call(GET_DAILY, "GET", "editor")).book.settings.zakat, await shared()]).toEqual([{ share: true, include: ["ira"] }, was]);
    await save("editor", (s) => { s.years[year].zakatRules = { ...s.years[year].zakatRules, nisab: "gold", newMoney: "count", investBy: "worth" }; });
    await save("owner", (s) => { delete s.years[year].zakatRules.newMoney; delete s.years[year].zakatRules.investBy; });
    expect((await ledger()).state.years[year].zakatRules).toMatchObject({ newMoney: "count", investBy: "worth" });
    await save("owner", (s) => { s.years[year].zakatRules.newMoney = "out"; });
    expect((await ledger()).state.years[year].zakatRules.newMoney).toBe("out");
  });
  it("whether new money counts is for the owner and Editors alone, and not for an app from elsewhere", async () => {
    for (const role of ["contributor", "viewer"]) expect((await save(role, (s) => { s.years[year].zakatRules = { newMoney: "count" }; })).status).toBe(403);
    await save("editor", (s) => { s.years[year].zakatRules = { nisab: "gold", newMoney: "sometimes" }; });
    expect((await ledger()).state.years[year].zakatRules.newMoney).toBeUndefined();
  });
});

describe("a frozen year", () => {
  it.each(["out", "count"])("has the same figures on the server as on the device when new money is %s, and nothing moves it", async (newMoney) => {
    await ask("owner", { share: true });
    await ask("editor", { share: true });
    await save("owner", (s) => { s.years[year].zakatRules = { newMoney }; s.years[year].zakatAssets = [{ id: "ring", category: "gold", label: "Ring", amount: 900, currency: "USD", country: "US", manual: true, grams: 20, newGrams: 5, liveRatePerGram: 60, karat: "24", notes: "" }]; });
    // An Editor cannot freeze.
    await save("editor", (s) => { expect(freezeZakat(s, String(year), { today })).toBe(""); });
    expect((await ledger()).state.years[year].zakatFrozen).toBeFalsy();
    let device;
    await save("owner", (s) => { expect(freezeZakat(s, String(year), { today })).toBe(""); device = zakatSheetOf(s, String(year)); });
    const figures = (x) => [x.total, x.due, x.own, x.savings.off, x.savings.fresh];
    const frozen = async () => zakatSheetOf((await ledger()).state, String(year));
    expect(figures(await frozen())).toEqual(figures(device));
    // The copy outlives people, so it does not say whose sums are whose.
    expect(JSON.stringify((await ledger()).ledger.years[year].zakatFrozen.people)).not.toMatch(/zak(?:owner|editor)/);
    expect((await ask("editor", { share: false })).status).toBe(409);
    expect((await ask("editor")).status).toBe(200);
    await call(REMOVE, "DELETE", "owner", {}, `members?id=${who.editor.id}`);
    await save("owner", (s) => { s.years[year].zakatRules = { newMoney: newMoney === "out" ? "count" : "out" }; });
    expect(figures(await frozen())).toEqual(figures(device));
  });
  it("keeps the choices of someone whose Daily changes later in Daily alone", async () => {
    await ask("owner", { share: true });
    await save("owner", (s) => freezeZakat(s, String(year), { today }));
    const { book: kept } = await withHousehold(home, () => readDailyBook(who.owner.id));
    expect((await ask("owner", { include: { wallets: ["ira"], on: true } })).status).toBe(409);
    expect((await withHousehold(home, () => readDailyBook(who.owner.id))).book).toEqual(kept);
  });
});
