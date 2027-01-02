import { describe, expect, it } from "vitest";
import { dailySums } from "../src/daily/book.js";
import { feedFamily } from "../src/daily/familyInvest.js";
import { normalizeState } from "../src/model.js";
import { copyOffer, dropMetal, freezeZakat, keepZakat, priceMetals, settleCarried, zakatSavingsSaid, zakatSheetOf, zakatYearsNote } from "../src/zakatYear.js";
import { keepInvestShared, prepareLedgerForCloud } from "../lib/ledgerCloud.js";

const wallet = (id, kind, more = {}) => ({ id, name: id, kind, icon: "x", color: "#111111", currency: "USD", country: "US", opening: 0, inNetWorth: true, archived: false, ...more });
const entry = (id, type, amount, on, from, more = {}) => ({ id, type, amount, wallet: from, category: type === "transfer" ? "transfer" : "pay", note: "", date: on, ...more });
const book = (share, more = {}) => ({
  version: 1, groups: [{ id: "g", name: "Income", color: "#111111", type: "income" }], categories: [{ id: "pay", name: "Salary", group: "g", icon: "x" }, { id: "transfer", name: "Transfer", group: "g", icon: "x" }],
  bills: [], budget: { sections: [] }, settings: { currency: "USD", ...(share === undefined ? {} : { zakat: { share } }) },
  wallets: [wallet("bank", "savings", { opening: 60000 }), wallet("Stocks", "investing", { invest: "stocks", opening: 12000, start: 9000 }), wallet("india", "savings", { country: "IN", currency: "INR", opening: 500000 })],
  entries: [entry("a", "income", 40000, "2026-05-01", "bank"), entry("s", "transfer", 1000, "2026-06-01", "bank", { to: "Stocks" })], ...more,
});
const family = (rules) => normalizeState({ homes: ["US", "IN"], years: { 2025: { summary: { fxRate: 100 } }, 2026: { summary: { fxRate: 100 } }, 2027: { summary: { fxRate: 100 }, ...(rules ? { zakatRules: rules } : {}) } } });
const feed = (state, its, member = "m1", more = {}) => feedFamily(state, { book: its, sums: dailySums(its, { USD: 1, INR: 100 }, "2027-01-01"), member, role: "owner", ...more });
const row = (sheet, id) => sheet.rows.find((r) => r.category === id)?.amount ?? 0;

