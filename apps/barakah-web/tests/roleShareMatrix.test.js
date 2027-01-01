/**
 * What each person may see and do, in 110 made-up households: one person to a hundred, every mix of roles, one country to
 * twelve, and every way to share a Daily. Each answer from the real server code is held against RIGHTS and `mayOpen` below,
 * which are written out here and use none of the app's own rules.
 */
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { GET as GET_DAILY, POST as SHARE, PUT as PUT_DAILY } from "../api/daily.js";
import { POST as INVITE } from "../api/invites.js";
import { GET as GET_LEDGER, PUT as PUT_LEDGER } from "../api/ledger.js";
import { DELETE as REMOVE, POST as SET_ROLE } from "../api/members.js";
import { createSession } from "../lib/auth.js";
import { sql, withHousehold } from "../lib/db.js";
import { createHousehold } from "../lib/households.js";
import { writeLedger } from "../lib/ledgerStore.js";
import { forgetRates } from "../lib/rates.js";
import { COUNTRIES, currencyOf } from "../src/countries.js";
import { freshBook } from "../src/daily/book.js";
import { listFor, rateIn, setListFor } from "../src/homes.js";
import { normalizeState } from "../src/model.js";
import { dice } from "./helpers/bigFamily.js";

globalThis.ownHouseholds = true;

const RIGHTS = {
  owner: { changesFamily: true, changesShared: true, countsInFamily: true, runsHousehold: true },
  editor: { changesFamily: true, changesShared: true, countsInFamily: true, runsHousehold: false },
  contributor: { changesFamily: false, changesShared: true, countsInFamily: true, runsHousehold: false },
  viewer: { changesFamily: false, changesShared: false, countsInFamily: false, runsHousehold: false },
};
/** "no", "view" or "edit": what `who` may do with the Daily of `of`. */
function mayOpen(who, of) {
  const chosen = of.shares.everyone ?? of.shares.people?.[who.id];
  if (!chosen) return "no";
  return chosen === "edit" && RIGHTS[who.role].changesShared ? "edit" : "view";
}

const HOUSEHOLDS = 110, ALL = [...COUNTRIES.keys()];
const today = new Date().toISOString().slice(0, 10), year = today.slice(0, 4), last = String(year - 1);
const WAYS = ["never", "people", "everyone view", "everyone edit", "older app", "stopped", "one view", "one edit"];

let next = 0;
const shapes = Array.from({ length: HOUSEHOLDS }, (_, n) => {
  const roll = dice(n + 31), pick = (list) => list[Math.floor(roll() * list.length)];
  const size = n === 0 ? 1 : n === HOUSEHOLDS - 1 ? 100 : n % 27 === 26 ? 12 + Math.floor(roll() * 14) : 1 + Math.floor(roll() * 9);
  // Walks the whole world, so no country is left out.
  const countries = Array.from({ length: 1 + (n % 12) }, () => ALL[next++ % ALL.length]);
  const others = [["editor", "contributor", "viewer"], ["viewer"], ["contributor"], ["editor"], ["contributor", "viewer"]][n % 5];
  return { n, roll, pick, countries, roles: ["owner", ...Array.from({ length: size - 1 }, () => pick(others))] };
});

