/**
 * Made-up households of every shape, saved through the real server code: one person to a hundred, one country to
 * twelve, every role, frozen years and years that follow today, and money kept in another country's currency.
 * `BIG=1` runs all hundred; otherwise every eighth one runs, with each country still used at least once.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GET, PUT } from "../api/daily.js";
import { GET as GET_LEDGER, PUT as PUT_LEDGER } from "../api/ledger.js";
import { createInvite, createSession, whenFull } from "../lib/auth.js";
import { sql, withHousehold } from "../lib/db.js";
import { createHousehold } from "../lib/households.js";
import { writeLedger } from "../lib/ledgerStore.js";
import { forgetRates } from "../lib/rates.js";
import { COUNTRIES, MONEY, currencyOf, digitsOf } from "../src/countries.js";
import { dailySums, freshBook } from "../src/daily/book.js";
import { fixedRates, homesOf, listFor, rateFor } from "../src/homes.js";
import { LIMITS } from "../src/limits.js";
import { normalizeState } from "../src/model.js";
import { dice } from "./helpers/bigFamily.js";

globalThis.ownHouseholds = true;
const ALL = [...COUNTRIES.keys()];
const YEARS = ["2024", "2025", "2026"];
/** Each year's own rate for a currency; today's is far from all of them, so a wrong year shows at once. */
const FACTOR = { 2024: 0.8, 2025: 1.1, 2026: 1.3 };
const about = (code) => MONEY.get(code).about;
const rateOf = (code, y) => (code === "USD" ? 1 : Number((about(code) * FACTOR[y]).toPrecision(6)));
const today = "2026-12-30";
/** Half of the smallest coin a country has, and a hair. */
const coin = (country) => 0.51 * 10 ** -digitsOf(currencyOf(country));

const whole = process.env.BIG === "1";
const combos = Array.from({ length: 100 }, (_, n) => {
  const roll = dice(n + 7);
  const size = n === 99 ? 100 : n % 10 === 9 ? 20 + Math.floor(roll() * 60) : 1 + Math.floor(roll() * 19);
  const wide = [1, 2, 3, 5, 8, 12][n % 6];
  // Walks the whole world, so no country is left out.
  const countries = Array.from({ length: wide }, (_, i) => ALL[(n * 12 + i) % ALL.length]);
  const roles = Array.from({ length: size }, (_, i) => (i === 0 ? "owner" : ["editor", "viewer", "contributor"][Math.floor(roll() * 3)]));
  return { n, countries, roles, frozen: { 2024: true, 2025: n % 2 === 0, 2026: n % 3 === 0 } };
}).filter(({ n }) => whole || n % 8 === 3);

function bookFor(n, person, countries) {
  const roll = dice(n * 131 + person + 1), book = freshBook();
  const mine = person % 4 === 3 ? countries.slice(0, 1) : countries;
  const wallet = (id, currency, country) => ({ id, name: id, kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency, country, opening: 0, inNetWorth: true, archived: false });
  book.wallets = mine.map((c) => wallet(`w${c}`, currencyOf(c), c));
  // Dollars kept in another country, which have to be turned into its own money.
  if (person % 3 === 0) book.wallets.push(wallet("cross", "USD", mine.at(-1)));
  const spend = ["groceries", "rent", "travel", "zakat", "qurbani", "sadaqah"];
  let k = 0;
  // Some people have written nothing yet.
  if (person % 11 !== 10) for (const y of YEARS) for (const w of book.wallets) for (const m of ["02", "09"]) {
    const size = about(w.currency);
    const add = (type, category, most) => book.entries.push({ id: `e${k++}`, type, date: `${y}-${m}-1${k % 9}`, amount: Math.round((roll() * most + 1) * size * 100) / 100, category, wallet: w.id, note: `Qzprivate${n}` });
    add("income", "salary", 900);
    add("expense", spend[Math.floor(roll() * spend.length)], 200);
  }
  return book;
}

async function build({ n, countries, roles, frozen }) {
  const id = await createHousehold({ name: `Made-up ${n}` });
  const people = [];
  for (const [i, role] of roles.entries()) {
    const member = `b${n}p${i}x${Math.random().toString(36).slice(2, 12)}`;
    await sql(`insert into household_members (id, email, name, role, household_id) values ($1, $2, $3, $4, $5)`, [member, `${member}@example.test`, `Person ${i}`, role, id]);
    people.push({ id: member, role, i, book: bookFor(n, i, countries), cookie: (await createSession(member)).cookie.split(";")[0] });
  }
  const codes = [...new Set(countries.map(currencyOf))].filter((c) => c !== "USD" && c !== "INR");
  const years = Object.fromEntries(YEARS.map((y) => [y, {
    id: y, label: y, summary: { fxRate: rateOf("INR", y) }, fxFrozen: frozen[y], rates: Object.fromEntries(codes.map((c) => [c, rateOf(c, y)])),
  }]));
  await withHousehold(id, () => writeLedger({ ledger: normalizeState({ homes: countries, years }), memberId: people[0].id }));
  return { id, n, countries, people, frozen };
}

