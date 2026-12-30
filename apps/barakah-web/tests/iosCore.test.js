import { readFileSync } from "node:fs";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { readWorkbook } from "../src/readWorkbook.js";
import { webCipher } from "../src/officeCipher.js";
import { openWorkbook } from "../src/officeLock.js";
import { createContext, runInContext } from "node:vm";
import { beforeEach, describe, expect, it } from "vitest";
import { LEDGER } from "../e2e/household.js";
import { IOS_CORE, bundleIosCore } from "../scripts/build-ios-core.mjs";
import { inr, usd, yearMetrics } from "../src/calc.js";
import { buildCsvExport, buildExcelSheets } from "../src/exportFormats.js";
import { makeWorkbook } from "../src/workbook.js";
import { freshBook } from "../src/daily/book.js";
import { normalizeState } from "../src/model.js";
import { resolveZakatSheet } from "../src/zakat.js";

const committed = readFileSync(IOS_CORE, "utf8");
let core;
beforeEach(() => {
  // Only what Apple's engine has: no window, process, fetch or crypto.
  const context = createContext({});
  runInContext(committed, context);
  core = context.LedgerCore;
  core.load(JSON.stringify(LEDGER));
});
const find = (list, id) => list.find((x) => x.id === id);
async function apply(intent) {
  core.apply(JSON.stringify(intent));
  await new Promise((resolve) => setTimeout(resolve));
  return JSON.parse(core.applyResult());
}

