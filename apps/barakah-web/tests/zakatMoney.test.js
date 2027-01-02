import { describe, expect, it } from "vitest";
import { dailySums } from "../src/daily/book.js";
import { cleanZakatMoney, zakatMoneyOf, zakatSpan } from "../src/daily/zakatMoney.js";

const due = { calendar: "islamic", month: 9, day: 1 };
const wallet = (id, kind, more = {}) => ({ id, name: id, kind, currency: "USD", country: "US", opening: 0, inNetWorth: true, archived: false, ...more });
const entry = (id, type, amount, on, from, more = {}) => ({ id, type, amount, wallet: from, category: type === "transfer" ? "transfer" : "c", note: "", date: on, ...more });
const book = (wallets, entries) => ({ version: 1, wallets, entries, groups: [{ id: "g", name: "G", color: "#111111", type: "expense" }], categories: [{ id: "c", name: "Pay", group: "g", icon: "x" }, { id: "transfer", name: "Transfer", group: "g", icon: "x" }], bills: [], imports: [], budget: { sections: [] }, settings: { currency: "USD" } });
const money = (b, today = "2027-01-01", hidden = new Set()) => zakatMoneyOf(b, dailySums(b, { USD: 1, INR: 100 }, today), { year: 2027, due, hidden });

describe("the year Zakat is counted over", () => {
  it("runs from one 1 Ramadan to the next", () => expect(zakatSpan(due, 2027)).toEqual({ from: "2026-02-18", to: "2027-02-08" }));
  it("uses 1 Ramadan when no day was chosen", () => expect(zakatSpan(null, 2027)).toEqual({ from: "2026-02-18", to: "2027-02-08" }));
  it("follows a calendar day, 29 February too", () => {
    expect(zakatSpan({ calendar: "gregorian", month: 4, day: 1 }, 2027)).toEqual({ from: "2026-04-01", to: "2027-04-01" });
    expect(zakatSpan({ calendar: "gregorian", month: 2, day: 29 }, 2028)).toEqual({ from: "2027-02-28", to: "2028-02-29" });
  });
});

describe("cash counts as the balance less what was saved this year", () => {
  it("counts 60,000 of 100,000 when 40,000 was saved this year", () => {
    const got = money(book([wallet("bank", "savings", { opening: 60000 })], [entry("a", "income", 50000, "2026-05-01", "bank"), entry("b", "expense", 10000, "2026-06-01", "bank")]));
    expect(got.homes.US.cash).toEqual({ now: 100000, saved: 40000 });
  });
  it("says how much less there is when more was spent than earned", () => {
    const got = money(book([wallet("bank", "spending", { opening: 9000 })], [entry("a", "income", 1000, "2026-05-01", "bank"), entry("b", "expense", 4000, "2026-06-01", "bank")]));
    expect(got.homes.US.cash).toEqual({ now: 6000, saved: -3000 });
  });
  it("a move between two banks is not a saving, in either direction", () => {
    const got = money(book([wallet("one", "spending", { opening: 5000 }), wallet("two", "savings")], [entry("t", "transfer", 3000, "2026-07-01", "one", { to: "two" })]));
    expect(got.homes.US.cash).toEqual({ now: 5000, saved: 0 });
  });
  it("counts the first day of the span as this year, and the day before as last year", () => {
    const at = (day) => money(book([wallet("bank", "savings")], [entry("a", "income", 700, day, "bank")])).homes.US.cash.saved;
    expect([at("2026-02-17"), at("2026-02-18")]).toEqual([0, 700]);
  });
  it("stays as it was on the Zakat day once that day is over", () => {
    const got = money(book([wallet("bank", "savings", { opening: 1000 })], [entry("a", "income", 500, "2027-02-08", "bank"), entry("b", "income", 9000, "2027-02-09", "bank")]), "2027-03-01");
    expect(got.homes.US.cash).toEqual({ now: 1500, saved: 500 });
  });
  it("keeps an overdrawn bank as it is, for the household total to settle", () => {
    const got = money(book([wallet("bank", "spending", { opening: -500 })], [entry("a", "income", 800, "2026-05-01", "bank")]));
    expect(got.homes.US.cash).toEqual({ now: 300, saved: 800 });
    expect(money(book([wallet("bank", "spending", { opening: -500 })], [])).homes.US.cash).toEqual({ now: -500, saved: 0 });
  });
  it("leaves out retirement, children, other wallets, and any left out of net worth", () => {
    const got = money(book([wallet("bank", "savings", { opening: 10 }), wallet("ira", "retirement", { opening: 999, inNetWorth: true }), wallet("kid", "children", { opening: 999 }), wallet("sent", "other", { opening: 999 }), wallet("gift", "spending", { opening: 999, inNetWorth: false })], []));
    expect(got.homes).toEqual({ US: { cash: { now: 10, saved: 0 } } });
  });
  it("keeps each country apart, in its own money", () => {
    const got = money(book([wallet("us", "savings", { opening: 100 }), wallet("in", "savings", { country: "IN", currency: "INR", opening: 5000 })], [entry("a", "income", 50, "2026-05-01", "us")]));
    expect(got.homes).toEqual({ US: { cash: { now: 150, saved: 50 } }, IN: { cash: { now: 5000, saved: 0 } } });
  });
});