describe("2027 counts what people have, less the new money of the year", () => {
  it("adds the countries up, takes the new money off both together, and counts what was put in", () => {
    const state = family();
    feed(state, book(true));
    const sheet = zakatSheetOf(state, "2027");
    // 99,000 and 5,00,000 rupees in banks, 10,000 put in, less 40,000 new.
    expect([row(sheet, "cash"), row(sheet, "stocks"), sheet.savings.off, sheet.total, sheet.due]).toEqual([104000, 10000, 40000, 74000, 1850]);
  });
  it("counts what investments are worth when that is chosen", () => {
    const state = family({ investBy: "worth" });
    feed(state, book(true));
    expect([row(zakatSheetOf(state, "2027"), "stocks"), zakatSheetOf(state, "2027").total]).toEqual([13000, 77000]);
  });
  it("money sent to another country is not new", () => {
    const its = book(true);
    its.entries.push(entry("y", "transfer", 5000, "2026-08-01", "bank", { to: "india", toAmount: 500000 }));
    const state = family();
    feed(state, its);
    expect(zakatSheetOf(state, "2027").total).toBe(74000);
  });
  it("takes nothing off when more was spent than came in, and is never below zero", () => {
    const state = family();
    feed(state, { ...book(true), entries: [entry("e", "expense", 10000, "2026-07-01", "bank")] });
    expect([zakatSheetOf(state, "2027").savings.off, zakatSheetOf(state, "2027").total]).toEqual([0, 64000]);
    const other = family();
    feed(other, { ...book(true), wallets: [wallet("bank", "savings", { opening: -500 })], entries: [entry("a", "income", 800, "2026-07-01", "bank")] });
    expect(zakatSheetOf(other, "2027").total).toBe(0);
  });
  it("new money never comes off gold or what another person has", () => {
    const state = family();
    state.years["2026"].zakatAssets = [{ id: "g", category: "gold", label: "Gold", amount: 800, currency: "USD", country: "US", manual: true, grams: 10, liveRatePerGram: 100, adjustedRatePerGram: 80, adjustPercent: 80, karat: "24", notes: "", counts: null }];
    feed(state, { ...book(true), wallets: [wallet("bank", "savings")], entries: [entry("a", "income", 800, "2026-07-01", "bank")] });
    feed(state, { ...book(true), entries: [], wallets: [wallet("own", "savings", { opening: 1000 })] }, "m2");
    expect(zakatSheetOf(state, "2027").total).toBe(1800);
  });
  it("counts this year's new money only when the household chooses that, and says both", () => {
    const state = family({ newMoney: "count" });
    feed(state, book(true));
    const sheet = zakatSheetOf(state, "2027"), said = zakatSavingsSaid(state, "2027", sheet);
    expect([sheet.total, sheet.savings.off, sheet.savings.fresh]).toEqual([114000, 0, 40000]);
    expect([said.newMoney, said.newWays, said.fresh.total]).toEqual(["count", { out: "$1,850", count: "$2,850" }, "$40,000"]);
    expect(said.about.diagrams.counts.map((x) => x.id)).not.toContain("fresh");
    expect(freezeZakat(state, "2027", { today: "2027-02-08" })).toBe("");
    const frozen = zakatSheetOf(state, "2027");
    expect([frozen.due, frozen.savings.off, frozen.savings.fresh]).toEqual([2850, 0, 40000]);
  });
  it("an app that does not know the choice keeps it", () => {
    const state = family({ newMoney: "count" });
    const before = prepareLedgerForCloud(state), sent = structuredClone(before);
    delete sent.years["2027"].zakatRules.newMoney;
    expect(keepZakat(before, sent, { name: "O", role: "owner" }).ledger.years["2027"].zakatRules.newMoney).toBe("count");
  });
  it("reads the same in rupees", () => {
    const state = family();
    feed(state, book(true));
    expect(zakatSheetOf(state, "2027", "INR").due).toBe(185000);
  });
  it("takes debts off, and a typed amount counts beside the wallets", () => {
    const its = book(true);
    its.wallets.push(wallet("Visa", "debt", { opening: -900 }));
    const state = family();
    state.years["2027"].zakatAssets = [{ id: "h", category: "cash", label: "Cash", amount: 100, currency: "USD", country: "US", manual: true, notes: "", counts: null, grams: 0, liveRatePerGram: 0, adjustedRatePerGram: null, adjustPercent: null, karat: "" }];
    feed(state, its);
    expect([zakatSheetOf(state, "2027").debts, zakatSheetOf(state, "2027").total]).toEqual([900, 73200]);
  });
  it("explains itself: the lines add up and every diagram bar is between nothing and the whole", () => {
    const state = family();
    feed(state, book(true));
    const said = zakatSavingsSaid(state, "2027", zakatSheetOf(state, "2027"));
    expect([said.cash.total, said.invest.total, said.fresh.total, said.fresh.saved]).toEqual(["$104,000", "$10,000", "$40,000", "$40,000"]);
    for (const bar of [...said.about.diagrams.counts, ...said.about.diagrams.fresh]) expect(bar.size >= 0 && bar.size <= 1).toBe(true);
    expect(said.about.diagrams.counts.at(-1).text).toBe("$74,000");
  });
});

