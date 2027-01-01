import { describe, expect, it } from "vitest";
import { cashText, dailySums, freshBook, gainWord, isGrowth, knownText, removeWallet, shareText, updatedText } from "../src/daily/book.js";
import { CASES, RATES, TODAY } from "./fixtures/investing.js";

const sumsOf = (n, country) => dailySums(CASES[n].book, RATES, TODAY, country);
const one = (n, id) => sumsOf(n).investing().each.get(id);

describe("what was put in, what it is worth, and the gain", () => {
  it("adds and takes off transfers after what was put in before", () => {
    expect(one(0, "fund")).toEqual({ worth: 6720, putIn: 5600, gain: 1120, percent: 1120 / 3600, cost: 3600, stake: 4720, cash: 2000, inside: 4720, updated: "2026-12-12" });
  });
  it("shows a loss, and a fee lowers the gain only", () => {
    expect(one(1, "fund")).toMatchObject({ worth: 800, putIn: 1000, gain: -200, percent: -0.2, cost: null, stake: 800, cash: null, inside: null, updated: null });
  });
  it("is no change when it is worth what was put in, and cash is never more than it is worth", () => {
    expect(one(2, "fund")).toMatchObject({ worth: 300, putIn: 300, gain: 0, percent: null, cost: null, stake: 0, cash: 300, inside: 0 });
  });
  it("has no percentage when more came out than went in", () => {
    expect(one(3, "fund")).toMatchObject({ worth: 600, putIn: -400, gain: 1000, percent: null });
  });
  it("guesses nothing when what was put in is missing", () => {
    expect(one(4, "fund")).toMatchObject({ worth: 4500, putIn: null, gain: null, percent: null, cash: 1000, inside: 3500 });
    expect(sumsOf(4).investing()).toMatchObject({ putIn: null, gain: null, known: 0, count: 1 });
  });
  it("counts an employer's share as put in, and the investment's own income as gain", () => {
    expect(one(5, "plan")).toMatchObject({ worth: 2400, putIn: 2300, gain: 100 });
  });
  it("leaves later transactions out until their day, unless they were added now", () => {
    expect(one(6, "fund")).toMatchObject({ worth: 300, putIn: 300, gain: 0 });
  });
  it("counts what arrived from another currency, and adds wallets at today's rates", () => {
    expect(one(7, "sip")).toMatchObject({ worth: 18200, putIn: 9200, gain: 9000 });
    expect(sumsOf(7).investing()).toMatchObject({ worth: 1302.22, putIn: 1102.22, gain: 200, known: 2, count: 2 });
    expect(sumsOf(7, "IN").investing()).toMatchObject({ worth: 18200, putIn: 9200, gain: 9000, count: 1 });
  });
  it("is exact in yen and in dinars", () => {
    expect(one(8, "nisa")).toMatchObject({ worth: 140003, gain: 40003, inside: 140002 });
    expect(one(8, "kw")).toMatchObject({ worth: 10.125, putIn: 10.1, gain: 0.025 });
  });
  it("leaves a wallet without it out of both put in and gain, and says so", () => {
    const all = sumsOf(9).investing();
    expect(all).toMatchObject({ worth: 1800, putIn: 1400, gain: 100, known: 2, count: 3, cash: 100, inside: 900, cashKnown: 1 });
    expect(all.each.has("d")).toBe(false);
    expect([knownText(all), cashText(all)]).toEqual(["2 of 3 wallets have what you put in", "1 of 3 wallets says how much is cash. The rest counts as invested."]);
  });
  it("keeps cash that waits out of what is invested, and the parts come to the whole", () => {
    const book = freshBook(), w = (id, kind, opening, more = {}) => ({ id, name: id, kind, currency: "USD", country: "US", icon: "", color: "", opening, inNetWorth: true, archived: false, ...more });
    book.wallets = [w("mostly", "investing", 1900, { start: 2000, cash: 1500 }), w("allCash", "investing", 800, { start: 800, cash: 800 }), w("unsaid", "investing", 300, { start: 250 }), w("sold", "investing", 900, { start: 1000, cash: 900 }), w("till", "cash", 70), w("old", "retirement", 400, { start: 300, cash: 100, inNetWorth: false })];
    const sums = dailySums(book, RATES, TODAY), all = sums.investing(book.wallets.filter((x) => x.kind === "investing")), one = (id) => all.each.get(id);
    expect(one("mostly")).toMatchObject({ stake: 400, cost: 500, gain: -100, percent: -0.2 });
    expect(one("allCash")).toMatchObject({ stake: 0, cost: null, gain: 0, percent: null });
    expect(one("unsaid")).toMatchObject({ stake: 300, cost: null, gain: 50, percent: 0.2 });
    // All of it was sold at a loss: $100 of $1,000 is not "100%".
    expect(one("sold")).toMatchObject({ stake: 0, cost: null, gain: -100, percent: null });
    expect(all).toMatchObject({ worth: 3900, stake: 700, cash: 3200, cost: 850, gain: -150 });
    expect(all.stake + all.cash).toBe(all.worth);
    expect(all.stake - all.cost).toBe(all.gain);
    const kinds = Object.fromEntries(["cash", "investing", "retirement"].map((k) => [k, sums.kindTotal(k)]));
    expect(kinds).toEqual({ cash: { all: 3270, outside: 0, waiting: 3200 }, investing: { all: 700, outside: 0, waiting: 3200 }, retirement: { all: 400, outside: 400, waiting: 0 } });
    expect(kinds.cash.all + kinds.investing.all).toBe(sums.netWorth());
  });
  it("has nothing for no wallets", () => {
    expect(dailySums(freshBook(), {}, TODAY).investing()).toMatchObject({ worth: 0, putIn: null, gain: null, count: 0, known: 0 });
  });
});

