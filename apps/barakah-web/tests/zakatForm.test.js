import { readFileSync } from "node:fs";
import { expect, it, describe } from "vitest";
import * as calc from "../src/calc.js";
import * as countries from "../src/countries.js";
import * as homes from "../src/homes.js";
import * as metals from "../src/metals.js";
import * as zakat from "../src/zakat.js";
import { ZAKAT_BY_SAVINGS } from "../src/daily/zakatMoney.js";

/** The website's own form, run on a page made of plain objects: main.js cannot be loaded without a browser. */
const source = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
const cut = (from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));
const code = cut("function zakatAssetsList(year)", "async function priceNisab(");
const prices = { gold: 150, silver: 2 };

function page(year, zakatCurrency = "USD") {
  const parts = {};
  const said = [];
  const make = () => {
    const heard = {};
    return {
      value: "", dataset: {}, hidden: false, focus() {}, select() {}, setCustomValidity() {}, reportValidity() {},
      addEventListener: (type, run) => (heard[type] ??= []).push(run),
      fire: (type) => Promise.all((heard[type] || []).map((run) => run({ preventDefault() {}, stopPropagation() {}, target: { closest: () => null } }))),
      set innerHTML(html) { this.value = /<option value="([^"]*)" selected/.exec(html)?.[1] ?? ""; },
    };
  };
  const query = (name) => (parts[name] ??= make());
  const field = (name) => query(`[data-zakat-asset="${name}"]`);
  const host = {
    dataset: {}, addEventListener() {}, remove() {}, querySelector: query,
    set innerHTML(html) {
      for (const [, name, value] of html.matchAll(/<input data-zakat-asset="([^"]+)"[^>]*?value="([^"]*)"/g)) field(name).value = value;
      for (const [, name, options] of html.matchAll(/<select data-zakat-asset="([^"]+)"[^>]*>([^]*?)<\/select>/g))
        field(name).value = /<option value="([^"]*)" selected/.exec(options)?.[1] ?? /<option value="([^"]*)"/.exec(options)?.[1] ?? "";
    },
  };
  const rate = async ({ metal, karat, currency, perDollar }) => {
    const pure = prices[metal] * (currency === "USD" ? 1 : perDollar);
    return { ratePerGram24k: pure, ratePerGram: metal === "gold" ? metals.rateForKarat(pure, karat) : pure };
  };
  const given = {
    ...calc, ...countries, ...homes, ...metals, ...zakat, ZAKAT_BY_SAVINGS,
    state: { homes: ["US", "IN"], years: { 2026: year }, customCategories: { zakat: [] } },
    document: { createElement: () => host, body: { appendChild() {} }, querySelector: () => null }, zakatCurrency,
    viewer: () => false, closeTxnModals() {}, closeZakatDeleteModal() {}, activeYear: () => year, homeWith: (c) => (c === "INR" ? "IN" : "US"),
    escapeHtml: String, escapeAttr: String, applyDataCss() {}, uid: () => Math.random().toString(36).slice(2), persist() {}, toast: (x) => said.push(x), render() {}, openAuthModal() {},
    fetchMetalRatePerGram: rate,
  };
  const names = Object.keys(given).filter((name) => name !== "default");
  // eslint-disable-next-line no-new-func -- the project's own source, read from disk
  const made = new Function(...names, `${code}\nreturn { open: openZakatAssetModal, remove: confirmZakatDelete };`)(...names.map((name) => given[name]));
  return {
    said, field, remove: made.remove,
    open: (opts = {}) => { for (const name of Object.keys(parts)) delete parts[name]; host.dataset = {}; made.open(opts); },
    set: async (name, value, type = "change") => { field(name).value = value; await field(name).fire(type); await new Promise((done) => setTimeout(done)); },
    look: () => query("[data-action='zakat-fetch-metal']").fire("click"),
    save: () => query("form").fire("submit"),
  };
}
const year = (zakatAssets = []) => ({ id: "2026", zakatAssets, summary: { fxRate: 90 } });
const cash = () => ({ id: "c1", category: "cash", amount: 9000, currency: "USD", country: "US", manual: true, notes: "" });

