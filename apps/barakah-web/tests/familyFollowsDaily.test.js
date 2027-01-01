import { describe, expect, it } from "vitest";
import { applyWriteIntent } from "../lib/assistant/ledgerWrite.js";
import { prepareLedgerForCloud } from "../lib/ledgerCloud.js";
import { yearMetrics } from "../src/calc.js";
import { barakahAsks, dailySums, freshBook } from "../src/daily/book.js";
import { applyDailySend, fromDaily, staleAsks } from "../src/daily/send.js";
import { listFor, setListFor } from "../src/homes.js";
import { normalizeState } from "../src/model.js";
import { setInvestSource } from "../src/yearInvest.js";
import { categorySections } from "../src/yearList.js";

// Made-up people and amounts.
const TODAY = "2026-12-30";
const wallet = (id, country = "US", currency = "USD", kind = "spending") => ({ id, name: id, kind, currency, country, opening: 0 });
const spend = (id, date, amount, category, more = {}) => ({ id, type: "expense", date, amount, category, wallet: "us", note: "", ...more });
const book = (entries, wallets = [wallet("us")]) => ({ ...freshBook(), wallets, entries });
const blank = () => normalizeState({ years: { 2025: { id: "2025" }, 2026: { id: "2026" } } });
/** One visit to Daily, saved and read again as the server does. */
function sync(state, from, { member = "aaa", owner = true, today = TODAY } = {}) {
  const asks = barakahAsks(from, dailySums(from, { INR: 90, CAD: 1.4 }, today));
  applyDailySend(state, { auto: true, asks: [...asks, ...staleAsks(state, from, member, asks)].map((ask) => ({ ...ask, member, owner })) });
  return normalizeState(prepareLedgerForCloud(state));
}
const lines = (state, year, country = "US", type = "expense") => listFor(state.years[year], country, type).map((x) => [x.label, x.amount]);

describe("a total whose Daily entries have gone", () => {
  it("goes when the only entry of a year is moved to another year", () => {
    const b = book([spend("a", "2025-12-31", 500, "groceries")]);
    let state = sync(blank(), b);
    expect(lines(state, 2025)).toEqual([["Groceries, December 2025", 500]]);
    b.entries[0].date = "2026-01-01";
    state = sync(state, b);
    expect(lines(state, 2025)).toEqual([]);
    expect(lines(state, 2026)).toEqual([["Groceries, January 2026", 500]]);
    expect(yearMetrics(state.years[2025]).spendPool).toBe(0);
  });

  it("goes when the only wallet of a country moves to another country, or is deleted", () => {
    const b = book([spend("a", "2026-05-01", 500, "groceries")]);
    let state = sync(blank(), b);
    b.wallets[0].country = "CA";
    state = sync(state, b);
    expect(lines(state, 2026)).toEqual([]);
    expect(lines(state, 2026, "CA")).toHaveLength(1);

    const two = book([spend("a", "2026-05-01", 20, "groceries"), spend("b", "2026-05-01", 5000, "groceries", { wallet: "in" })], [wallet("us"), wallet("in", "IN", "INR")]);
    state = sync(blank(), two);
    expect(lines(state, 2026, "IN")).toHaveLength(1);
    two.wallets.pop();
    two.entries.pop();
    state = sync(state, two);
    expect(lines(state, 2026, "IN")).toEqual([]);
    expect(lines(state, 2026)).toHaveLength(1);
  });

  it("goes when the last entry, or the last wallet, is deleted", () => {
    const b = book([spend("a", "2026-05-01", 80, "groceries")]);
    let state = sync(blank(), b);
    b.entries = [];
    state = sync(state, b);
    expect(lines(state, 2026)).toEqual([]);
    b.entries = [spend("a", "2026-05-01", 80, "groceries")];
    state = sync(state, b);
    state = sync(state, book([], []));
    expect(lines(state, 2026)).toEqual([]);
  });

  it("never takes lines typed by hand, chosen investments or fixed costs", () => {
    const state = blank();
    const typed = { id: "typed1", label: "Typed", amount: 11, category: "other" };
    for (const year of [2025, 2026]) for (const country of ["US", "IN"]) for (const type of ["income", "expense", "invest", "fixed"]) setListFor(state.years[year], country, type, [{ ...typed }]);
    state.investChosen = ["US"];
    for (const from of [book([]), book([], [])]) {
      expect(staleAsks(state, from, "aaa", [])).toEqual([]);
      const after = sync(structuredClone(state), from);
      for (const year of [2025, 2026]) for (const country of ["US", "IN"]) for (const type of ["income", "expense", "invest", "fixed"]) expect(lines(after, year, country, type)).toEqual([["Typed", 11]]);
    }
  });

  it("leaves typed lines beside a stale total where they are", () => {
    const b = book([spend("a", "2025-05-01", 80, "groceries")]);
    let state = sync(blank(), b);
    state.years[2025].usaItems.push({ id: "typed1", label: "Typed", amount: 11, category: "other" });
    b.entries = [spend("b", "2026-05-01", 80, "groceries")];
    state = sync(state, b);
    expect(lines(state, 2025)).toEqual([["Typed", 11]]);
  });

  it("never takes another member's lines", () => {
    let state = sync(blank(), book([spend("a", "2025-05-01", 80, "groceries")]), { member: "bbb" });
    state = sync(state, book([spend("a", "2025-05-01", 7, "groceries")]), { member: "aaa" });
    state = sync(state, book([], []), { member: "aaa" });
    expect(lines(state, 2025)).toEqual([["Groceries, May 2025", 80]]);
  });

  it("keeps a month that Daily still has an entry for, even one not counted yet on this device", () => {
    const b = book([spend("a", "2027-01-01", 80, "groceries"), spend("b", "2026-05-01", 5, "coffee")]);
    let state = sync(blank(), b, { today: "2027-01-01" });
    expect(lines(state, 2027)).toHaveLength(1);
    // The same moment on a phone where it is still December.
    state = sync(state, b, { today: "2026-12-31" });
    expect(lines(state, 2027)).toHaveLength(1);
  });

  it("changes nothing for an entry whose wallet cannot be found", () => {
    const b = book([spend("a", "2025-05-01", 80, "groceries")]);
    let state = sync(blank(), b);
    b.entries[0].wallet = "missing";
    b.wallets[0].country = "CA";
    state = sync(state, b);
    expect(lines(state, 2025)).toHaveLength(1);
  });

  it("clears every year of a large ledger's old lines once, then has nothing more to do", () => {
    const b = book([spend("a", "2024-03-01", 5, "coffee"), spend("b", "2025-03-01", 6, "coffee")]);
    let state = sync(blank(), b);
    b.entries = [spend("c", "2026-03-01", 7, "coffee")];
    state = sync(state, b);
    expect([lines(state, 2024), lines(state, 2025)]).toEqual([[], []]);
    expect(staleAsks(state, b, "aaa", barakahAsks(b, dailySums(b, {}, TODAY)))).toEqual([]);
  });
});

