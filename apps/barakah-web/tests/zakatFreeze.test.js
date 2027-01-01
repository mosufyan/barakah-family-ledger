import { beforeAll, describe, expect, it } from "vitest";
import { GET, PUT } from "../api/ledger.js";
import { changeFamily } from "../lib/adminAccess.js";
import { applyWriteIntent } from "../lib/assistant/ledgerWrite.js";
import { ledgerZakatDue } from "../lib/assistant/ledgerTools.js";
import { createSession, newId } from "../lib/auth.js";
import { sql, withHousehold } from "../lib/db.js";
import { giveGrant } from "../lib/grants.js";
import { createHousehold } from "../lib/households.js";
import { readLedgerRow, writeLedger } from "../lib/ledgerStore.js";
import { bundleIosCore } from "../scripts/build-ios-core.mjs";
import { mergeLedger } from "../src/ledgerMerge.js";
import { normalizeState } from "../src/model.js";
import { lastToLastPriorYearIds, resolveZakatPriorYearIds, resolveZakatSheet } from "../src/zakat.js";
import { copyFromLastYear, copyOffer, freezeAsk, freezeZakat, frozenSaid, keepZakat, letFrozenGo, makeZakatCopy, normalizeZakatFrozen, zakatPaymentLines, zakatPayments, zakatSheetOf, zakatYearsNote, zakatYearsToSave } from "../src/zakatYear.js";

globalThis.ownHouseholds = true;
const line = (id, category, amount, more = {}) => ({ id, label: category, category, amount, ...more });
const typed = (id, category, amount, currency = "USD", more = {}) => ({ id, category, label: category, amount, currency, country: currency === "INR" ? "IN" : "US", manual: true, ...more });
/** Made-up books: three years, four countries, with a 0-digit and a 3-digit currency. */
const books = (change = () => {}) => {
  const year = (id, rate, more = {}) => ({
    id, label: id, summary: { fxRate: rate }, rates: { JPY: 150, KWD: 0.307 },
    usaIncome: [line(`i${id}`, "salary", 50000)], usaItems: [line(`e${id}`, "groceries", 20000)], usaInvestItems: [line(`v${id}`, "stocks", 6000), line(`o${id}`, "529-plan", 1000)],
    income: [line(`r${id}`, "salary", 900000)], indiaInvestItems: [line(`m${id}`, "mutual-funds", 90000)], items: [],
    more: { JP: { income: [line(`j${id}`, "salary", 1500001)], expense: [], invest: [line(`k${id}`, "stocks", 300000)], fixed: [] }, KW: { income: [line(`w${id}`, "salary", 1000.125)], expense: [], invest: [], fixed: [] } }, ...more,
  });
  const raw = { homes: ["US", "IN", "JP", "KW"], activeYear: "2026", years: {
    2024: year("2024", 84), 2025: year("2025", 88, { zakatAssets: [typed("g1", "gold", 1500, "USD", { grams: 20, karat: "22", liveRatePerGram: 75 }), typed("s1", "silver", 9000, "INR"), typed("l1", "loans-given", 400)] }),
    2026: year("2026", 90, { zakatAssets: [typed("a1", "stocks", 5000), typed("d1", "debt-cards", 700)], zakatRules: { nisab: "silver", pricePerGram: 0.9, pricedOn: "2026-03-01" }, items: [line("z1", "zakat", 41500)], usaItems: [line("z2", "zakat", 500)] }),
  } };
  change(raw);
  return normalizeState(raw);
};
const CODES = ["USD", "INR", "JPY", "KWD"];
const all = (state, id = "2026") => JSON.stringify(CODES.map((c) => { const { frozen: _f, ...s } = zakatSheetOf(state, id, c); return s; }));
const froze = (state, id = "2026", more = {}) => { expect(freezeZakat(state, id, { today: "2026-12-31", ...more })).toBe(""); return state; };