describe("odd households", () => {
  it("lines still add up when one person is overdrawn and only a part of shares counts", () => {
    const state = family({ longTerm: 30 });
    const its = book(true);
    its.wallets.push(wallet("ira", "retirement", { opening: 500, start: 400 }));
    its.settings.zakat.include = ["ira"];
    feed(state, its);
    feed(state, { ...book(true), entries: [], wallets: [wallet("short", "savings", { opening: -2000 })] }, "m2");
    const sheet = zakatSheetOf(state, "2027"), bars = zakatSavingsSaid(state, "2027", sheet).about.diagrams.counts;
    const shown = bars.map((x) => Number(x.text.replace(/[$,]/g, "").replace("−", "-")));
    expect(bars.map((x) => x.id)).toEqual(["cash", "invest", "metals", "included", "fresh", "debts", "total"]);
    expect(shown.slice(0, -1).reduce((a, b) => a + b, 0)).toBeCloseTo(shown.at(-1), 2);
    expect([shown[0], shown[3]]).toEqual([102000, 400]);
    const said = zakatSavingsSaid(state, "2027", sheet), dollars = (x) => Number(x.replace(/[$,]/g, ""));
    expect(said.invest.counts, "the line shows the part that counts, as the picture does").toBe(bars[1].text);
    expect(dollars(said.invest.counts)).toBeCloseTo(dollars(said.invest.total) * 0.3, 2);
    expect(said.about.invest.join(" ")).toContain("30% counts");
    const all = family(); feed(all, book(true));
    expect(zakatSavingsSaid(all, "2027", zakatSheetOf(all, "2027")).invest.counts).toBe("");
  });
  it("sixty people in twelve countries, rates missing, never give a figure that is not one", () => {
    const codes = ["US", "IN", "AE", "KW", "GB", "CA", "SA", "QA", "PK", "BD", "MY", "TR"];
    const state = normalizeState({ homes: codes, years: { 2026: {}, 2027: {} } });
    const one = (i) => Object.fromEntries(codes.map((c) => [c, { cash: 100 + i, debts: { cards: { owed: 10, off: 10 } }, sent: { [codes[i % 12]]: 5 }, flow: { in: 20, out: 10, away: 0, cross: 0, fresh: 10 } }]));
    state.zakatMoney = { 2027: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`m${i}`, { year: 2027, from: "2026-02-18", to: "2027-02-07", day: "2027-02-08", on: "2027-01-01", homes: one(i) }])) };
    const saved = normalizeState(prepareLedgerForCloud(state));
    for (const code of ["USD", "INR", "KWD"]) {
      const sheet = zakatSheetOf(saved, "2027", code);
      expect([sheet.total, sheet.due, sheet.own].every((x) => Number.isFinite(x) && x > 0)).toBe(true);
      expect(JSON.stringify(zakatSavingsSaid(saved, "2027", sheet))).not.toMatch(/NaN|Infinity|undefined/);
    }
    expect(zakatSheetOf(saved, "2027").savings.people).toBe(60);
    expect(freezeZakat(saved, "2027", { today: "2027-02-08" })).toBe("");
  });
  it("a choice about new money changes no year before 2027", () => {
    const [plain, asked] = [family(), family()];
    for (const id of ["2025", "2026"]) asked.years[id].zakatRules = { newMoney: "count" };
    for (const s of [plain, asked]) feed(s, book(true));
    for (const id of ["2025", "2026"]) expect({ ...zakatSheetOf(asked, id), rules: null }).toEqual({ ...zakatSheetOf(plain, id), rules: null });
  });
  it("a year that was deleted keeps nobody's sums", () => {
    const state = family();
    feed(state, book(true));
    delete state.years["2027"];
    expect(normalizeState(prepareLedgerForCloud(state)).zakatMoney).toBeUndefined();
  });
  it("a wallet made private leaves the sums of the years before too", () => {
    const state = normalizeState({ homes: ["US", "IN"], years: { 2027: { summary: { fxRate: 100 } }, 2028: { summary: { fxRate: 100 } } } });
    const its = book(true), at = (today, more = {}) => feedFamily(state, { book: its, sums: dailySums(its, { USD: 1, INR: 100 }, today), member: "m1", role: "owner", ...more });
    at("2027-12-31"); at("2028-01-02");
    const was = structuredClone(state.zakatMoney["2027"]);
    at("2028-01-03");
    expect(state.zakatMoney["2027"]).toEqual(was);
    at("2028-01-03", { hidden: new Set(["india"]), forget: true });
    expect([state.zakatMoney["2027"].m1.homes.IN, state.zakatMoney["2027"].m1.part, state.zakatMoney["2027"].m1.homes.US.cash]).toEqual([undefined, true, was.m1.homes.US.cash]);
  });
});

