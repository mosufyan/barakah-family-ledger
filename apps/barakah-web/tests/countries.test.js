import { existsSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetRates, liveRates } from "../lib/rates.js";
import { checkDailyBook } from "../lib/dailyBook.js";
import { COUNTRIES, COUNTRY_LINES, currencyOf, flagOf, homeOf, MONEY, MONEY_LINES } from "../src/countries.js";
import { countriesOf, dailySums, freshBook, moneyText, sectionCountry, settle, showIn, typedValue, usualWallet } from "../src/daily/book.js";
import { importInto, readImport } from "../src/daily/table.js";

const wallet = (id, currency, more = {}) => ({ id, name: id, kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency, opening: 0, inNetWorth: true, archived: false, ...more });
const entry = (id, type, amount, at, more = {}) => ({ id, type, amount, wallet: at, category: "groceries", note: "", date: "2026-12-10", ...more });
const rates = { INR: 80, AED: 4, EUR: 0.5 };
const today = "2026-12-21";
const month = { start: "2026-12-01", end: "2026-12-31" };
const family = () => {
  const book = freshBook();
  book.wallets = [wallet("chase", "USD", { opening: 1000 }), wallet("hdfc", "INR"), wallet("nre", "USD", { country: "IN" }), wallet("dubai", "AED")];
  book.entries = [entry("a", "expense", 100, "chase"), entry("b", "expense", 800, "hdfc"), entry("c", "transfer", 50, "chase", { to: "hdfc", toAmount: 4100 }), entry("d", "expense", 40, "dubai"), entry("e", "income", 10, "nre")];
  book.budget.sections = [{ id: "s", name: "Food", fixed: false, lines: [{ category: "groceries", amount: 300 }] }, { id: "i", name: "Food", fixed: false, country: "IN", lines: [{ category: "groceries", amount: 8000 }] }];
  return book;
};

describe("the list of countries", () => {
  it("gives every country a currency we know, and every currency a home", () => {
    expect(COUNTRIES.size).toBeGreaterThan(240);
    for (const { currency } of COUNTRIES.values()) expect(MONEY.has(currency)).toBe(true);
    for (const { code, home, about } of MONEY.values()) {
      expect(currencyOf(home)).toBe(code);
      expect(about).toBeGreaterThan(0);
    }
    expect([flagOf("IN"), homeOf("INR"), homeOf("USD")]).toEqual(["🇮🇳", "IN", "US"]);
  });
  const swift = new URL("../../barakah-ios/Shared/Countries.swift", import.meta.url);
  it.runIf(existsSync(swift))("is the same in the iPhone app", () => {
    const text = readFileSync(swift, "utf8");
    expect(text).toContain(COUNTRY_LINES.trim());
    expect(text).toContain(MONEY_LINES.trim());
  });
});

describe("money", () => {
  it("is written and typed the way each currency is", () => {
    expect(["USD", "INR", "AED", "JPY", "KWD", "PKR"].map((x) => moneyText(x, 123456.789))).toEqual(["$123,456.79", "₹1,23,456.79", "AED\u00a0123,456.79", "¥123,457", "KWD\u00a0123,456.789", "PKR\u00a01,23,456.79"]);
    expect([typedValue("£1,200.50"), typedValue("1.2345", "KWD"), typedValue("99.6", "JPY"), typedValue("12 kg")]).toEqual([1200.5, 1.235, 100, null]);
  });
});