describe("a frozen year", () => {
  it("shows the same figures as before in every currency, and is the same after being saved and read", () => {
    const state = books();
    const before = CODES.map((c) => zakatSheetOf(state, "2026", c));
    froze(state);
    const kept = normalizeState(JSON.parse(JSON.stringify(state)));
    expect(kept.years[2026].zakatFrozen).toEqual(state.years[2026].zakatFrozen);
    for (const [i, c] of CODES.entries()) {
      const now = zakatSheetOf(kept, "2026", c);
      for (const key of Object.keys(before[i]).filter((k) => !["rows", "frozen", "investMissing"].includes(k))) expect([c, key, now[key]]).toEqual([c, key, before[i][key]]);
      expect(now.rows.map((r) => [r.category, r.amount, r.counted, r.counts, r.rule])).toEqual(before[i].rows.filter((r) => now.rows.some((x) => x.category === r.category && x.id === r.id)).map((r) => [r.category, r.amount, r.counted, r.counts, r.rule]));
      expect(now.rows.filter((r) => r.amountUsd).length).toBe(before[i].rows.filter((r) => r.amountUsd).length);
    }
  });
  it("stays through Daily, rates, the price, earlier years and a deleted one, and says what moved", () => {
    const state = froze(books());
    const then = all(state);
    expect(frozenSaid(state, "2026", "USD").changed).toBe(false);
    state.years[2025].usaIncome[0].amount = 90000;
    state.years[2026].summary.fxRate = 99;
    state.years[2026].rates.JPY = 120;
    state.years[2026].zakatRules.pricePerGram = 5;
    state.years[2026].usaItems[0].amount = 900;
    delete state.years[2024];
    expect(all(state)).toBe(then);
    const said = frozenSaid(state, "2026", "USD");
    expect(said.changed).toBe(true);
    expect(said.changes.map((x) => x.label)).toEqual(expect.arrayContaining(["Cash (savings account)", "Least amount (nisab)", "Due", "Given"]));
    state.years[2026].zakatFrozen = null;
    expect(all(state)).not.toBe(then);
    froze(state);
    expect(frozenSaid(state, "2026", "USD").changed).toBe(false);
  });
  it("answers in dollars for money it was not frozen with", () => {
    const state = froze(books((raw) => { raw.homes = ["US"]; for (const y of Object.values(raw.years)) Object.assign(y, { more: {}, income: [], indiaInvestItems: [], items: [] }); }));
    expect(zakatSheetOf(state, "2026", "AED").displayCurrency).toBe("USD");
  });
  it("counts as fully given only when asked, and keeps what was due and given", () => {
    const [plain, settled] = [froze(books()), froze(books(), "2026", { settled: true })].map((s) => zakatSheetOf(s, "2026", "USD"));
    expect(plain.leftUsd).toBeGreaterThan(0);
    expect([settled.left, settled.leftUsd]).toEqual([0, 0]);
    expect([settled.due, settled.paid]).toEqual([plain.due, plain.paid]);
    expect(frozenSaid(froze(books(), "2026", { settled: true }), "2026", "USD").settledLine).toMatch(/^Settled, \$[\d.,]+ apart$/);
  });
  it("is asked about first, with the payments in other money and a warning while the year runs", () => {
    const state = books();
    const ask = freezeAsk(state, "2026", "USD", "2026");
    expect(ask).toMatchObject({ gapWord: "Left", equal: false, given: "$961.11" });
    expect(ask.payments).toEqual(["₹41,500 given in India counts as $461.11, at ₹90 for $1."]);
    expect(ask.warning).toMatch(/^2026 is not over yet/);
    expect(freezeAsk(state, "2026", "USD", "2027").warning).toBe("");
    expect(zakatPaymentLines(zakatPayments(state, "2026"), "INR", 90)).toEqual(["$500 given in the USA counts as ₹45,000, at ₹90 for $1."]);
  });
  it("needs figures", () => {
    const state = normalizeState({ homes: ["US"], years: { 2026: { id: "2026" } } });
    expect(freezeZakat(state, "2026", { today: "2026-12-31" })).toBe("There is no Zakat to freeze in 2026 yet.");
    expect(freezeAsk(state, "2026", "USD", "2026")).toBeNull();
  });
  it("is never a shape that was not checked", () => {
    const copy = makeZakatCopy(books(), "2026", { on: "2026-12-31" });
    for (const bad of [{}, [], "x", { ...copy, id: "<b>" }, { ...copy, on: "soon" }, { ...copy, money: {} }, { ...copy, rows: Array(201).fill(copy.rows[0]) }, { ...copy, sums: { ...copy.sums, dueUsd: 1e300 } }]) expect(normalizeZakatFrozen(bad)).toBeNull();
    const odd = normalizeZakatFrozen({ ...copy, extra: "x".repeat(1e5), rows: [{ ...copy.rows[0], label: "y".repeat(500), color: "red;x", secret: 1 }] });
    expect(odd.extra).toBeUndefined();
    expect([odd.rows[0].label.length, odd.rows[0].color, odd.rows[0].secret]).toEqual([80, "#4F7CA8", undefined]);
  });
  it("is a whole copy when two devices meet, and the one already saved wins", () => {
    const base = books();
    const [mine, theirs] = [froze(structuredClone(base)), froze(structuredClone(base), "2026", { settled: true })];
    expect(mergeLedger(base, mine, theirs).years[2026].zakatFrozen).toEqual(theirs.years[2026].zakatFrozen);
  });
  it("is what the assistant says, and the assistant cannot change it", async () => {
    const state = froze(books(), "2026", { settled: true });
    const due = ledgerZakatDue(state, "2026").dueUsd;
    state.years[2025].usaIncome[0].amount = 1;
    expect(ledgerZakatDue(state, "2026")).toMatchObject({ dueUsd: due, leftUsd: 0, frozen: { settled: true } });
    for (const action of ["zakat_asset_add", "zakat_asset_edit", "zakat_asset_delete"]) expect(await applyWriteIntent(state, { action, yearId: "2026", payload: { id: "a1", category: action === "zakat_asset_add" ? "cash" : "stocks", amount: 1 } })).toMatchObject({ ok: false, error: expect.stringMatching(/frozen/) });
  });
});

