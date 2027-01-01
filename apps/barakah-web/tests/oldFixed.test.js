/** "From your old fixed costs" in Daily's Repeating: what is offered, and what it makes. */
import { describe, expect, it } from "vitest";
import { addRepeating, oldFixed, oldFixedRow } from "../src/daily/oldFixed.js";
import { freshBook } from "../src/daily/book.js";
import { checkDailyBook } from "../lib/dailyBook.js";
import { normalizeState } from "../src/model.js";
import { emptyYear } from "../src/seed.js";

const TODAY = "2026-12-31";
const row = (id, label, amount, category = "fixed") => ({ id, label, amount, category });
const wallet = (id, currency, country, more = {}) => ({ id, name: id, kind: "spending", icon: "banknote.fill", color: "#5F9A46", currency, country, opening: 0, inNetWorth: true, archived: false, ...more });
const family = (years) => normalizeState({ activeYear: "2026", homes: ["US", "IN", "AE"], years });
const books = () => family({
  2025: { ...emptyYear(2025), indiaFixed: [row("old", "Old club", 10)] },
  2026: { ...emptyYear(2026), usaFixed: [row("u1", "Club dues", 120)], indiaFixed: [row("i1", "School fees", 40000, "education")], more: { AE: { expense: [], income: [], invest: [], fixed: [row("a1", "Dubai wifi", 310)], monthlyInvest: 0 } } },
  2027: emptyYear(2027),
});
const daily = () => ({ ...freshBook(), wallets: [wallet("old-usd", "USD", "US", { archived: true }), wallet("usd", "USD", "US"), wallet("inr", "INR", "IN")] });

describe("what the list offers", () => {
  it("is the latest year that holds any, in each country's own money, by the month", () => {
    const { year, first, lines } = oldFixed(books(), daily(), TODAY);
    expect([year, first]).toEqual(["2026", "2027-01-01"]);
    expect(lines.map((x) => [x.name, x.country, x.currency, x.amount, x.was, x.wallets])).toEqual([
      ["Club dues", "US", "USD", 10, "$120 a year, so $10 a month", ["usd"]],
      ["School fees", "IN", "INR", 40000, "₹40,000 a month", ["inr"]],
      ["Dubai wifi", "AE", "AED", 310, expect.stringMatching(/310 a month$/), []],
    ]);
    expect(new Set(lines.map((x) => x.id)).size).toBe(3);
  });
  it("leaves out a name that is already repeating, whatever its case", () => {
    const book = daily();
    book.bills = [{ id: "b", type: "expense", amount: 1, wallet: "usd", category: "other", note: " club DUES ", repeats: "month", start: TODAY, next: TODAY }];
    expect(oldFixed(books(), book, TODAY).lines.map((x) => x.name)).toEqual(["School fees", "Dubai wifi"]);
  });
  it("keeps rent in one country when rent in another already repeats", () => {
    const both = family({ 2026: { ...emptyYear(2026), usaFixed: [row("u", "Rent", 12000)], indiaFixed: [row("i", "Rent", 20000)] } });
    const book = daily();
    addRepeating(book, [{ id: "new", name: "Rent", amount: 1000, wallet: "usd", category: book.categories[0].id, date: "2027-01-01" }], TODAY);
    expect(oldFixed(both, book, TODAY).lines.map((x) => [x.name, x.country])).toEqual([["Rent", "IN"]]);
  });
  it("is empty without old lines, and does not fall back to an earlier year once the latest are all repeating", () => {
    expect(oldFixed(family({ 2026: emptyYear(2026) }), daily(), TODAY).lines).toEqual([]);
    const book = daily();
    book.wallets.push(wallet("aed", "AED", "AE"));
    book.bills = ["Club dues", "School fees", "Dubai wifi"].map((note, i) => ({ id: `b${i}`, type: "expense", amount: 1, wallet: ["usd", "inr", "aed"][i], category: "other", note, repeats: "month", start: TODAY, next: TODAY }));
    expect(oldFixed(books(), book, TODAY).lines).toEqual([]);
  });
  it("offers a category that exists in this Daily and can be used", () => {
    const book = daily();
    for (const line of oldFixed(books(), book, TODAY).lines) expect(book.categories.find((c) => c.id === line.category)?.removed).toBeFalsy();
  });
});

describe("what it makes", () => {
  const pick = (more = {}) => ({ id: "new1", name: "School fees", amount: 39000, wallet: "inr", category: daily().categories[0].id, date: "2027-01-05", ...more });
  it("adds ordinary monthly repeating transactions the server takes, and nothing for the past", () => {
    const book = daily();
    addRepeating(book, [pick()], TODAY);
    expect(book.bills).toEqual([{ id: "new1", type: "expense", amount: 39000, wallet: "inr", category: pick().category, note: "School fees", repeats: "month", start: "2027-01-05", next: "2027-01-05" }]);
    expect(book.entries).toEqual([]);
    expect(checkDailyBook(structuredClone(book)).problem).toBeUndefined();
  });
  it("refuses a day that is over, and says when there is no room", () => {
    const book = daily();
    expect(() => addRepeating(book, [pick({ date: "2026-12-30" })], TODAY)).toThrow(/today or later/);
    expect(book.bills).toEqual([]);
    book.bills = Array.from({ length: 300 }, (_, i) => ({ ...pick(), id: `b${i}` }));
    expect(() => addRepeating(book, [pick()], TODAY)).toThrow(/300 repeating/);
  });
  it("made twice after a lost answer, it is there once", () => {
    const book = daily();
    addRepeating(book, [pick()], TODAY);
    addRepeating(book, [pick()], TODAY);
    expect(book.bills).toHaveLength(1);
  });
  it("leaves Family's old list as it was", () => {
    const state = books(), before = JSON.stringify(state);
    addRepeating(daily(), oldFixed(state, daily(), TODAY).lines.filter((x) => x.wallets.length).map((x, i) => ({ ...x, id: `n${i}`, wallet: x.wallets[0], date: "2027-01-01" })), TODAY);
    expect(JSON.stringify(state)).toBe(before);
  });
});

describe("the row", () => {
  const given = { state: books(), book: daily(), today: TODAY, mayEdit: true, own: true, hidden: false };
  it("is only for someone who may change Family, in their own Daily, until they hide it", () => {
    expect(oldFixedRow(given)).toHaveLength(3);
    for (const off of [{ mayEdit: false }, { own: false }, { hidden: true }, { state: null }]) expect(oldFixedRow({ ...given, ...off })).toEqual([]);
  });

  it("names the money as in a sentence", () => {
    const state = normalizeState({ activeYear: 2026, years: { 2026: { indiaFixed: [{ id: "a", label: "Maid", amount: 500 }] } } });
    expect(oldFixed(state, freshBook(), "2026-12-31").lines[0].moneyName).toBe("Indian rupees");
  });
});