describe("nothing else changes", () => {
  it("every other figure is the same with and without the two new facts", () => {
    for (const { book, rates, today } of CASES) {
      const before = structuredClone(book);
      for (const w of before.wallets) { delete w.start; delete w.valuedOn; }
      const figures = (one) => {
        const s = dailySums(one, rates, today), year = { start: "2026-01-01", end: "2026-12-31" }, list = s.entriesIn(year);
        return [[...s.balances()], s.netWorth(), s.netWorth(undefined, true), ["investing", "retirement", "children"].map(s.kindTotal), s.totals(list), s.slices(list, "income"), s.year(2026, "savings"), s.progress(year), s.sendLines("invest", "US", 2026), [...s.movedInto("US", 2026)]];
      };
      expect(figures(book)).toEqual(figures(before));
    }
  });
  it("taking away the wallet money came from leaves put in and gain as they were", () => {
    for (const n of [0, 6, 7]) {
      const before = [...sumsOf(n).investing().each], book = structuredClone(CASES[n].book);
      removeWallet(book, "bank", TODAY, RATES);
      expect([...dailySums(book, RATES, TODAY).investing().each]).toEqual(before);
    }
  });
});

describe("the words", () => {
  it("says a share, a gain and a day", () => {
    expect([0.1, 0.125, -0.0312, 0.0001, 0, 12.345].map(shareText)).toEqual(["10%", "12.5%", "3.1%", "under 0.1%", "0%", "1,234.5%"]);
    expect([5, -5, 0].map(gainWord)).toEqual(["Gain", "Loss", "No change"]);
    expect([updatedText("2026-12-12"), updatedText("2026-09-01"), updatedText(undefined)]).toEqual(["Updated 12 Dec 2026", "Updated 1 Sep 2026", ""]);
  });
  it("knows which income an investment makes itself", () => {
    expect(["Interest", "Dividends", "Stock profit", "Capital gains", "Investment income", "Bank INTEREST"].every(isGrowth)).toBe(true);
    expect(["Salary", "Bonus", "Gifts received", "Pinterest", "Employer match", undefined].some(isGrowth)).toBe(false);
  });
});