let ip = 0;
const call = async (handler, method, who, body, path = "x") => {
  const r = await handler(new Request(`http://localhost/api/${path}`, { method, headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json", "x-real-ip": `10.${(ip >> 16) & 255}.${(ip >> 8) & 255}.${ip++ & 255}`, cookie: who.cookie }, ...(method !== "GET" && { body: JSON.stringify(body ?? {}) }) }));
  return { status: r.status, ...(await r.json()) };
};
// The limits on how often one person asks are tested elsewhere.
const calm = () => sql("delete from rate_limit_buckets");
const signIn = async (who) => { who.cookie = (await createSession(who.id)).cookie.split(";")[0]; };

/** Each check done, by name, so an empty run cannot pass. */
const done = {};
const check = (what, got, want, where) => {
  done[what] = (done[what] ?? 0) + 1;
  expect(got, `${what}: ${where}`).toEqual(want);
};

const wallet = (id, country) => ({ id, name: id, kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: currencyOf(country), country, opening: 0, inNetWorth: true, archived: false });
const spent = (id, amount, w) => ({ id, type: "expense", date: today, amount, category: "groceries", wallet: w, note: `note ${id}` });

async function build(shape) {
  const { n, pick, countries, roles } = shape;
  const id = await createHousehold({ name: `Made-up ${n}` });
  const people = [];
  for (const [i, role] of roles.entries()) {
    const who = { id: `m${n}p${i}x${Math.random().toString(36).slice(2, 12)}`, i, role, shares: {}, spent: {} };
    await sql(`insert into household_members (id, email, name, role, household_id) values ($1, $2, $3, $4, $5)`, [who.id, `${who.id}@example.test`, `Person ${i}`, role, id]);
    await signIn(who);
    people.push(who);
  }
  const blank = (y) => ({ id: y, label: y, summary: { fxRate: 80 }, fxFrozen: true, rates: Object.fromEntries(countries.map(currencyOf).filter((c) => c !== "USD" && c !== "INR").map((c) => [c, 7])) });
  await withHousehold(id, () => writeLedger({ ledger: normalizeState({ homes: countries, years: { [year]: blank(year), [last]: blank(last) } }), memberId: people[0].id }));
  const home = { ...shape, id, people };
  for (const who of people) {
    // The owner has money in every country, everyone else in one.
    const mine = who.i ? [pick(countries)] : countries;
    const book = { ...freshBook(), wallets: [...mine.map((c) => wallet(`open${c}`, c)), wallet("hidden", mine[0])] };
    book.entries = [...mine.map((c, k) => spent(`seen${k}`, 100 + who.i, `open${c}`)), spent("secret", 1000 + who.i, "hidden")];
    for (const c of mine) who.spent[c] = 100 + who.i;
    who.spent[mine[0]] += 1000 + who.i;
    check("saves their own Daily", (await call(PUT_DAILY, "PUT", who, { book, expectedUpdatedAt: null, today })).status, 200, `${n} ${who.role}`);
  }
  for (const who of people) await share(home, who, WAYS[(n + who.i) % WAYS.length]);
  return home;
}

async function share(home, who, way) {
  const others = home.people.filter((p) => p !== who), hide = home.roll() < 0.5;
  who.way = way;
  if (way === "never") return;
  const say = async (body) => check("shares their own Daily", (await call(SHARE, "POST", who, { on: true, private: hide ? ["hidden"] : [], ...body })).status, 200, `${home.n} ${way}`);
  who.hides = hide;
  who.shares = {};
  if (way === "everyone view" || way === "everyone edit") { who.shares.everyone = way.slice(9); return say({ everyone: { edit: way === "everyone edit" } }); }
  if (way === "older app") { who.shares.everyone = "edit"; return say({}); }
  if (way === "stopped") { await say({ everyone: { edit: true } }); return say({ on: false }); }
  const chosen = way === "people" ? others.filter(() => home.roll() < 0.5) : others.length ? [home.pick(others)] : [];
  if (!chosen.length) return check("choosing nobody is refused and shares nothing", (await call(SHARE, "POST", who, { on: true, private: [], people: [] })).status, 400, `${home.n} ${way}`);
  const asked = chosen.map((p) => ({ id: p.id, edit: way === "one edit" || (way === "people" && home.roll() < 0.5) }));
  // A Viewer chosen by name is only ever given "view", which stays so if their role changes later.
  who.shares.people = Object.fromEntries(chosen.map((p, k) => [p.id, asked[k].edit && RIGHTS[p.role].changesShared ? "edit" : "view"]));
  return say({ people: asked });
}

/** Everyone's list of Dailies they can open, and each Daily itself: every pair in a small household, some in a big one. */
async function checkDailies(home, when) {
  await calm();
  const { people, n } = home;
  for (const who of people) {
    const where = `${n} ${when}, ${who.role} ${who.i}`;
    const mine = await call(GET_DAILY, "GET", who, null, `daily?today=${today}`);
    const open = people.filter((of) => of !== who && mayOpen(who, of) !== "no");
    check("is told only whose Dailies are open to them", mine.others.map((p) => p.id).sort(), open.map((p) => p.id).sort(), where);
    const some = people.length <= 10 ? people : [...new Set(Array.from({ length: 4 }, () => home.pick(people)))];
    for (const of of some) if (of !== who) {
      const there = await call(GET_DAILY, "GET", who, null, `daily?today=${today}&of=${of.id}`), may = mayOpen(who, of), at = `${where} opens ${of.role} ${of.i} (${of.way})`;
      check("opens a Daily or not", there.status === 200 ? (there.of.canEdit ? "edit" : "view") : there.status === 404 ? "no" : there.status, may, at);
      if (may === "no") check("is given nothing of a closed Daily", [there.book, JSON.stringify(there).includes(`Person ${of.i}"`)], [undefined, false], at);
      else check("never sees a private wallet", [there.book.wallets.some((w) => w.id === "hidden"), JSON.stringify(there.book).includes("secret")], [!of.hides, !of.hides], at);
    }
  }
}

/** Tries to add an expense to someone else's Daily, sending what an app would, or a made-up copy when it is closed. */
async function checkChanges(home) {
  await calm();
  const pairs = home.people.flatMap((who) => home.people.filter((of) => of !== who).map((of) => [who, of]));
  const some = pairs.length <= 12 ? pairs : Array.from({ length: 12 }, () => home.pick(pairs));
  for (const [who, of] of some) {
    const may = mayOpen(who, of), at = `${home.n} ${who.role} ${who.i} changes ${of.role} ${of.i} (${of.way})`;
    const there = await call(GET_DAILY, "GET", who, null, `daily?today=${today}&of=${of.id}`);
    const own = await call(GET_DAILY, "GET", of, null, `daily?today=${today}`);
    const book = structuredClone(there.book ?? own.book), id = `by${who.i}n${ip}`, w = book.wallets.find((x) => x.id !== "hidden");
    book.entries.push(spent(id, 5, w.id));
    const saved = await call(PUT_DAILY, "PUT", who, { of: of.id, book, expectedUpdatedAt: own.updatedAt, today });
    check("changes someone else's Daily or not", saved.status, { no: 404, view: 403, edit: 200 }[may], at);
    const after = (await call(GET_DAILY, "GET", of, null, `daily?today=${today}`)).book.entries;
    check("a change is there only when it was allowed", [after.some((e) => e.id === id), after.some((e) => e.id === "secret")], [may === "edit", true], at);
    if (may === "edit") of.spent[w.country] += 5;
  }
}

const familyOf = async (home, who = home.people[0]) => call(GET_LEDGER, "GET", who);
async function checkTotals(home, when) {
  const state = normalizeState(structuredClone((await familyOf(home)).ledger));
  for (const c of home.countries) {
    const want = home.people.filter((p) => RIGHTS[p.role].countsInFamily).reduce((s, p) => s + (p.spent[c] ?? 0), 0);
    check("Family adds up the right people's Dailies", Math.round(listFor(state.years[year], c, "expense").reduce((s, x) => s + x.amount, 0)), want, `${home.n} ${when} ${c}`);
  }
}

/** One person of each role, as rights go by role. */
const oneOfEach = ({ people }) => Object.keys(RIGHTS).map((role) => people.find((p) => p.role === role)).filter(Boolean);

async function checkFamily(home) {
  await calm();
  const [owner] = home.people, country = home.countries[0], money = home.countries.map(currencyOf).find((c) => c !== "USD");
  for (const who of oneOfEach(home)) {
    const right = RIGHTS[who.role], where = `${home.n} ${who.role}`;
    const save = async (change) => {
      const was = await familyOf(home, who), ledger = structuredClone(was.ledger);
      change(ledger);
      const { status } = await call(PUT_LEDGER, "PUT", who, { ledger, expectedUpdatedAt: was.updatedAt });
      return { status, was: was.ledger, now: (await familyOf(home)).ledger };
    };
    check("sees Family", (await familyOf(home, who)).status, 200, where);
    const family = await save((l) => { const y = l.years[year]; setListFor(y, country, "fixed", [...listFor(y, country, "fixed"), { id: `rent${who.i}`, label: "Rent", amount: 9, category: "rent" }]); });
    check("changes Family or not", [family.status, listFor(family.now.years[year], country, "fixed").some((x) => x.id === `rent${who.i}`)], right.changesFamily ? [200, true] : [403, false], where);
    const zakat = await save((l) => { l.years[year].zakatAssets = [...(l.years[year].zakatAssets ?? []), { id: `gold${who.i}`, category: "cash", label: "Savings", amount: 77, currency: currencyOf(country), country }]; });
    check("changes Zakat or not", [zakat.status, (zakat.now.years[year].zakatAssets ?? []).some((a) => a.id === `gold${who.i}`)], right.changesFamily ? [200, true] : [403, false], where);
    if (money) {
      const before = rateIn((await familyOf(home)).ledger.years[last], money);
      const rate = await save((l) => { const y = l.years[last]; if (money === "INR") y.summary.fxRate = before + 3; else y.rates[money] = before + 3; y.fxFrozen = false; });
      check("changes a rate or not", [rateIn(rate.now.years[last], money), Boolean(rate.now.years[last].fxFrozen)], right.runsHousehold ? [before + 3, false] : [before, Boolean(rate.was.years[last].fxFrozen)], where);
    }
    const spare = ALL.filter((c) => !home.countries.includes(c)).slice(0, 13 - home.countries.length);
    const wide = await save((l) => { l.homes = [...home.countries, ...spare]; });
    check("a thirteenth country is refused", [wide.status, wide.now.homes.length], [right.changesFamily ? 409 : 403, home.countries.length], where);
    if (!right.runsHousehold) {
      const gone = await save((l) => { delete l.years[last]; });
      check("deletes a year or not", [gone.status, last in gone.now.years], [403, true], where);
    }
    const email = `new${home.n}x${who.i}x${Math.random().toString(36).slice(2, 8)}@example.test`;
    const invited = await call(INVITE, "POST", who, { email, role: "viewer" });
    // A household of a hundred is full, for its owner too.
    check("invites or not", invited.status, right.runsHousehold ? (home.people.length === 100 ? 409 : 201) : 403, where);
    if (!right.runsHousehold) {
      const other = home.people.find((p) => p !== who && p !== owner) ?? who;
      check("changes a role or not", [(await call(SET_ROLE, "POST", who, { id: other.id, role: other.role === "viewer" ? "editor" : "viewer" })).status, (await call(SET_ROLE, "POST", who, { id: who.id, role: "editor" })).status], [403, 403], where);
      check("removes someone or not", (await call(REMOVE, "DELETE", who, {}, `members?id=${other.id}`)).status, 403, where);
      const [row] = await sql(`select role from household_members where id = $1`, [other.id]);
      check("a refused change of role changes nothing", row?.role, other.role, where);
    }
  }
}

/** A role changes, someone stops sharing, and someone is removed, all after everything was shared. */
async function changePeople(home) {
  await calm();
  const { people, n } = home, [owner] = people;
  if (people[1]) {
    const who = people[1], role = home.pick(["editor", "contributor", "viewer"].filter((r) => r !== who.role));
    check("the owner changes a role", (await call(SET_ROLE, "POST", owner, { id: who.id, role })).status, 200, `${n}`);
    check("a changed role signs them out", (await call(GET_DAILY, "GET", who)).status, 401, `${n}`);
    who.role = role;
    await signIn(who);
  }
  if (people[2]) await share(home, people[2], "stopped");
  await checkTotals(home, "after a role changed");
  if (people[3]) {
    const gone = people[3];
    check("the owner removes someone", (await call(REMOVE, "DELETE", owner, {}, `members?id=${gone.id}`)).status, 200, `${n}`);
    check("a removed person is out", (await call(GET_DAILY, "GET", gone)).status, 401, `${n}`);
    check("a removed person's Daily is gone", (await call(GET_DAILY, "GET", owner, null, `daily?of=${gone.id}`)).status, 404, `${n}`);
    home.people = people.filter((p) => p !== gone);
  }
}

const homes = [];
beforeAll(async () => {
  forgetRates();
  vi.stubGlobal("fetch", async () => { throw new Error("no network in tests"); });
  for (const shape of shapes) { await calm(); homes.push(await build(shape)); }
}, 300_000);
afterAll(() => { vi.unstubAllGlobals(); forgetRates(); });

it("covers every country, role, way to share and size", () => {
  expect(new Set(homes.flatMap((h) => h.countries))).toEqual(new Set(ALL));
  expect(new Set(homes.map((h) => h.countries.length)).size).toBe(12);
  expect(new Set(homes.flatMap((h) => h.people.map((p) => `${p.role} ${p.way}`))).size).toBe(4 * WAYS.length);
  expect([Math.min(...homes.map((h) => h.people.length)), Math.max(...homes.map((h) => h.people.length))]).toEqual([1, 100]);
});
it("opens and closes each Daily as it was shared", async () => { for (const home of homes) await checkDailies(home, "at first"); });
it("lets only the right people change a Daily", async () => { for (const home of homes) await checkChanges(home); });
it("counts everyone's Daily in Family but a Viewer's", async () => { for (const home of homes) await checkTotals(home, "at first"); });
it("keeps Family, Zakat, rates, years and people to the roles that have them", async () => { for (const home of homes) await checkFamily(home); });
it("follows at once when a role changes, sharing stops or someone is removed", async () => {
  for (const home of homes) { await changePeople(home); await checkDailies(home, "after changes"); }
});
it("lets the owner delete a year", async () => {
  for (const home of homes) {
    const was = await familyOf(home), ledger = structuredClone(was.ledger);
    delete ledger.years[last];
    const { status } = await call(PUT_LEDGER, "PUT", home.people[0], { ledger, expectedUpdatedAt: was.updatedAt });
    check("the owner deletes a year", [status, last in (await familyOf(home)).ledger.years], [200, false], `${home.n}`);
  }
});
it("really did all of these checks", () => {
  if (process.env.SHOW_MATRIX) console.log(JSON.stringify(done, null, 1));
  expect(Object.keys(done)).toHaveLength(26);
});