describe("the earlier years that count", () => {
  it("are all of them up to 2026, and all but the last from 2027", () => {
    expect(resolveZakatPriorYearIds(null, ["2024", "2025"], "2026")).toEqual(["2024", "2025"]);
    expect(resolveZakatPriorYearIds(null, ["2024", "2025", "2026"], "2027")).toEqual(["2024", "2025"]);
    expect(resolveZakatPriorYearIds(null, ["2024", "2025"], "2027")).toEqual(["2024", "2025"]);
    expect(resolveZakatPriorYearIds(null, ["2026"], "2027")).toEqual([]);
    expect(resolveZakatPriorYearIds(["2026"], ["2025", "2026"], "2027")).toEqual(["2026"]);
    expect(lastToLastPriorYearIds(["2024", "2025", "2026"])).toEqual(["2024", "2025"]);
  });
  it("are said, and only a choice that differs is saved", () => {
    const state = books((raw) => { raw.years[2027] = { id: "2027" }; });
    expect(zakatYearsNote(state, "2027")).toBe("Counts 2024 and 2025. 2026 is skipped: it has not been a full year.");
    expect(zakatYearsNote(state, "2026")).toBe("Counts 2024 and 2025.");
    delete state.years[2024];
    delete state.years[2025];
    expect(zakatYearsNote(state, "2027")).toBe("Counts no earlier year. 2026 is skipped: it has not been a full year.");
    expect(zakatYearsToSave("2027", ["2025", "2026"], ["2025", "2026"])).toEqual(["2025", "2026"]);
    expect(zakatYearsToSave("2027", ["2025"], ["2025", "2026"])).toBeNull();
    expect(zakatYearsToSave("2026", ["2024", "2025"], ["2024", "2025"])).toBeNull();
  });
});