const headers = (who) => ({ origin: "http://localhost", host: "localhost", cookie: who.cookie, "x-real-ip": `10.${who.i}.7.9`, "content-type": "application/json" });
const call = async (handler, path, who, body) => {
  const r = await handler(new Request(`http://localhost/api/${path}`, { method: body ? "PUT" : "GET", headers: headers(who), ...(body && { body: JSON.stringify(body) }) }));
  return { status: r.status, ...(await r.json()) };
};
const ledgerOf = async (home) => call(GET_LEDGER, "ledger", home.people[0]);
const feeds = (who) => ["owner", "editor", "contributor"].includes(who.role);

/** What Family should hold, added up from the entries alone with that year's own rates. */
function wanted(home, people = home.people.filter(feeds)) {
  const out = {};
  for (const { book } of people) for (const e of book.entries) {
    const w = book.wallets.find((x) => x.id === e.wallet), y = e.date.slice(0, 4);
    const key = `${y} ${w.country} ${e.type}`;
    out[key] = (out[key] ?? 0) + (e.amount / rateOf(w.currency, y)) * rateOf(currencyOf(w.country), y);
  }
  return out;
}
function expectTotals(ledger, want, label) {
  const state = normalizeState(structuredClone(ledger));
  for (const y of YEARS) for (const c of homesOf(state)) for (const type of ["income", "expense"]) {
    const list = listFor(state.years[y], c, type), got = list.reduce((s, x) => s + x.amount, 0), should = want[`${y} ${c} ${type}`] ?? 0;
    // Each line is rounded on its own, to the smallest coin its money has: a cent, or a whole yen.
    expect(Math.abs(got - should), `${label}: ${y} ${c} ${type} has ${got}, should be ${should}`).toBeLessThan(coin(c) * (list.length + 1) + Math.abs(should) * 1e-9);
  }
  return state;
}

const homes = [];
beforeAll(async () => {
  forgetRates();
  vi.stubGlobal("fetch", async (url) => {
    if (String(url).includes("er-api")) return Response.json({ rates: Object.fromEntries([...MONEY.keys()].map((c) => [c, c === "USD" ? 1 : about(c) * 3])) });
    return new Response("", { status: 503 });
  });
  for (const combo of combos) homes.push(await build(combo));
}, 600_000);
afterAll(() => { vi.unstubAllGlobals(); forgetRates(); });