describe("investments chosen in Family", () => {
  const moved = () => book([
    { id: "t1", type: "transfer", date: "2025-05-01", amount: 700, category: "transfer", wallet: "us", to: "br", note: "" },
    { id: "t2", type: "transfer", date: "2026-05-01", amount: 300, category: "transfer", wallet: "us", to: "br", note: "" },
  ], [wallet("us"), wallet("br", "US", "USD", "investing")]);
  const tools = { listFor, setListFor, fromDaily };
  const saved = (state) => normalizeState(prepareLedgerForCloud(state));

  it("start empty, with no line made up from a year's old total", () => {
    let state = sync(blank(), moved());
    expect(setInvestSource(state, "US", true, tools)).toBe(2);
    state = saved(state);
    expect(lines(state, 2025, "US", "invest")).toEqual([]);
    expect(lines(state, 2026, "US", "invest")).toEqual([]);
  });

  it("come back after Daily worked them out for a while, each once", () => {
    let state = blank();
    setInvestSource(state, "US", true, tools);
    state.years[2026].usaInvestItems = [{ id: "fund1", label: "Index fund", amount: 400, category: "stocks" }];
    state = saved(state);
    setInvestSource(state, "US", false, tools);
    state = sync(state, moved());
    expect(lines(state, 2026, "US", "invest")).toEqual([["Other, 2026", 300]]);
    setInvestSource(state, "US", true, tools);
    state = saved(state);
    expect(lines(state, 2026, "US", "invest")).toEqual([["Index fund", 400]]);
    setInvestSource(state, "US", true, tools);
    expect(lines(state, 2026, "US", "invest")).toEqual([["Index fund", 400]]);
    expect(state.years[2026].typedBefore?.["US:invest"]).toBeUndefined();
  });

  it("can all be deleted, the last one too", async () => {
    for (const [kind, field] of [["india-invest", "indiaInvestItems"], ["usa-invest", "usaInvestItems"], ["usa-expense", "usaItems"]]) {
      let state = blank();
      state.years[2026][field] = [{ id: "gold1", label: "Gold", amount: 50000, category: "other" }];
      state = saved(sync(state, book([], [])));
      state.years[2026].summary = { ...state.years[2026].summary, indiaInvestInr: 50000, usaInvest: 50000, usaExpenses: 50000 };
      for (const other of ["indiaInvestItems", "usaInvestItems", "usaItems"]) if (other !== field) state.years[2026][other] = [{ id: `x${other}`, label: "Kept", amount: 1, category: "other" }];
      const done = await applyWriteIntent(state, { action: "txn_delete", kind, yearId: "2026", payload: { id: "gold1" } });
      expect(done.ok).toBe(true);
      expect(saved(done.ledger).years[2026][field]).toEqual([]);
    }
  });
});