describe("investments", () => {
  const member = "abc-123";
  const daily = (amount, category = "stocks") => line(`daily-abc123-USinvest-2025-Y${category}`, category, amount);
  const by = (investBy, more = {}, worth = { US: { [member]: { stocks: { year: 2026, worth: 15000, invested: 0 } } } }) => books((raw) => {
    raw.years[2024].usaInvestItems = [];
    raw.years[2024].usaIncome = [];
    raw.years[2024].usaItems = [];
    raw.years[2025].usaInvestItems = [daily(10000), line("t1", "stocks", 300), ...(more.lines ?? [])];
    raw.years[2026].zakatAssets = [];
    raw.years[2026].zakatRules = { investBy };
    raw.investWorth = worth;
  });
  const stocks = (state) => zakatSheetOf(state, "2026", "USD").rows.find((r) => r.category === "stocks").amountUsd;
  const japan = 2 * (300000 / 150);
  it("count what was invested unless worth is chosen", () => {
    expect(stocks(by("invested"))).toBe(10300 + japan);
    expect(stocks(by(undefined))).toBe(10300 + japan);
  });
  it("count today's worth only where its owner shows it for this year, once, and name what is missing", () => {
    const state = by("worth");
    expect(stocks(state)).toBe(15300 + japan);
    expect(zakatSheetOf(state, "2026", "USD").investMissing).toEqual(expect.arrayContaining([{ country: "US", kind: "stocks" }, { country: "IN", kind: "mutual-funds" }]));
    expect(stocks(by("worth", {}, { US: { [member]: { stocks: { year: 2025, worth: 15000 } } } }))).toBe(10300 + japan);
    expect(stocks(by("worth", {}, { US: { [member]: false } }))).toBe(10300 + japan);
    expect(stocks(by("worth", { lines: [line("p1", "stocks", 50, { source: { entry: "e1", amount: 50, date: "2025-02-02" } })] }))).toBe(10350 + japan);
  });
  it("count money once: what Family does not call invested is in what was left over", () => {
    const total = (invested) => resolveZakatSheet({ year: { id: "2026" }, priorYears: [normalizeState({ homes: ["US"], years: { 2025: { id: "2025", usaIncome: [line("i", "salary", 10000)], usaInvestItems: invested ? [line("v", "stocks", invested)] : [] } } }).years[2025]] }).totalUsd;
    // 4,000 moved into a wallet, of which 1,000 still waits as cash: all of it counted, or only the 3,000 invested.
    expect([total(4000), total(3000), total(0)]).toEqual([10000, 10000, 10000]);
  });
  it("can take money put in before Barakah, as one sum for a country and kind", () => {
    const [year, prior] = [books().years[2026], books().years[2025]];
    const sheet = (investedBefore) => resolveZakatSheet({ year: { ...year, zakatAssets: [] }, priorYears: [prior], investedBefore });
    const added = sheet([{ country: "IN", kind: "mutual-funds", amount: 9000 }, { country: "US", kind: "529-plan", amount: 50 }]);
    expect(added.totalUsd - sheet([]).totalUsd).toBeCloseTo(9000 / 90 + 50, 2);
    expect(sheet([{ country: "XX", kind: "stocks", amount: 5 }]).totalUsd).toBe(sheet([]).totalUsd);
  });
});

describe("copy from last year", () => {
  const next = () => books((raw) => { raw.years[2026].zakatAssets = []; });
  it("offers last year's typed rows only to a year with none", () => {
    expect(copyOffer(books(), "2026")).toBeNull();
    expect(copyOffer(next(), "2026")).toMatchObject({ from: "2025", rows: [{ id: "g1", metal: "gold", detail: "20 g, 22 karat" }, { id: "s1", metal: "", currency: "INR" }, { id: "l1", metal: "" }] });
  });
  it("prices gold again, asks for a missing price, and adds nothing twice", () => {
    const state = next();
    expect(copyFromLastYear(state, "2026", { ids: [] })).toMatchObject({ ok: false });
    expect(copyFromLastYear(state, "2026", { ids: ["g1"] })).toEqual({ ok: false, message: "Today’s price must be looked up first." });
    expect(state.years[2026].zakatAssets).toEqual([]);
    expect(copyFromLastYear(state, "2026", { ids: ["g1", "l1"], prices: { gold: 120 } })).toMatchObject({ ok: true, message: "Copied 2 from 2025" });
    expect(state.years[2026].zakatAssets.map((a) => [a.category, a.grams, a.karat, a.liveRatePerGram, a.amount])).toEqual([["gold", 20, "22", 110, 2200], ["loans-given", 0, "", 0, 400]]);
    expect(copyFromLastYear(state, "2026", { ids: ["l1"] }).ok).toBe(false);
    expect(new Set([...state.years[2026].zakatAssets, ...state.years[2025].zakatAssets].map((a) => a.id)).size).toBe(5);
    expect(normalizeState(state).years[2026].zakatAssets).toEqual(state.years[2026].zakatAssets);
  });
});