describe("each country on its own", () => {
  it("counts only its wallets, in its own money", () => {
    const at = (country) => dailySums(family(), rates, today, country);
    expect(countriesOf(family())).toEqual(["US", "IN", "AE"]);
    expect([at("US").currency, at("IN").currency, at("AE").currency, at("").currency]).toEqual(["USD", "INR", "AED", "USD"]);
    expect(["US", "IN", "AE", ""].map((c) => at(c).totals(at(c).entriesIn(month)).expenses)).toEqual([100, 800, 40, 120]);
    expect(at("IN").totals(at("IN").entriesIn(month)).income).toBe(800);
    expect(["US", "IN", "AE", ""].map((c) => at(c).netWorth())).toEqual([850, 4100, -40, 850 + 3300 / 80 + 10 - 10]);
  });
  it("shows money that crossed a border in both, as what left and what arrived", () => {
    const text = (country) => { const s = dailySums(family(), rates, today, country); return s.entryText(s.book.entries.find((x) => x.id === "c")); };
    expect([text("US"), text("IN"), text("")]).toEqual(["$50.00", "₹4,100.00", "$50.00"]);
    const saving = family();
    saving.wallets[1].kind = "savings";
    const s = dailySums(saving, rates, today, "IN");
    expect(s.saved(s.book.entries.find((x) => x.id === "c"))).toBe(4100);
  });
  it("keeps each country's limits, and adds them up for all", () => {
    const plan = (country) => dailySums(family(), rates, today, country).progress(month);
    expect([plan("US").planned, plan("US").spent, plan("IN").planned, plan("IN").spent]).toEqual([300, 100, 8000, 800]);
    expect([plan("AE").planned, plan("AE").other]).toEqual([0, 40]);
    const all = plan("");
    expect([all.planned, all.spent, all.other]).toEqual([400, 120, 10]);
    expect(all.sections.map((s) => s.name)).toEqual(["Food, USA", "Food, India"]);
  });
  it("changes no figure when the countries are written down or totals change currency", () => {
    const before = family();
    const after = family();
    settle(after, rates);
    expect(after.wallets.map((w) => w.country)).toEqual(["US", "IN", "IN", "AE"]);
    showIn(after, "INR", rates);
    for (const c of ["US", "IN", "AE"]) {
      const [a, b] = [before, after].map((book) => dailySums(book, rates, today, c).progress(month));
      expect([b.planned, b.spent, b.left]).toEqual([a.planned, a.spent, a.left]);
    }
    expect(dailySums(after, rates, today).totals(after.entries).expenses).toBe(120 * 80);
    expect(checkDailyBook(after).problem).toBeUndefined();
  });
  it("leaves a book with one country as it always was", () => {
    const book = freshBook();
    book.wallets = [wallet("chase", "USD")];
    book.budget.sections = [{ id: "s", name: "Food", fixed: false, lines: [{ category: "groceries", amount: 300 }] }];
    expect(dailySums(book, rates, today, "US").country).toBe("");
    showIn(book, "INR", rates);
    expect([book.budget.sections[0].lines[0].amount, sectionCountry(book, book.budget.sections[0]), book.settings.countries]).toEqual([24000, "US", undefined]);
  });
  it("starts a new entry in the country on the screen", () => {
    expect(["IN", "AE"].map((c) => usualWallet(family(), c).id)).toEqual(["hdfc", "dubai"]);
  });
});

describe("a file with other currencies", () => {
  it("makes wallets in the right money and country", () => {
    const file = readImport("Date,Type,Amount,Currency,Category,Wallet,Country,In net worth\n,Wallet,10,AED,,Emirates,UAE,no\n,Wallet,5,USD,,NRE dollars,India,yes\n2026-12-01,Expense,-7.5,AED,Taxi,Emirates,,");
    const { book, added } = importInto(file, freshBook());
    expect(added).toBe(1);
    expect(book.wallets.map((w) => [w.name, w.currency, w.country, w.opening, w.inNetWorth])).toEqual([["Emirates", "AED", "AE", 10, false], ["NRE dollars", "USD", "IN", 5, true]]);
    expect(checkDailyBook(book).problem).toBeUndefined();
  });
});

describe("exchange rates", () => {
  afterEach(() => { vi.unstubAllGlobals(); forgetRates(); });
  const real = () => Object.fromEntries([...MONEY.values()].map((x) => [x.code, x.about]));
  it("asks once, keeps the answer, and drops numbers that cannot be right", async () => {
    const ask = vi.fn(async () => Response.json({ rates: { ...real(), INR: 90, EUR: 900, XXX: 3 } }));
    vi.stubGlobal("fetch", ask);
    const [one, two] = await Promise.all([liveRates(1), liveRates(1)]);
    expect(one).toBe(two);
    expect([one.INR, one.EUR, one.XXX]).toEqual([90, undefined, undefined]);
    await liveRates(1000);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0][0]).toBe("https://open.er-api.com/v6/latest/USD");
  });
  it("keeps the last good rates when the service is down", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
    expect(await liveRates(1)).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ rates: real() })));
    const day = 24 * 3600 * 1000;
    expect((await liveRates(day)).AED).toBeGreaterThan(3);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
    expect((await liveRates(3 * day)).AED).toBeGreaterThan(3);
  });
});