describe("the website's zakat form", () => {
  it("opens with the saved value, and keeps it when only the note changes", async () => {
    const y = year([cash()]);
    const p = page(y);
    p.open({ item: y.zakatAssets[0], row: { id: "c1", category: "cash" } });
    expect(p.field("amount").value).toBe("9000");
    p.field("notes").value = "checked";
    await p.save();
    expect(y.zakatAssets).toMatchObject([{ id: "c1", amount: 9000, notes: "checked" }]);
  });
  it("keeps a typed value when the currency changes", async () => {
    const p = page(year());
    p.open();
    await p.set("category", "cash");
    p.field("amount").value = "5000";
    await p.set("currency", "INR");
    expect(p.field("amount").value).toBe("5000");
  });
  it("opens a filled-in value in the currency on show", async () => {
    const y = year();
    const p = page(y, "INR");
    p.open({ row: { category: "cash", label: "Cash", amount: 900000, currency: "USD", country: "", manual: false } });
    await p.save();
    expect(y.zakatAssets).toMatchObject([{ category: "cash", amount: 900000, currency: "INR", country: "IN" }]);
  });
  it("never uses the price of gold for silver, or dollars for rupees", async () => {
    const [a, b] = [year(), year()];
    for (const [y, name, value] of [[a, "category", "silver"], [b, "currency", "INR"]]) {
      const p = page(y);
      p.open();
      p.field("grams").value = "100";
      await p.look();
      await p.set(name, value);
      await p.save();
    }
    expect(a.zakatAssets).toMatchObject([{ category: "silver", amount: 200, liveRatePerGram: 2 }]);
    expect(b.zakatAssets).toMatchObject([{ category: "gold", currency: "INR", amount: 1350000 }]);
  });
  it("does not carry a rate someone typed into another currency", async () => {
    const p = page(year());
    p.open();
    await p.look();
    await p.set("adjust-pct", "custom");
    await p.set("adjust-rate", "120", "input");
    await p.set("currency", "INR");
    expect(p.field("adjust-rate").value).toBe("");
  });
  it("asks for the price before it saves a weight as worth nothing", async () => {
    const y = year();
    const p = page(y);
    p.open();
    p.field("grams").value = "100";
    await p.save();
    expect(y.zakatAssets).toEqual([]);
    expect(p.said.at(-1)).toMatch(/price/);
  });
  it("keeps the value of gold saved without a weight", async () => {
    const y = year([{ id: "g1", category: "gold", amount: 700, currency: "USD", country: "US", manual: true, karat: "24" }]);
    const p = page(y);
    p.open({ item: y.zakatAssets[0] });
    await p.save();
    expect(y.zakatAssets).toMatchObject([{ id: "g1", amount: 700 }]);
  });
  it("adds a second one of the same kind beside the first", async () => {
    const y = year();
    const p = page(y);
    for (const [grams, karat] of [["100", "22"], ["40", "18"]]) {
      p.open();
      p.field("karat").value = karat;
      p.field("grams").value = grams;
      await p.look();
      await p.save();
    }
    expect(y.zakatAssets.map((x) => [x.grams, x.karat, x.amount])).toEqual([[100, "22", 13750], [40, "18", 4500]]);
    expect(new Set(y.zakatAssets.map((x) => x.id)).size).toBe(2);
  });
  it("deletes one of two, and clears the last one to zero", () => {
    const y = year([cash(), { ...cash(), id: "c2", amount: 50 }]);
    const p = page(y);
    p.remove({ category: "cash", label: "Cash", id: "c1" }, y.zakatAssets[0]);
    expect(y.zakatAssets).toMatchObject([{ id: "c2", amount: 50 }]);
    p.remove({ category: "cash", label: "Cash", id: "c2" }, y.zakatAssets[0]);
    expect(y.zakatAssets).toMatchObject([{ id: "c2", amount: 0, notes: "Cleared" }]);
  });
  it("marks a new Investments value as leaving out what has its own row, and an old one never", async () => {
    const [fresh, old] = [year(), year([{ ...cash(), id: "i1", category: "investments" }])];
    let p = page(fresh);
    p.open({ row: { category: "investments", label: "Other investments", amount: 600, manual: false } });
    await p.save();
    expect(fresh.zakatAssets[0].apart).toBe(true);
    p = page(old);
    p.open({ item: old.zakatAssets[0] });
    await p.save();
    expect(old.zakatAssets[0].apart).toBeUndefined();
  });
});

describe("the pages around it", () => {
  it("open and delete the row that was pressed, not the first of its kind", () => {
    for (const action of ["zakat-edit", "zakat-delete"]) expect(cut(`if (action === "${action}")`, "return;")).toContain("(id && r.id === id)");
  });
  it("never save an exchange rate of nothing", () => {
    // eslint-disable-next-line no-new-func -- the project's own source, read from disk
    const run = new Function("t", "year", "saved", `
      const setsRates = () => true, toast = () => {}, validateAmount = () => null, syncFxDerived = () => {}, refreshDerivedSummaryInputs = () => {}, persist = () => saved.push(1); let rateTyped;
      (() => { ${cut("if (t.dataset.summary) {", 'const row = t.closest(".line-item')} })();`);
    for (const value of ["", "0", "-3", "abc"]) {
      const [y, saved] = [{ id: "2026", summary: { fxRate: 95 } }, []];
      run({ value, dataset: { summary: "fxRate" } }, y, saved);
      expect([y.summary.fxRate, saved.length]).toEqual([95, 0]);
    }
    const y = { id: "2026", summary: { fxRate: 95 } };
    run({ value: "96.5", dataset: { summary: "fxRate" } }, y, []);
    expect(y.summary.fxRate).toBe(96.5);
  });
});