describe("the iPhone's core", () => {
  it("freezes, shows the copy, refuses changes and unfreezes", async () => {
    const box = {};
    // eslint-disable-next-line no-new-func -- the project's own source, built here
    new Function("globalThis", await bundleIosCore())(box);
    const core = box.LedgerCore;
    const say = (action, payload = {}) => { core.apply(JSON.stringify({ action, yearId: "2026", payload })); return JSON.parse(core.applyResult()); };
    core.load(JSON.stringify(books()));
    const before = JSON.parse(core.zakat("2026", "INR"));
    expect(before).toMatchObject({ canFreeze: true, frozen: null, currency: "INR", freeze: { gapWord: "Left" } });
    expect(say("zakat_freeze", { settled: false, today: "2026-12-31" })).toEqual({ ok: true, message: "Zakat for 2026 is frozen" });
    const after = JSON.parse(core.zakat("2026", "INR"));
    expect([after.due, after.total, after.left, after.paid]).toEqual([before.due, before.total, before.left, before.paid]);
    expect(after).toMatchObject({ canFreeze: false, freeze: null, frozen: { line: "Frozen on 31 December 2026", changed: false } });
    expect(after.assets.find((a) => a.id === "a1").amount).toBe(5000);
    for (const [action, payload] of [["zakat_rules", {}], ["zakat_years", { ids: [] }], ["zakat_copy", { ids: [] }]]) expect(say(action, payload).ok).toBe(false);
    expect(say("zakat_unfreeze").ok).toBe(true);
    expect(JSON.parse(core.ledger()).years[2026].zakatFrozen).toBeNull();
  });
});

