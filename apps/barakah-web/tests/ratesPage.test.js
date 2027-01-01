import { describe, expect, it } from "vitest";
import { ratesLine, ratesPage, rateWords } from "../src/figures.js";
import { rateIn } from "../src/homes.js";
import { normalizeState } from "../src/model.js";
import { ratesPageHtml } from "../src/pages.js";
import { spaceHtml } from "../src/settings/pages.js";

const NOW = new Date().getFullYear();
const TWELVE = ["US", "IN", "GB", "AE", "JP", "KW", "CA", "AU", "SA", "TR", "DE", "PK"];
const RATES = { GBP: 0.74, AED: 3.6725, JPY: 151.234, KWD: 0.306543, CAD: 1.38, AUD: 1.52, SAR: 3.75, TRY: 41.27, EUR: 0.8612, PKR: 281.5 };
/** A made-up book: last year's rates stay as they are, the year before's are frozen. */
const book = (homes) => normalizeState({
  homes, activeYear: String(NOW),
  years: Object.fromEntries([NOW - 2, NOW - 1, NOW].map((y) => [y, { id: String(y), label: String(y), summary: { fxRate: 93.53 }, rates: { ...RATES }, fxFrozen: y === NOW - 2 }])),
});
const page = (state, year, owner = true) => ratesPageHtml({ page: ratesPage(state, String(year), owner), owner });

describe("Currencies and rates", () => {
  it("says in one line under the totals how a year's rates stand", () => {
    const many = book(TWELVE), two = book(["US", "IN"]);
    expect(ratesLine(many, String(NOW))).toBe(`${NOW} rates: follow today, 11 currencies`);
    expect(ratesLine(two, String(NOW))).toBe(`${NOW} rates: follow today, 1 currency`);
    expect(ratesLine(many, String(NOW - 1))).toBe(`${NOW - 1} rates: stay as they are, 11 currencies`);
    expect(ratesLine(many, String(NOW - 2))).toBe(`${NOW - 2} rates: frozen, 11 currencies`);
    expect(ratesLine(book(["US"]), String(NOW))).toBe("");
  });

  it("says at the end of Family and Zakat only the rate of the year on the page", () => {
    const two = book(["US", "IN"]);
    two.years[NOW - 1].summary.fxRate = 88.68; two.years[NOW - 2].summary.fxRate = 84.43;
    expect(rateWords(two, String(NOW))).toBe("1 USD = ₹93.53 INR today.");
    expect(rateWords(two, String(NOW - 1))).toBe(`1 USD = ₹88.68 INR in ${NOW - 1}, as set in Currencies and rates.`);
    expect(rateWords(two, String(NOW - 2), "zakat")).toBe(`1 USD = ₹84.43 INR in ${NOW - 2}, as set in Currencies and rates.`);
    two.years[NOW].fxFrozen = true;
    expect(rateWords(two, String(NOW))).toBe(`1 USD = ₹93.53 INR in ${NOW}, as set in Currencies and rates.`);
    expect(rateWords(book(["US"]), String(NOW))).toBe("");
    expect(rateWords(two, "1999")).toBe("");
  });

  it("keeps the rate a frozen Zakat was frozen with, though the year's moves on", () => {
    const two = book(["US", "IN"]), id = String(NOW - 1);
    two.years[id].zakatFrozen = { rates: { INR: 80 }, years: [], rows: [] };
    expect(rateWords(two, id, "zakat")).toBe(`1 USD = ₹80 INR, frozen with Zakat for ${id}.`);
    expect(rateWords(two, id)).toBe(`1 USD = ₹93.53 INR in ${id}, as set in Currencies and rates.`);
  });

  it("has a row with a flag and the stored rate for each of 12 countries' currencies, rupees first", () => {
    const state = book(TWELVE), { rates } = ratesPage(state, String(NOW), true);
    expect(rates.map((r) => r.currency)).toEqual(["INR", "GBP", "AED", "JPY", "KWD", "CAD", "AUD", "SAR", "TRY", "EUR", "PKR"]);
    expect(rates[0]).toMatchObject({ flag: "🇮🇳", shown: "$1 = ₹93.53" });
    expect(rates.find((r) => r.currency === "KWD").shown).toMatch(/^\$1 = KWD\s0\.306543$/);
    for (const r of rates) expect(r.rate, r.currency).toBe(rateIn(state.years[NOW], r.currency));
    expect(rates.find((r) => r.find.includes("germany")).currency).toBe("EUR");
    // Several countries with the euro share its own flag.
    expect(ratesPage(book(["US", "DE", "FR"]), String(NOW), true).rates.at(-1).flag).toBe("🇪🇺");
  });

  it("names every year, each frozen or not, and searches only a long list", () => {
    const html = page(book(TWELVE), NOW);
    for (const words of [`${NOW}, not frozen`, `${NOW - 1}, not frozen`, `${NOW - 2}, frozen`]) expect(html).toContain(`>${words}<`);
    expect(html).toContain("rates-search");
    expect(page(book(["US", "IN", "GB"]), NOW)).not.toContain("rates-search");
  });

  it("offers today's rates only where they can be looked up, and changes only to the owner", () => {
    const state = book(TWELVE);
    expect(page(state, NOW)).toContain("Get today's rates");
    expect(page(state, NOW)).toContain('data-action="freeze-fx"');
    expect(page(state, NOW - 1)).not.toContain("fetch-fx");
    expect(page(state, NOW - 1)).toContain('id="rate-GBP"');
    expect(page(state, NOW - 2)).toContain('data-action="unfreeze-fx"');
    expect(page(state, NOW - 2)).not.toMatch(/fetch-fx|type="number"/);
    for (const y of [NOW, NOW - 1, NOW - 2]) expect(page(state, y, false)).not.toMatch(/<button|type="number"/);
  });

  it("is listed in Settings only where there is a rate", () => {
    const menu = (hidden) => spaceHtml({ space: "settings", role: "viewer", wanted: {}, hidden, person: "", body: () => "" });
    expect(menu([])).toMatch(/Currencies and rates[\s\S]*Reports and backup/);
    expect(menu(["rates"])).not.toContain("Currencies and rates");
    expect(page(book(["US"]), NOW)).toContain("Your household keeps only US dollars");
  });
});