describe("iPhone app calculations", () => {
  it("is built from the current website code (run: node scripts/build-ios-core.mjs)", async () => {
    expect(await bundleIosCore()).toBe(committed);
  });

  it("shows the website's totals in both currencies", () => {
    const m = yearMetrics(normalizeState(LEDGER).years["2026"]);
    const dollars = JSON.parse(core.dashboard("2026", "USD"));
    expect(find(dollars.totals, "income").value).toBe(usd(Math.round(m.incomeUsd + m.usaIncomeUsd)));
    expect(find(dollars.totals, "net").value).toBe(usd(Math.round(m.net)));
    expect(find(dollars.totals, "expenses")).toMatchObject({ upIsGood: false });
    expect(dollars.previousYear).toBe("2025");
    const rupees = JSON.parse(core.dashboard("2026", "INR"));
    expect(find(rupees.totals, "savings").value).toBe(inr(Math.round(m.savings * m.fx)));
    expect(JSON.parse(core.dashboard("2024", "USD")).totals[0].change).toBeNull();
  });

  it("splits each home's income into left, spent and invested", () => {
    const m = yearMetrics(normalizeState(LEDGER).years["2026"]);
    const { flow, homes } = JSON.parse(core.dashboard("2026", "USD"));
    expect(homes.map((h) => h.id)).toEqual(["US", "IN"]);
    expect(flow.earned).toBe(usd(Math.round(m.incomeUsd + m.usaIncomeUsd)));
    expect(find(flow.parts, "net").value).toBe(usd(Math.round(m.net)));
    expect(flow.parts.reduce((total, p) => total + p.share, 0)).toBeCloseTo(1, 3);
    expect(find(homes[0].flow.parts, "expenses").share).toBeCloseTo(m.usa / m.usaIncomeUsd, 6);
    expect(find(homes[1].flow.parts, "invest")?.share ?? 0).toBeCloseTo(m.indiaInvestUsd / m.incomeUsd, 6);
  });

  it("shows overspending as more than all of the income, with nothing left", async () => {
    await apply({ action: "txn_add", kind: "usa-expense", yearId: "2026", payload: { label: "Car", amount: 900000, category: "other" } });
    const { flow } = JSON.parse(core.dashboard("2026", "USD"));
    expect(find(flow.parts, "expenses").share).toBeGreaterThan(1);
    expect(find(flow.parts, "net")).toBeUndefined();
  });

  it.each([["US", "usd"], ["IN", "inr"]])("saves every kind of entry for %s under a category it knows", async (country) => {
    for (const type of ["expense", "income", "fixed", "invest"]) {
      const { kind, categories } = JSON.parse(core.transactions("2026", country, type));
      const { id } = JSON.parse(core.guess("Monthly thing", kind));
      expect(categories.map((c) => c.id)).toContain(id);
      expect((await apply({ action: "txn_add", kind, yearId: "2026", payload: { label: "Monthly thing", amount: 12.5, category: id } })).ok).toBe(true);
      expect(JSON.parse(core.transactions("2026", country, type)).rows.filter((r) => r.label === "Monthly thing")).toHaveLength(1);
    }
  });

  it("adds up spending by category, with unknown names under one Other", () => {
    const { homes, history } = JSON.parse(core.dashboard("2026", "USD"));
    const ids = homes[0].categories.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    const spent = LEDGER.years["2026"].usaItems.reduce((total, i) => total + i.amount, 0);
    expect(homes[0].categories.reduce((total, c) => total + c.amount, 0)).toBeCloseTo(spent, 2);
    expect(history.map((h) => h.year)).toEqual(["2024", "2025", "2026"]);
    expect(history[2].homes.US.expenses).toBeCloseTo(spent, 2);
  });

  it("picks the website's category for words said to Siri", () => {
    expect(JSON.parse(core.guess("Netflix", "usa-expense"))).toMatchObject({ id: "subscriptions" });
    expect(JSON.parse(core.guess("Masjid", "expense"))).toMatchObject({ id: "mosque" });
    expect(JSON.parse(core.guess("Something new", "usa-expense")).id).toBe("other");
    for (const home of ["US", "IN"]) {
      const { kind } = JSON.parse(core.transactions("2026", home, "fixed"));
      expect(JSON.parse(core.guess("Something new", kind)).id).toBe("fixed");
    }
  });

  it("adds, edits and deletes only the chosen entry", async () => {
    const list = () => JSON.parse(core.transactions("2025", "US", "expense"));
    const before = list().rows;
    expect((await apply({ action: "txn_add", kind: "usa-expense", yearId: "2025", payload: { label: "Tea", amount: 4.5, category: "shopping" } })).ok).toBe(true);
    const tea = list().rows.find((r) => r.label === "Tea");
    expect(tea).toMatchObject({ value: usd(4.5), category: "shopping" });
    await apply({ action: "txn_edit", kind: "usa-expense", yearId: "2025", payload: { id: tea.id, label: "Chai", amount: 5, category: "shopping" } });
    expect(find(list().rows, tea.id)).toMatchObject({ label: "Chai", amount: 5 });
    await apply({ action: "txn_delete", kind: "usa-expense", yearId: "2025", payload: { id: tea.id } });
    expect(list().rows).toEqual(before);
    expect(await apply({ action: "txn_add", kind: "usa-expense", yearId: "2025", payload: { label: "", amount: 1 } })).toEqual({ ok: false, message: "Enter a description" });
  });

  it("shows the website's zakat, and follows the chosen years", async () => {
    const ledger = normalizeState(LEDGER);
    const prior = Object.keys(ledger.years).filter((id) => id < "2026").sort().map((id) => ledger.years[id]);
    const sheetFor = (priorYears, displayCurrency) =>
      resolveZakatSheet({ year: ledger.years["2026"], priorYears, previousYear: priorYears.at(-1), displayCurrency });
    const all = JSON.parse(core.zakat("2026", "USD"));
    expect(all.due).toBe(usd(sheetFor(prior, "USD").due));
    expect(JSON.parse(core.zakat("2026", "INR")).total).toBe(inr(sheetFor(prior, "INR").total));
    expect(all.years.every((y) => y.counted)).toBe(true);

    const pick = prior.at(-1).id;
    expect((await apply({ action: "zakat_years", yearId: "2026", payload: { ids: [pick] } })).ok).toBe(true);
    const one = JSON.parse(core.zakat("2026", "USD"));
    expect(one.years.filter((y) => y.counted).map((y) => y.id)).toEqual([pick]);
    expect(one.due).toBe(usd(sheetFor([prior.at(-1)], "USD").due));
    await apply({ action: "zakat_years", yearId: "2026", payload: { ids: prior.map((y) => y.id) } });
    expect(JSON.parse(core.ledger()).years["2026"].zakatPriorYearIds).toBeNull();
  });

  it("sets the monthly investment target for one home only", async () => {
    const target = (home) => JSON.parse(core.transactions("2026", home, "invest")).target;
    const india = target("IN");
    expect((await apply({ action: "invest_target_set", yearId: "2026", payload: { monthlyInvestUsd: 250.5 } })).ok).toBe(true);
    expect(target("US")).toEqual({ amount: 250.5, month: usd(250.5), year: usd(3006) });
    expect(target("IN")).toEqual(india);
    expect((await apply({ action: "invest_target_set", yearId: "2026", payload: { monthlyInvestUsd: -1 } })).ok).toBe(false);
    expect(JSON.parse(core.transactions("2026", "US", "expense")).target).toBeNull();
  });

  it("lists an entry under Other when its own category is gone", async () => {
    await apply({ action: "txn_add", kind: "usa-expense", yearId: "2025", payload: { label: "Kite", amount: 2, category: "other" } });
    const ledger = JSON.parse(core.ledger());
    ledger.years["2025"].usaItems.find((r) => r.label === "Kite").category = "custom-gone";
    core.load(JSON.stringify(ledger));
    const kite = JSON.parse(core.transactions("2025", "US", "expense")).rows.find((r) => r.label === "Kite");
    expect(kite).toMatchObject({ shownAs: "other", categoryLabel: "Other" });
  });

  it("totals only the entries on screen in the same way as the whole list", () => {
    for (const home of ["US", "IN"]) {
      const all = JSON.parse(core.transactions("2026", home, "expense"));
      const amount = all.rows.reduce((n, r) => n + r.amount, 0);
      expect(JSON.parse(core.subtotal("2026", home, amount))).toEqual({ total: all.total, otherTotal: all.otherTotal });
    }
  });

  it("values gold by karat and saves it as a zakat asset", async () => {
    const gold = JSON.parse(core.metal("gold", 100, "22", 10, 90));
    expect(gold).toEqual({ rate: 91.6667, adjusted: 82.5, amount: 825 });
    expect(JSON.parse(core.metal("silver", 2, "24", 50, 100)).amount).toBe(100);
    const payload = { category: "silver", label: "Silver", amount: 100, currency: "USD", country: "US", grams: 50, liveRatePerGram: 2, adjustedRatePerGram: 2, adjustPercent: 100 };
    expect((await apply({ action: "zakat_asset_add", yearId: "2025", payload })).ok).toBe(true);
    const silver = () => find(JSON.parse(core.zakat("2025", "USD")).assets.map((a) => ({ ...a, id: a.category, saved: a.id })), "silver");
    expect(silver()).toMatchObject({ manual: true, metal: true, amount: 100, grams: 50, rate: 2 });
    expect((await apply({ action: "zakat_asset_delete", yearId: "2025", payload: { id: silver().saved, category: "silver" } })).ok).toBe(true);
    expect(silver()).toMatchObject({ manual: false, amount: 0 });
  });

  it("counts metal saved without a percentage at its whole price", async () => {
    const percent = async (rates) => {
      const payload = { category: "silver", label: "Silver", amount: 100, currency: "USD", country: "US", grams: 50, liveRatePerGram: 2, ...rates };
      expect((await apply({ action: "zakat_asset_add", yearId: "2025", payload })).ok).toBe(true);
      const { id, percent } = JSON.parse(core.zakat("2025", "USD")).assets.find((a) => a.category === "silver");
      expect((await apply({ action: "zakat_asset_delete", yearId: "2025", payload: { id, category: "silver" } })).ok).toBe(true);
      return percent;
    };
    expect(await percent({ adjustedRatePerGram: null, adjustPercent: null })).toBe(100);
    expect(await percent({})).toBe(100);
    expect(await percent({ adjustedRatePerGram: 1.8, adjustPercent: null })).toBe(90);
    expect(await percent({ adjustedRatePerGram: 1.7, adjustPercent: 85 })).toBe(85);
  });

  it("adds the year up like the website's Total page", async () => {
    const m = yearMetrics(normalizeState(LEDGER).years["2026"]);
    const total = JSON.parse(core.total("2026"));
    expect(total).toMatchObject({ rate: m.fx, savings: usd(Math.round(m.savings)), net: usd(Math.round(m.net)), frozen: false });
    const [usa, india] = total.homes;
    expect(usa).toMatchObject({ income: usd(Math.round(m.usaTxn.income)), expenses: usd(Math.round(m.usaTxn.expenses)), result: usd(Math.round(m.usaTxn.amount)), kind: m.usaTxn.kind });
    expect(india).toMatchObject({ income: inr(Math.round(m.indiaTxn.income)), result: inr(Math.round(m.indiaTxn.amount)), investedUsd: usd(Math.round(m.indiaInvestUsd)) });
    const invested = normalizeState(LEDGER).years["2026"].indiaInvestItems.reduce((n, r) => n + r.amount, 0);
    expect(invested).toBeGreaterThan(0);
    expect(india.invested).toBe(inr(Math.round(invested)));
    // The app's words for a home depend on these exact values.
    for (const home of total.homes) expect(["income", "expense", "balanced"]).toContain(home.kind);
    expect((await apply({ action: "fx_freeze", yearId: "2026", payload: { frozen: true } })).ok).toBe(true);
    expect((await apply({ action: "fx_set", yearId: "2026", payload: { fxRate: 90 } })).ok).toBe(false);
    expect(JSON.parse(core.total("2026")).frozen).toBe(true);
    expect(JSON.parse(core.activity())[0].message).toContain("2026");
  });

  it("exports the same files as the website", () => {
    const state = normalizeState(LEDGER);
    expect(core.csv("2026")).toBe(buildCsvExport(state, "2026"));
    expect(JSON.parse(core.excel("2026")).map(({ name, rows }) => [name, rows])).toEqual(JSON.parse(JSON.stringify(buildExcelSheets(state, "2026"))));
    expect(core.pdf(JSON.stringify({ scope: "latest", yearId: "2026", currency: "USD" }))).toContain("2026");
  });

  it("makes a whole Barakah Excel and brings its years back, with nothing but Apple's engine", () => {
    const book = freshBook();
    book.wallets.push({ id: "w1", name: "Cash", currency: "USD", opening: 0, kind: "spending", inNetWorth: true, archived: false, color: "#145C5F", icon: "cash" });
    book.entries.push({ id: "e1", date: "2026-12-01", type: "expense", amount: 5, wallet: "w1", category: book.categories[0].id });
    const pages = JSON.parse(core.wholeExcel(JSON.stringify(book))).map(({ name, rows }) => [name, rows]);
    expect(pages.map(([name]) => name)).toEqual(expect.arrayContaining(["About", "2026 Summary", "Daily", "Barakah data"]));
    const file = Buffer.from(makeWorkbook(pages)).toString("base64");
    const read = JSON.parse(core.readExcel(file));
    expect(read.kind).toBe("whole");
    expect(read.daily.entries).toHaveLength(1);
    expect(read.plan.years.map((y) => y.id)).toEqual(["2024", "2025", "2026"]);
    expect(read.plan.years.every((y) => y.here)).toBe(true);
    const before = core.csv("2026");
    expect(JSON.parse(core.bringYears(file, JSON.stringify({ years: ["2026"], replace: false })))).toMatchObject({ added: [], replaced: [], kept: ["2026"] });
    const brought = JSON.parse(core.bringYears(file, JSON.stringify({ years: ["2026"], replace: true })));
    expect(brought.replaced).toEqual(["2026"]);
    expect(Object.keys(brought.ledger.years)).toEqual(["2024", "2025", "2026"]);
    expect(brought.ledger.ownerPassHash).toBeUndefined();
    expect(core.csv("2026")).toBe(before);
    expect(core.dailyTable(JSON.stringify(book))).toContain("Cash");
  });

  it("locks an Excel file with the iPhone's cipher, and the website opens it, and the other way round", async () => {
    // Stands in for CryptoKit and CommonCrypto, the way LedgerCore.swift gives them.
    const b64 = (x) => Buffer.from(x).toString("base64");
    const raw = (x) => Buffer.from(x, "base64");
    const aes = (key, iv, data, lock) => {
      const c = (lock ? createCipheriv : createDecipheriv)("aes-256-cbc", raw(key), raw(iv));
      c.setAutoPadding(false);
      return b64(Buffer.concat([c.update(raw(data)), c.final()]));
    };
    const context = createContext({});
    runInContext(committed, context);
    context.NativeCipher = {
      random: (n) => b64(randomBytes(n)),
      sha512: (x) => b64(createHash("sha512").update(raw(x)).digest()),
      hmac512: (k, x) => b64(createHmac("sha512", raw(k)).update(raw(x)).digest()),
      aes,
      spin: (salt, pw, count) => {
        let h = createHash("sha512").update(Buffer.concat([raw(salt), raw(pw)])).digest();
        for (let i = 0; i < count; i += 1) {
          const n = Buffer.alloc(4);
          n.writeUInt32LE(i);
          h = createHash("sha512").update(Buffer.concat([n, h])).digest();
        }
        return b64(h);
      },
    };
    const phone = context.LedgerCore;
    phone.load(JSON.stringify(LEDGER));
    const plain = makeWorkbook([["Summary", [["Field", "Value"], ["Income", 4200.5]]]]);
    const password = ["phone", "test", "only"].join("-");
    phone.lockExcel(b64(plain), password);
    await new Promise((resolve) => setTimeout(resolve));
    const locked = JSON.parse(phone.lockResult());
    expect(locked.ok).toBe(true);
    expect(readWorkbook(await openWorkbook(raw(locked.file), password, webCipher))).toEqual(readWorkbook(plain));
    phone.openExcel(locked.file, "wrong-password");
    await new Promise((resolve) => setTimeout(resolve));
    expect(JSON.parse(phone.lockResult())).toEqual({ ok: false, problem: "That password is not right for this file." });
    phone.openExcel(locked.file, password);
    await new Promise((resolve) => setTimeout(resolve));
    expect(raw(JSON.parse(phone.lockResult()).file)).toEqual(Buffer.from(plain));
  }, 60_000);

  it("reads any other Excel file as pages for the Daily import, and says plainly what it cannot read", () => {
    const file = Buffer.from(makeWorkbook([["For import", [["Date", "Amount"], ["2026-12-01", -4]]]])).toString("base64");
    expect(JSON.parse(core.readExcel(file))).toEqual({ kind: "pages", pages: [{ name: "For import", csv: "Date,Amount\n2026-12-01,-4" }] });
    expect(JSON.parse(core.readExcel(Buffer.from("date,amount").toString("base64")))).toEqual({ kind: "problem", problem: "This is not an Excel file." });
  });

  it("restores a backup, and refuses other files", async () => {
    const backup = JSON.parse(core.ledger());
    const before = core.csv("2026");
    await apply({ action: "txn_add", kind: "usa-expense", yearId: "2026", payload: { label: "Car", amount: 9, category: "other" } });
    for (const ledger of [null, {}, { years: {} }, { years: [] }]) {
      expect((await apply({ action: "restore", yearId: "2026", payload: { ledger } })).ok).toBe(false);
    }
    expect(core.csv("2026")).not.toBe(before);
    expect((await apply({ action: "restore", yearId: "2026", payload: { ledger: { ...backup, ownerPassHash: "x" } } })).ok).toBe(true);
    expect(core.csv("2026")).toBe(before);
    expect(JSON.parse(core.ledger()).ownerPassHash || "").toBe("");
  });

  it("adds years and categories, and copies entries from an earlier year", async () => {
    expect((await apply({ action: "year_add", yearId: "2026", payload: { yearId: "2027" } })).ok).toBe(true);
    expect(JSON.parse(core.years()).years[0]).toBe("2027");
    const [earlier] = JSON.parse(core.earlier("2027", "usa-expense"));
    expect(earlier.id).toBe("2026");
    const payload = { sourceYearId: "2026", lineIds: [earlier.rows[0].id], includeAmounts: true };
    expect((await apply({ action: "bring_from_prior", kind: "usa-expense", yearId: "2027", payload: { ...payload, kind: "usa-expense" } })).ok).toBe(true);
    expect(JSON.parse(core.transactions("2027", "US", "expense")).rows).toMatchObject([{ label: earlier.rows[0].label, value: earlier.rows[0].value }]);
    const after = JSON.parse(core.earlier("2027", "usa-expense"))[0].rows;
    expect(after.map((r) => r.here)).toEqual(after.map((_, i) => i === 0));
    expect((await apply({ action: "category_add", yearId: "2027", payload: { type: "expense", label: "Camping" } })).ok).toBe(true);
    const list = JSON.parse(core.customCategories()).find((c) => c.type === "expense");
    const added = list.rows.find((c) => c.label === "Camping");
    expect((await apply({ action: "category_remove", yearId: "2027", payload: { type: "expense", id: added.id } })).ok).toBe(true);
    expect(JSON.parse(core.languages()).length).toBe(8);
  });
});