describe("gold and silver", () => {
  const gold = { id: "g", category: "gold", label: "Gold", amount: 800, currency: "USD", country: "US", manual: true, grams: 10, liveRatePerGram: 100, adjustedRatePerGram: 80, adjustPercent: 80, karat: "24", notes: "", counts: null };
  const with27 = (own = []) => { const state = family(); state.years["2026"].zakatAssets = [gold]; state.years["2027"].zakatAssets = own; feed(state, { ...book(true), entries: [], wallets: [wallet("bank", "savings", { opening: 1 })] }); return state; };
  it("carry over by themselves until this year has its own", () => {
    expect(row(zakatSheetOf(with27(), "2027"), "gold")).toBe(800);
    expect(row(zakatSheetOf(with27([{ ...gold, amount: 0, grams: 0 }]), "2027"), "gold")).toBe(0);
  });
  it("take today's price, keep the share, and leave out what was bought this year", () => {
    const state = with27([{ ...gold, newGrams: 4 }]);
    expect(priceMetals(state, "2027", { gold: 200 }).ok).toBe(true);
    expect(state.years["2027"].zakatAssets[0]).toMatchObject({ amount: 960, liveRatePerGram: 200, adjustPercent: 80 });
  });
  it("one of two can be changed or deleted without losing the other, and a deleted one does not come back", () => {
    const state = with27();
    state.years["2026"].zakatAssets.push({ ...gold, id: "h", country: "IN", amount: 400, grams: 5 });
    settleCarried(state, "2027", "gold");
    const [a, b] = state.years["2027"].zakatAssets.map((x) => x.id);
    dropMetal(state, "2027", a);
    expect(zakatSheetOf(state, "2027").own).toBe(401);
    dropMetal(state, "2027", b);
    expect(zakatSheetOf(state, "2027").own).toBe(1);
    expect(state.years["2026"].zakatAssets.length).toBe(2);
  });
  it("bought this year count too where new money counts", () => {
    const state = with27([{ ...gold, newGrams: 4, amount: 480 }]);
    expect(row(zakatSheetOf(state, "2027"), "gold")).toBe(480);
    state.years["2027"].zakatRules = { newMoney: "count" };
    expect(row(zakatSheetOf(state, "2027"), "gold")).toBe(800);
  });
  it("that were all bought this year are there to see, and count the year after", () => {
    const state = with27([{ ...gold, newGrams: 10, amount: 0 }]);
    expect(zakatSavingsSaid(state, "2027", zakatSheetOf(state, "2027")).metals.rows).toMatchObject([{ id: "g", grams: 10, newGrams: 10, counts: "$0" }]);
    const next = normalizeState({ ...state, years: { ...state.years, 2028: { summary: { fxRate: 100 } } } });
    feedFamily(next, { book: book(true), sums: dailySums(book(true), { USD: 1, INR: 100 }, "2028-01-01"), member: "m1", role: "owner" });
    expect(row(zakatSheetOf(next, "2028"), "gold")).toBe(800);
  });
  it("do not come over by themselves into a year nobody shares in, where copying last year's is offered", () => {
    const state = family();
    state.years["2026"].zakatAssets = [gold];
    settleCarried(state, "2027", "gold");
    expect(state.years["2027"].zakatAssets).toEqual([]);
    expect(copyOffer(state, "2027").rows).toHaveLength(1);
  });
  it("keep their own price and new grams when an older app saves the same figures, and not when a figure changed", () => {
    const before = prepareLedgerForCloud(with27([{ ...gold, ownPrice: true, newGrams: 4, amount: 480 }]));
    const older = (change) => { const sent = structuredClone(before), [a] = sent.years["2027"].zakatAssets; delete a.ownPrice; delete a.newGrams; Object.assign(a, change); return keepZakat(before, sent, { name: "O", role: "owner" }).ledger.years["2027"].zakatAssets[0]; };
    expect(older({ notes: "Ring" })).toMatchObject({ ownPrice: true, newGrams: 4, notes: "Ring" });
    expect(older({ amount: 800 })).not.toHaveProperty("newGrams");
  });
  it("keep a price typed by hand, and never touch a frozen year", () => {
    const own = with27([{ ...gold, ownPrice: true }]);
    expect(priceMetals(own, "2027", { gold: 200 }).ok).toBe(false);
    const state = with27();
    expect(priceMetals(state, "2027", { gold: 200 }).ok).toBe(true);
    expect([state.years["2026"].zakatAssets[0].amount, state.years["2027"].zakatAssets[0].amount]).toEqual([800, 1600]);
    expect(freezeZakat(state, "2027", { today: "2027-02-08" })).toBe("");
    expect(priceMetals(state, "2027", { gold: 300 }).ok).toBe(false);
  });
});