describe("the server", () => {
  const ORIGIN = "http://localhost";
  const people = {};
  let home;
  const person = async (role) => {
    const id = newId();
    await sql(`insert into household_members (id, email, name, role, household_id) values ($1, $2, $3, $4, $5)`, [id, `${id}@example.test`, `Made-up ${role}`, role, home]);
    people[role] = { id, cookie: (await createSession(id)).cookie.split(";")[0] };
  };
  const read = async (role = "owner") => (await GET(new Request(`${ORIGIN}/api/ledger`, { headers: { cookie: people[role].cookie } }))).json();
  const save = async (role, change) => {
    const now = await read(role);
    const ledger = structuredClone(now.ledger);
    change(ledger);
    const r = await PUT(new Request(`${ORIGIN}/api/ledger`, { method: "PUT", headers: { "content-type": "application/json", origin: ORIGIN, cookie: people[role].cookie }, body: JSON.stringify({ ledger, expectedUpdatedAt: now.updatedAt }) }));
    return { status: r.status, ...(await r.json()) };
  };
  const frozen = async () => (await read()).ledger.years[2026].zakatFrozen;
  beforeAll(async () => {
    home = await createHousehold({ name: "Made-up household" });
    for (const role of ["owner", "editor", "contributor", "viewer"]) await person(role);
    await save("owner", (l) => Object.assign(l, books()));
  });

  it("lets only the owner freeze, and writes the name itself", async () => {
    expect(await save("editor", (l) => void froze(l))).toMatchObject({ status: 200, zakatKept: ["2026"] });
    expect(await frozen()).toBeUndefined();
    for (const role of ["contributor", "viewer"]) expect((await save(role, (l) => void froze(l))).status).toBe(403);
    expect((await save("owner", (l) => void froze(l))).zakatKept).toBeUndefined();
    expect(await frozen()).toMatchObject({ by: "Made-up owner", on: "2026-12-31", at: expect.any(String) });
  });
  it("keeps it through every kind of save: a change, an app that does not know it, unfreezing by an editor", async () => {
    const copy = await frozen();
    const assets = (await read()).ledger.years[2026].zakatAssets;
    const tries = [
      ["owner", (l) => { l.years[2026].zakatAssets = []; }], ["editor", (l) => { l.years[2026].zakatRules = { solar: true }; }], ["editor", (l) => { l.years[2026].zakatPriorYearIds = []; }],
      ["editor", (l) => { l.years[2026].zakatFrozen = null; }], ["owner", (l) => { l.years[2026].zakatFrozen.sums.dueUsd = 1; l.years[2026].zakatAssets = []; }],
    ];
    for (const [role, change] of tries) expect(await save(role, change)).toMatchObject({ status: 200, zakatKept: ["2026"] });
    // An old app leaves the key out and changes something else.
    expect((await save("owner", (l) => { delete l.years[2026].zakatFrozen; l.years[2026].usaItems.push({ id: "t", label: "Tea", amount: 4, category: "groceries" }); })).zakatKept).toBeUndefined();
    const now = (await read()).ledger.years[2026];
    expect(now.zakatFrozen).toEqual(copy);
    expect(now.zakatAssets).toEqual(assets);
    expect(now.zakatRules).toMatchObject({ nisab: "silver", solar: false });
    expect(now.zakatPriorYearIds ?? null).toBeNull();
    expect(now.usaItems.some((x) => x.id === "t")).toBe(true);
  });
  it("refuses the Barakah admin, and a save that comes past the page", async () => {
    const copy = await frozen();
    await giveGrant(home, { memberId: people.owner.id, can: "edit", hours: 24 });
    const { updated_at: updatedAt } = await withHousehold(home, () => readLedgerRow());
    const r = await changeFamily(home, { page: "zakat", action: "add", year: "2026", updatedAt, line: { category: "cash", label: "x", amount: 5, currency: "USD", notes: "" } });
    expect(r.problem.status).toBe(400);
    expect((await r.problem.json()).error).toMatch(/is frozen, so it can’t change/);
    await withHousehold(home, async () => {
      const row = await readLedgerRow();
      const ledger = structuredClone(row.payload);
      ledger.years[2026].zakatFrozen = null;
      ledger.years[2026].zakatAssets = [];
      await writeLedger({ ledger, memberId: null, baseUpdatedAt: row.updated_at });
    });
    expect(await frozen()).toEqual(copy);
  });
  it("unfreezes for the owner, and freezes only the figures the owner saw", async () => {
    expect((await save("owner", (l) => { l.years[2026].zakatFrozen = null; l.years[2026].zakatAssets[0].amount = 6000; })).zakatKept).toBeUndefined();
    expect(await frozen()).toBeUndefined();
    expect(await save("owner", (l) => { froze(l); l.years[2026].zakatAssets[0].amount = 9000; })).toMatchObject({ zakatKept: ["2026"] });
    expect(await frozen()).toBeUndefined();
    await save("owner", (l) => void froze(l, "2026", { settled: true }));
    expect(await frozen()).toMatchObject({ settled: true, by: "Made-up owner" });
  });
  it("takes an owner's backup as it is, with its copy or without one", () => {
    const before = froze(books());
    before.years[2026].zakatFrozen.by = "Amina";
    const other = froze(books((raw) => { raw.years[2026].zakatAssets = []; }));
    other.years[2026].zakatFrozen.by = "Amina";
    expect(keepZakat(before, letFrozenGo(structuredClone(other), before), { role: "owner" }).ledger.years[2026].zakatFrozen).toEqual(other.years[2026].zakatFrozen);
    const none = letFrozenGo(books(), before);
    expect(keepZakat(before, none, { role: "owner" }).ledger.years[2026].zakatFrozen).toBeUndefined();
    expect(keepZakat(before, none, { role: "editor" }).ledger.years[2026].zakatFrozen).toEqual(before.years[2026].zakatFrozen);
  });
  it("keeps how investments count when an app that does not know it saves", () => {
    const before = books((raw) => { raw.years[2026].zakatRules.investBy = "worth"; });
    expect(keepZakat(before, books(), { role: "editor" }).ledger.years[2026].zakatRules.investBy).toBe("worth");
  });
  it("lets the owner delete a frozen year whole", async () => {
    expect((await save("editor", (l) => { delete l.years[2026]; l.activeYear = "2025"; })).status).toBe(403);
    expect((await save("owner", (l) => { delete l.years[2026]; l.activeYear = "2025"; })).status).toBe(200);
    expect(Object.keys((await read()).ledger.years)).toEqual(["2024", "2025"]);
  });
});