describe("investments come with both figures", () => {
  const funds = (more) => wallet("Stocks", "investing", { invest: "stocks", opening: 1200, start: 1000, ...more });
  it("says today's worth, what was put in, and what of it is from this year", () => {
    const got = money(book([wallet("bank", "savings", { opening: 1000 }), funds()], [entry("t", "transfer", 300, "2026-09-01", "bank", { to: "Stocks" })]));
    expect(got.homes.US.invest).toEqual({ stocks: { worth: 1500, put: 1300, added: 300 } });
  });
  it("more taken out than put in adds nothing new", () => {
    const got = money(book([wallet("bank", "savings"), funds()], [entry("t", "transfer", 300, "2026-09-01", "Stocks", { to: "bank" })]));
    expect(got.homes.US.invest.stocks).toEqual({ worth: 900, put: 700, added: 0 });
  });
  it("says so when what was put in was never typed", () => {
    const got = money(book([funds({ start: undefined })], []));
    expect(got.homes.US.invest.stocks).toEqual({ worth: 1200, put: 1200, added: 0, unsure: true });
  });
  it("leaves out private wallets and says nothing of their names", () => {
    const got = money(book([wallet("bank", "savings", { opening: 10 }), wallet("secret", "savings", { opening: 777 })], []), "2027-01-01", new Set(["secret"]));
    expect(JSON.stringify(got)).not.toMatch(/secret|777|bank/);
    expect(got.part).toBe(true);
  });
});

describe("what the server keeps", () => {
  const good = { year: 2027, from: "2026-02-18", to: "2027-02-08", on: "2027-01-01", homes: { US: { cash: { now: 5, saved: 2 }, invest: { stocks: { worth: 3, put: 2, added: 1 } } } } };
  it("keeps a good one whole", () => expect(cleanZakatMoney({ 2027: { m1: good } }, ["US"])).toEqual({ 2027: { m1: good } }));
  it("drops what it does not know, other countries and impossible amounts", () => {
    const bad = { ...good, name: "x", homes: { US: { cash: { now: 1e99, saved: 0 }, wallets: ["a"] }, IN: { cash: { now: 5, saved: 0 } }, ZZ: {} } };
    expect(cleanZakatMoney({ 2027: { m1: bad, "<b>": good, m2: null, m3: [] }, 2026: { m1: { ...good, year: 2026 } }, 2028: { m1: good }, x: { m1: good } }, ["US"])).toBeUndefined();
  });
  it("refuses an amount that is not one", () => {
    const one = (cash) => cleanZakatMoney({ 2027: { m1: { ...good, homes: { US: { cash } } } } }, ["US"]);
    for (const bad of [{ now: NaN, saved: 0 }, { now: 5, saved: -1e99 }, { now: "5", saved: 0 }, { now: 5 }]) expect(one(bad)).toBeUndefined();
  });
});
