/** Ways around the roles and grants that a security review found. Each one must stay closed. */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { GET as familyGet, POST as familyPost } from "../api/console/family.js";
import { GET as dailyGet, POST as shareDaily, PUT as dailyPut } from "../api/daily.js";
import { GET as ledgerGet, PUT as ledgerPut } from "../api/ledger.js";
import { createAppSession } from "../lib/appOwner.js";
import { readDailyBook, writeDailyBook } from "../lib/dailyBook.js";
import { sql, withHousehold } from "../lib/db.js";
import { giveGrant, liveGrants } from "../lib/grants.js";
import { runDueHandovers, startHandover } from "../lib/handover.js";
import { readLedgerRow, writeLedger } from "../lib/ledgerStore.js";
import { firstRates, keepRates } from "../lib/yearRates.js";
import { MONEY } from "../src/countries.js";
import { ratesOf } from "../src/figures.js";
import { normalizeState } from "../src/model.js";
import { makeTwoHouseholds, madeUpDaily } from "./helpers/households.js";

// These tests choose their household themselves.
globalThis.ownHouseholds = true;
vi.stubGlobal("fetch", async (url) => {
  if (String(url).includes("er-api")) return Response.json({ rates: Object.fromEntries([...MONEY.values()].map((m) => [m.code, m.about])) });
  throw new Error("no network in tests");
});

const ORIGIN = "http://localhost";
const today = new Date().toISOString().slice(0, 10);
const TWELVE = ["US", "IN", "GB", "AE", "CA", "AU", "DE", "JP", "CN", "BR", "CH", "SG"];
let a;
let b;
let app;
const send = async (handler, path, cookie, method = "GET", body) => {
  const res = await handler(new Request(`${ORIGIN}${path}`, { method, headers: { "content-type": "application/json", origin: ORIGIN, cookie }, ...(body ? { body: JSON.stringify(body) } : {}) }));
  return { status: res.status, ...(await res.json()) };
};
const frozen = () => ({ summary: { fxRate: 77.77 }, fxFrozen: true, usaItems: [{ id: "x1", label: "Rent", amount: 5, category: "rent" }] });
const keep = (home, ledger) => withHousehold(home.id, () => writeLedger({ ledger: normalizeState(ledger), memberId: home.people.owner }));

beforeAll(async () => {
  ({ a, b } = await makeTwoHouseholds());
  await sql(`insert into app_owners (id, email, password_hash, totp_secret) values (1, 'app@example.test', 'x', 'x') on conflict do nothing`);
  app = (await createAppSession()).cookie.split(";")[0];
}, 120_000);

describe("grants", () => {
  it("opens nothing on a server from before people could choose", async () => {
    // What that server asked: any grant with an end still to come.
    const asBefore = () => withHousehold(a.id, () => sql(`select id from household_grants where household_id = $1 and revoked_at is null and expires_at > now()`, [a.id]));
    await giveGrant(a.id, { memberId: a.people.viewer, what: "daily", can: "view", hours: 24 });
    await giveGrant(a.id, { memberId: a.people.owner, can: "edit", hours: 168 });
    expect(await liveGrants(a.id)).toHaveLength(2);
    expect(await asBefore()).toEqual([]);
    // The yearly totals, which that server did offer, still open there.
    await giveGrant(a.id, { memberId: a.people.owner, can: "totals", hours: 24 });
    expect(await asBefore()).toHaveLength(1);
  });

  it("does not come back when the household returns to an earlier owner", async () => {
    const past = new Date(Date.now() - 9 * 864e5);
    await giveGrant(b.id, { memberId: b.people.owner, can: "view" });
    expect(await liveGrants(b.id)).toHaveLength(1);
    for (const [from, to] of [["owner", "editor"], ["editor", "owner"]]) {
      await startHandover(b.id, { fromMember: b.people[from], toMember: b.people[to], now: past });
      await runDueHandovers();
      expect(await liveGrants(b.id)).toEqual([]);
    }
  });

  it("never tells the console whose Daily a Family line came from, and still lets it change a line", async () => {
    const line = { id: `daily-${a.people.contributor.slice(0, 12)}-USexpense-2026-12-health`, label: "Health", amount: 7, category: "medical" };
    await keep(a, { homes: ["US", "IN"], years: { 2026: { ...frozen(), usaItems: [line, { id: "typed-1", label: "Rent", amount: 5, category: "rent" }] } } });
    await giveGrant(a.id, { memberId: a.people.owner, can: "edit", hours: 1 });
    const seen = await send(familyGet, `/api/console/family?household=${a.id}&page=family&year=2026`, app);
    expect(seen.status).toBe(200);
    expect(JSON.stringify(seen)).not.toMatch(new RegExp(`daily-|typed-1|${a.people.contributor.slice(0, 12)}`));
    const list = seen.lists.find((l) => l.kind && l.lines.some((x) => x.label === "Rent"));
    const rent = list.lines.find((x) => x.label === "Rent");
    const change = (id) => send(familyPost, "/api/console/family", app, "POST", { household: a.id, page: "family", year: "2026", kind: list.kind, action: "change", updatedAt: seen.updatedAt, line: { id, label: "Rent", amount: 6, category: rent.category } });
    expect((await change("typed-1")).status).toBe(404);
    expect((await change(rent.id)).status).toBe(200);
    const saved = await withHousehold(a.id, async () => (await readLedgerRow()).payload);
    expect(saved.years["2026"].usaItems.find((x) => x.id === "typed-1").amount).toBe(6);
  });
});