describe("only with a yes, and only sums", () => {
  it("says nothing without a yes, and the year counts as it did", () => {
    const [state, plain] = [family(), family()];
    for (const its of [book(), book(false)]) feed(state, its);
    expect(state.zakatMoney).toBeUndefined();
    feed(plain, book());
    expect(zakatSheetOf(state, "2027").savings).toBeNull();
    expect(zakatSheetOf(state, "2027").due).toBe(zakatSheetOf(plain, "2027").due);
  });
  it("takes it out again when they change their mind, and leaves the others'", () => {
    const state = family();
    feed(state, book(true));
    feed(state, book(true), "m2");
    feed(state, book(false));
    expect(Object.keys(state.zakatMoney["2027"])).toEqual(["m2"]);
  });
  it("sends no wallet, note or transaction", () => {
    const state = family();
    feed(state, book(true));
    expect(JSON.stringify(state.zakatMoney)).not.toMatch(/bank|india|Salary|"a"|"s"/);
  });
  it("leaves 2026 and earlier alone", () => {
    const [state, was] = [family(), family()];
    feed(was, book());
    const before = zakatSheetOf(was, "2026");
    feed(state, book(true));
    expect(zakatSheetOf(state, "2026")).toEqual(before);
  });
  it("nobody can write it from a device, and an old app cannot wipe it", () => {
    const state = family();
    feed(state, book(true));
    const forged = { ...prepareLedgerForCloud(state), zakatMoney: { 2027: { m1: { ...state.zakatMoney["2027"].m1, homes: { US: { cash: 1 } } } } } };
    expect(keepInvestShared(state, forged).zakatMoney).toEqual(state.zakatMoney);
    const { zakatMoney: _none, ...old } = forged;
    expect(keepInvestShared(state, old).zakatMoney).toEqual(state.zakatMoney);
    expect(keepInvestShared({ homes: ["US"] }, forged).zakatMoney).toBeUndefined();
  });
  it("survives being saved and read", () => {
    const state = family();
    feed(state, book(true));
    expect(normalizeState(prepareLedgerForCloud(state)).zakatMoney).toEqual(state.zakatMoney);
  });
});

describe("freezing", () => {
  it("keeps the figures and the details whatever Daily does next, and the server agrees with them", () => {
    const state = family();
    feed(state, book(true));
    const before = prepareLedgerForCloud(state);
    const sent = normalizeState(structuredClone(before));
    expect(freezeZakat(sent, "2027", { today: "2027-02-08" })).toBe("");
    const { ledger, kept } = keepZakat(before, prepareLedgerForCloud(sent), { name: "O", role: "owner" });
    expect(kept).toEqual([]);
    const frozen = normalizeState(ledger);
    const was = zakatSheetOf(frozen, "2027");
    feed(frozen, { ...book(true), entries: [] });
    feed(frozen, book(false));
    const now = zakatSheetOf(frozen, "2027");
    expect([now.due, now.savings]).toEqual([was.due, was.savings]);
    expect([now.due, now.savings.homes.length]).toEqual([1850, 2]);
  });
  it("does not say that an earlier year is skipped", () => {
    const state = family();
    expect(zakatYearsNote(state, "2027")).toMatch(/skipped/);
    feed(state, book(true));
    expect(zakatYearsNote(state, "2027")).toBe("");
  });
});
