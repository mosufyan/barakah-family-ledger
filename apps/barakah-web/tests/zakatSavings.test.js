import { describe, expect, it } from "vitest";
import { dailySums } from "../src/daily/book.js";
import { feedFamily } from "../src/daily/familyInvest.js";
import { normalizeState } from "../src/model.js";
import { freezeZakat, keepZakat, zakatSheetOf, zakatYearsNote } from "../src/zakatYear.js";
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

describe("2027 counts what people have, less what they saved this year", () => {
  it("adds the countries up and takes off this year's savings and what was put in", () => {
    const state = family();
    feed(state, book(true));
    const sheet = zakatSheetOf(state, "2027");
    // US: 99,000 in the bank less 39,000 saved there. India: 5,00,000 rupees at 100.
    expect(row(sheet, "cash")).toBe(65000);
    expect(row(sheet, "stocks")).toBe(12000);
    expect([sheet.total, sheet.due]).toEqual([77000, 1925]);
    expect(sheet.savings.cash).toEqual([{ country: "US", currency: "USD", now: 99000, saved: 39000 }, { country: "IN", currency: "INR", now: 500000, saved: 0 }]);
    expect([sheet.savings.now, sheet.savings.saved, sheet.savings.counts]).toEqual([104000, 39000, 65000]);
  });
  it("is one total: what India lost comes off what the USA saved, and money sent there is no saving", () => {
    const its = book(true);
    its.entries.push(entry("x", "expense", 200000, "2026-07-01", "india"), entry("y", "transfer", 5000, "2026-08-01", "bank", { to: "india", toAmount: 500000 }));
    const state = family();
    feed(state, its);
    const { savings } = zakatSheetOf(state, "2027");
    // 94,000 and 8,000 today. 34,000 more in the USA and 3,000 more in India is 37,000 saved.
    expect([savings.now, savings.saved, savings.counts]).toEqual([102000, 37000, 65000]);
    its.entries.push(entry("z", "expense", 700000, "2026-09-01", "india"));
    feed(state, its);
    const after = zakatSheetOf(state, "2027").savings;
    expect([after.now, after.saved, after.counts]).toEqual([95000, 30000, 65000]);
  });
  it("takes nothing off when there is less than a year ago, and is never below zero", () => {
    const less = { ...book(true), entries: [entry("e", "expense", 10000, "2026-07-01", "bank")] };
    const state = family();
    feed(state, less);
    expect(zakatSheetOf(state, "2027").savings).toMatchObject({ now: 55000, saved: 0, counts: 55000 });
    const fresh = { ...book(true), wallets: [wallet("bank", "savings", { opening: -500 })], entries: [entry("a", "income", 800, "2026-07-01", "bank")] };
    const other = family();
    feed(other, fresh);
    expect(zakatSheetOf(other, "2027").savings).toMatchObject({ now: 300, saved: 300, counts: 0 });
  });
  it("counts what was put in when that is chosen", () => {
    const state = family({ investBy: "invested" });
    feed(state, book(true));
    expect(row(zakatSheetOf(state, "2027"), "stocks")).toBe(9000);
  });
  it("reads the same in rupees", () => {
    const state = family();
    feed(state, book(true));
    expect(zakatSheetOf(state, "2027", "INR").due).toBe(192500);
  });
  it("a gold wallet is beside the other investments, not in the row typed by weight", () => {
    const its = book(true);
    its.wallets.push(wallet("Gold", "investing", { invest: "gold", opening: 700, start: 500 }));
    const state = family();
    feed(state, its);
    const sheet = zakatSheetOf(state, "2027");
    expect([row(sheet, "gold"), row(sheet, "investments"), sheet.total]).toEqual([0, 700, 77700]);
  });
  it("adds two people up, and one's savings never come off the other's money", () => {
    const state = family();
    feed(state, book(true));
    feed(state, { ...book(true), entries: [], wallets: [wallet("own", "savings", { opening: 1000 })] }, "m2");
    expect(row(zakatSheetOf(state, "2027"), "cash")).toBe(66000);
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
    const forged = { ...prepareLedgerForCloud(state), zakatMoney: { 2027: { m1: { ...state.zakatMoney["2027"].m1, homes: { US: { cash: { now: 1, saved: 0 } } } } } } };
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
    expect([now.due, now.savings.cash.length]).toEqual([1925, 2]);
  });
  it("does not say that an earlier year is skipped", () => {
    const state = family();
    expect(zakatYearsNote(state, "2027")).toMatch(/skipped/);
    feed(state, book(true));
    expect(zakatYearsNote(state, "2027")).toBe("");
  });
});