describe("the year's rate and lines", () => {
  it.each(["editor", "owner"])("refuses a year that is no year, sent by the %s", async (role) => {
    await keep(b, { homes: ["US", "IN"], years: { 2024: frozen(), 2026: frozen() } });
    const cookie = await b.cookie(role);
    const now = await send(ledgerGet, "/api/ledger", cookie);
    for (const bad of ["x", "", 5, true, false, null, [], {}]) {
      const said = await send(ledgerPut, "/api/ledger", cookie, "PUT", { ledger: { ...now.ledger, years: { ...now.ledger.years, 2024: bad } }, expectedUpdatedAt: now.updatedAt });
      expect(said.status, JSON.stringify(bad)).toBe(400);
    }
    const { years } = await withHousehold(b.id, async () => (await readLedgerRow()).payload);
    expect(years["2024"]).toMatchObject({ fxFrozen: true, summary: { fxRate: 77.77 } });
    expect(years["2024"].usaItems).toHaveLength(1);
  });

  it("shows today's rate in a past year as only close, until the Owner types one", async () => {
    const before = normalizeState({ homes: ["US", "PK", "DE"], years: { 2015: { summary: { fxRate: 66 } } } });
    const { ledger } = await firstRates(before, async () => ({ rates: { PKR: 281.5, EUR: 0.93 }, own: ["EUR"] }));
    const typed = (state) => Object.fromEntries(ratesOf(state, state.years["2015"]).map((r) => [r.currency, r.typed]));
    const kept = normalizeState(ledger);
    expect(typed(kept)).toMatchObject({ PKR: false, EUR: true });
    // Nobody but the Owner can make it look settled.
    const forged = keepRates(kept, { ...kept, years: { 2015: { ...kept.years["2015"], rateGuess: undefined, rates: { PKR: 1, EUR: 1 } } } });
    expect(typed(normalizeState(forged))).toMatchObject({ PKR: false, EUR: true });
    kept.years["2015"].rates.PKR = 104.2;
    expect(typed(kept).PKR).toBe(true);
  });
});

it("never tells someone who edits a Daily about a private wallet's country", async () => {
  await keep(a, { homes: TWELVE, years: { [today.slice(0, 4)]: { summary: { fxRate: 90 } } } });
  const book = madeUpDaily("Open");
  const [open] = book.wallets;
  book.wallets.push({ ...open, id: "kept-back", name: "Kept back", currency: "PKR", country: "PK" });
  open.country = "US";
  book.entries.push({ ...book.entries[0], id: "kept-1", wallet: "kept-back", date: today, amount: 3000 });
  await withHousehold(a.id, async () => writeDailyBook({ memberId: a.people.owner, book, baseUpdatedAt: (await readDailyBook(a.people.owner)).updatedAt }));
  const shared = await send(shareDaily, "/api/daily", await a.cookie("owner"), "POST", { on: true, private: ["kept-back"], everyone: null, people: [{ id: a.people.contributor, edit: true }] });
  expect(shared.status).toBe(200);
  const cookie = await a.cookie("contributor");
  const seen = await send(dailyGet, `/api/daily?of=${a.people.owner}&today=${today}`, cookie);
  seen.book.entries[0].amount = 12;
  const saved = await send(dailyPut, "/api/daily", cookie, "PUT", { of: a.people.owner, book: seen.book, expectedUpdatedAt: seen.updatedAt, today });
  expect(saved.status).toBe(200);
  expect(JSON.stringify([seen, saved])).not.toMatch(/Pakistan|PKR|"PK"|[Kk]ept.(?:back|1)|3000/);
  // Its own person is told.
  expect((await send(dailyGet, `/api/daily?today=${today}`, await a.cookie("owner"))).familyNote).toContain("Pakistan");
});