describe("a category or group changed in Daily", () => {
  it("changes its name, colour and group in the months already in Family, and no amount", () => {
    const b = book([spend("a", "2026-10-01", 50, "coffee"), spend("b", "2026-11-01", 60, "coffee")]);
    let state = sync(blank(), b);
    b.categories.find((c) => c.id === "coffee").name = "Chai";
    b.groups.find((g) => g.id === "food").color = "#112233";
    b.entries.push(spend("c", "2026-12-01", 70, "coffee"));
    state = sync(state, b);
    const [food] = categorySections(state.years[2026].usaItems);
    expect([food.tint, food.total, food.cats.map((c) => [c.name, c.total])]).toEqual(["#112233", 180, [["Chai", 180]]]);
  });

  it("is not seen as changed again on the next load, however odd the name", () => {
    const b = book([spend("a", "2026-10-01", 50, "coffee")]);
    b.categories.find((c) => c.id === "coffee").name = "  Tea   and  chai ";
    const state = sync(blank(), b);
    const asks = barakahAsks(b, dailySums(b, {}, TODAY)).map((ask) => ({ ...ask, member: "aaa", owner: true }));
    expect(applyDailySend(state, { auto: true, asks }).ok).toBe(false);
  });
});

describe("two people's groups in one list", () => {
  it("are one group and one category, whatever the wording or icon", () => {
    const one = book([spend("a", "2026-05-01", 500, "groceries")]);
    const two = book([spend("a", "2026-05-01", 100, "groceries")]);
    two.groups.find((g) => g.id === "food").name = "food  & Drinks";
    Object.assign(two.categories.find((c) => c.id === "groceries"), { icon: "cart.fill", name: "groceries" });
    const state = sync(sync(blank(), one), two, { member: "bbb" });
    const groups = categorySections(state.years[2026].usaItems);
    expect(groups.map((g) => [g.name, g.total, g.cats.map((c) => [c.name, c.total, c.rows.length])])).toEqual([["Food and drinks", 600, [["Groceries", 600, 2]]]]);
  });

  it("stay apart when they are different", () => {
    const row = (id, group, label) => ({ id, label, amount: 1, category: "other", group });
    expect(categorySections([row("a", "Food", "Tea"), row("b", "Food and drinks", "Tea"), row("c", "Brand", "Tea"), row("d", "Br&", "Tea")])).toHaveLength(4);
  });
});

describe("giving", () => {
  const withOne = (name, group) => {
    const b = book([spend("a", "2026-05-01", 80, "own")]);
    b.categories.push({ id: "own", name, group, icon: "tag.fill" });
    return yearMetrics(sync(blank(), b).years[2026]).givingUsd;
  };
  it("is not guessed from a word in a Daily category's name", () => {
    expect(withOne("Charity shop clothes", "life")).toBe(0);
    expect(withOne("Face mask", "life")).toBe(0);
  });
  it("still counts what a person keeps under giving, and Family's own giving categories", () => {
    expect(withOne("Masjid fund", "giving")).toBe(80);
    expect(withOne("Mosque", "misc")).toBe(80);
    expect(yearMetrics(sync(blank(), book([spend("a", "2026-05-01", 80, "zakat")])).years[2026]).givingUsd).toBe(80);
  });
  it("puts right a line an earlier version guessed wrongly", () => {
    const b = book([spend("a", "2026-05-01", 80, "own")]);
    b.categories.push({ id: "own", name: "Face mask", group: "life", icon: "tag.fill" });
    let state = sync(blank(), b);
    state.years[2026].usaItems[0].category = "mosque";
    state = sync(state, b);
    expect(yearMetrics(state.years[2026])).toMatchObject({ givingUsd: 0, usa: 80 });
  });
});