describe("iPhone investments chosen in Year", () => {
  it("switches a home to chosen, adds a repeating line, and refuses an add for a home Daily works out", async () => {
    const yearId = JSON.parse(core.years()).years[0];
    const refused = await apply({ action: "invest_add", yearId, payload: { country: "US", label: "401(k)", amount: 100, category: "401k", month: 1, repeat: false, today: "2026-12-24" } });
    expect(refused.ok).toBe(false);
    expect((await apply({ action: "invest_source", payload: { country: "US", chosen: true } })).ok).toBe(true);
    expect(JSON.parse(core.transactions(yearId, "US", "invest")).chosen).toBe(true);
    const added = await apply({ action: "invest_add", yearId, payload: { country: "US", label: "401(k)", amount: 100, category: "401k", month: 11, repeat: true, today: `${yearId}-12-24` } });
    expect(added.ok).toBe(true);
    const lines = JSON.parse(core.ledger()).years[yearId];
    expect(JSON.stringify(lines)).toContain("401(k)");
    expect((await apply({ action: "invest_add", yearId, payload: { country: "US", label: " ", amount: 100, today: "2026-12-24" } })).ok).toBe(false);
    expect((await apply({ action: "invest_source", payload: { country: "ZZ", chosen: true } })).ok).toBe(false);
  });
});