describe(`${combos.length} made-up households`, () => {
  it("adds every owner's, editor's and contributor's Daily to their own Family, with everybody saving at once", async () => {
    const saves = await Promise.all(homes.flatMap((home) => home.people.map((who) => call(PUT, "daily", who, { book: who.book, expectedUpdatedAt: null, today }))));
    expect(saves.filter((r) => r.status !== 200)).toEqual([]);
    expect(saves.filter((r) => r.familyNote).map((r) => r.familyNote)).toEqual([]);
    for (const home of homes) {
      const { ledger } = await ledgerOf(home);
      expectTotals(ledger, wanted(home), `household ${home.n}`);
      const text = JSON.stringify(ledger);
      expect(text).not.toContain("Qzprivate");
      const mine = new Set(home.people.filter(feeds).map((p) => p.id.replace(/[^A-Za-z0-9]/g, "").slice(0, 12)));
      for (const [, who] of text.matchAll(/"daily-([A-Za-z0-9]+)-/g)) expect(mine.has(who), `household ${home.n} holds a line of ${who}`).toBe(true);
    }
  }, 1_800_000);

  it("shows the same yearly totals in Daily as in Family, with the year's own rate and never today's", async () => {
    for (const home of homes) {
      const { ledger } = await ledgerOf(home);
      const state = normalizeState(structuredClone(ledger));
      for (const y of YEARS) for (const c of home.countries) expect(rateFor(state.years[y], c)).toBeCloseTo(rateOf(currencyOf(c), y), 6);
      for (const who of home.people.filter(feeds).slice(0, 4)) {
        const live = Object.fromEntries([...MONEY.keys()].map((c) => [c, c === "USD" ? 1 : about(c) * 3]));
        const sums = dailySums(who.book, { ...live, months: {}, years: fixedRates(state, 2026) }, today);
        const want = wanted(home, [who]);
        for (const y of YEARS) for (const c of new Set(who.book.wallets.map((w) => w.country))) for (const type of ["income", "expense"]) {
          const got = sums.sendLines(type, c, Number(y)).reduce((s, x) => s + x.amount, 0), should = want[`${y} ${c} ${type}`] ?? 0;
          expect(Math.abs(got - should)).toBeLessThan(coin(c) * 40 + Math.abs(should) * 1e-9);
        }
      }
    }
  }, 600_000);

  it("lets only the owner set, freeze or free a rate, or delete a year; and follows a rate the owner changes", async () => {
    for (const home of homes) {
      const [owner] = home.people, editor = home.people.find((p) => p.role === "editor"), viewer = home.people.find((p) => p.role === "viewer");
      const change = (ledger) => {
        const next = structuredClone(ledger);
        next.years["2024"].summary.fxRate = 12.5;
        next.years["2024"].fxFrozen = false;
        for (const code of Object.keys(next.years["2024"].rates ?? {})) next.years["2024"].rates[code] *= 2;
        return next;
      };
      const was = await ledgerOf(home);
      if (viewer) expect((await call(PUT_LEDGER, "ledger", viewer, { ledger: change(was.ledger), expectedUpdatedAt: was.updatedAt })).status).toBe(403);
      if (editor) {
        expect((await call(PUT_LEDGER, "ledger", editor, { ledger: change(was.ledger), expectedUpdatedAt: was.updatedAt })).status).toBe(200);
        const now = await ledgerOf(home);
        for (const y of YEARS) expect([now.ledger.years[y].summary.fxRate, now.ledger.years[y].rates, Boolean(now.ledger.years[y].fxFrozen)]).toEqual([was.ledger.years[y].summary.fxRate, was.ledger.years[y].rates, Boolean(was.ledger.years[y].fxFrozen)]);
        const less = structuredClone(now.ledger);
        delete less.years["2024"];
        expect((await call(PUT_LEDGER, "ledger", editor, { ledger: less, expectedUpdatedAt: now.updatedAt })).status).toBe(403);
        // A year they add starts with the usual rate and is not frozen.
        const more = structuredClone(now.ledger);
        more.years["2023"] = { ...structuredClone(more.years["2024"]), id: "2023", label: "2023", summary: { fxRate: 1 }, rates: {}, fxFrozen: true };
        expect((await call(PUT_LEDGER, "ledger", editor, { ledger: more, expectedUpdatedAt: now.updatedAt })).status).toBe(200);
        const added = (await ledgerOf(home)).ledger.years["2023"];
        expect(added.summary.fxRate).toBeGreaterThan(50);
        expect(Boolean(added.fxFrozen)).toBe(false);
      }
      const now = await ledgerOf(home);
      expect((await call(PUT_LEDGER, "ledger", owner, { ledger: change(now.ledger), expectedUpdatedAt: now.updatedAt })).status).toBe(200);
      const after = (await ledgerOf(home)).ledger.years["2024"];
      expect(after.summary.fxRate).toBe(12.5);
      expect(Boolean(after.fxFrozen)).toBe(false);
    }
  }, 900_000);

  it("takes a person's old totals out when their entries go, and nobody else's", async () => {
    for (const home of homes) {
      const who = home.people.findLast(feeds);
      const had = await call(GET, `daily?today=${today}`, who);
      who.book = { ...who.book, entries: who.book.entries.filter((e) => !e.date.startsWith("2026")) };
      expect((await call(PUT, "daily", who, { book: who.book, expectedUpdatedAt: had.updatedAt, today })).status).toBe(200);
      const { ledger } = await ledgerOf(home);
      const want = wanted(home), state = normalizeState(structuredClone(ledger));
      for (const c of home.countries) for (const type of ["income", "expense"]) {
        const list = listFor(state.years["2026"], c, type), should = want[`2026 ${c} ${type}`] ?? 0;
        expect(Math.abs(list.reduce((s, x) => s + x.amount, 0) - should)).toBeLessThan(coin(c) * (list.length + 1) + should * 1e-9);
      }
    }
  }, 600_000);
});

describe("the most a household can have", () => {
  it("leaves a thirteenth country out with a message, and keeps the twelve", async () => {
    const twelve = ["US", "IN", "GB", "AE", "CA", "KE", "JP", "BR", "ZA", "TR", "SA", "PK"];
    const home = await build({ n: 500, countries: twelve, roles: ["owner", "editor"], frozen: {} });
    const [owner, editor] = home.people;
    expect((await call(PUT, "daily", owner, { book: owner.book, expectedUpdatedAt: null, today })).familyNote).toBeUndefined();
    editor.book = bookFor(500, 1, ["US", "NG"]);
    const saved = await call(PUT, "daily", editor, { book: editor.book, expectedUpdatedAt: null, today });
    expect(saved.status).toBe(200);
    expect(saved.familyNote).toContain("Nigeria");
    const now = await ledgerOf(home);
    const want = Object.fromEntries(Object.entries(wanted(home)).filter(([key]) => !key.includes(" NG ")));
    const state = expectTotals(now.ledger, want, "twelve");
    expect(homesOf(state)).toHaveLength(12);
    const more = { ...structuredClone(now.ledger), homes: [...twelve, "NG"] };
    expect((await call(PUT_LEDGER, "ledger", owner, { ledger: more, expectedUpdatedAt: now.updatedAt })).status).toBe(409);
  }, 60_000);

  it("holds a hundred people, open invites with them, and refuses the next", async () => {
    const home = await build({ n: 501, countries: ["US"], roles: ["owner", ...Array.from({ length: LIMITS.people - 2 }, () => "viewer")], frozen: {} });
    const invite = (email) => withHousehold(home.id, () => createInvite({ email, role: "viewer", name: "", invitedBy: home.people[0].id }).catch(whenFull));
    expect((await invite("last@example.test")).token).toBeTruthy();
    expect((await invite("one-more@example.test")).full).toContain("100 people");
    // Sending the same person's invite again takes no more room.
    expect((await invite("last@example.test")).token).toBeTruthy();
  }, 120_000);
});
