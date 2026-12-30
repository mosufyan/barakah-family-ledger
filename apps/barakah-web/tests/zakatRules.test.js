import { describe, expect, it } from "vitest";
import { normalizeState } from "../src/model.js";
import { emptyYear } from "../src/seed.js";
import { NISAB_GRAMS, NISAB_STANDARDS, islamicName, nextZakatDue, normalizeZakatDue, normalizeZakatRules, resolveZakatSheet, ZAKAT_CATEGORIES, ZAKAT_GROUPS } from "../src/zakat.js";
import { applyWriteIntent } from "../lib/assistant/ledgerWrite.js";

const own = (category, amount, more = {}) => ({ id: category, category, label: category, amount, currency: "USD", country: "US", manual: true, ...more });
const sheet = (zakatAssets, zakatRules, more = {}) => resolveZakatSheet({ year: { ...emptyYear(2026), zakatAssets, zakatRules, ...more }, displayCurrency: "USD" });

describe("zakat categories", () => {
  it("each has a group, a plain rule and its own id", () => {
    const groups = new Set(ZAKAT_GROUPS.map((g) => g.id));
    expect(new Set(ZAKAT_CATEGORIES.map((c) => c.id)).size).toBe(ZAKAT_CATEGORIES.length);
    for (const c of ZAKAT_CATEGORIES) {
      expect(groups.has(c.group), c.id).toBe(true);
      expect(c.rule.length, c.id).toBeGreaterThan(10);
    }
    for (const g of groups) expect(ZAKAT_CATEGORIES.some((c) => c.group === g), g).toBe(true);
  });
});

describe("zakat rules", () => {
  it("changes nothing until someone chooses", () => {
    const s = sheet([own("stocks", 100000), own("cash", 1000)]);
    expect([s.totalUsd, s.dueUsd, s.belowNisab, s.rules]).toEqual([101000, 2525, false, null]);
  });

  it("matches the Fiqh Council's own examples", () => {
    expect(sheet([own("401k", 1000000, { counts: 24.8 })]).dueUsd).toBe(6200);
    expect(sheet([own("401k", 1000000, { counts: 8.24 })]).dueUsd).toBe(2060);
    expect(sheet([own("ira", 500000)]).dueUsd).toBe(12500);
    expect(sheet([own("stocks", 100000, { counts: 30 })]).dueUsd).toBe(750);
  });

  it("matches National Zakat Foundation Canada's example with a debt", () => {
    const s = sheet([own("cash", 24000), own("debt-loans", 20000)], { nisab: "silver", pricePerGram: 1 });
    expect([s.ownUsd, s.debtsUsd, s.totalUsd, s.dueUsd]).toEqual([24000, 20000, 4000, 100]);
  });

  it("uses the choice for long-term shares only where it belongs, and a row's own share first", () => {
    const s = sheet([own("stocks", 1000), own("ira", 1000, { counts: 50 }), own("cash", 1000), own("bonds", 1000)], { longTerm: 25 });
    expect(s.ownUsd).toBe(250 + 500 + 1000 + 1000);
  });

  it("asks nothing below the nisab, and everything at it", () => {
    const at = NISAB_GRAMS.gold * 100;
    const rules = { nisab: "gold", pricePerGram: 100 };
    expect(sheet([own("cash", at - 0.01)], rules)).toMatchObject({ belowNisab: true, dueUsd: 0 });
    expect(sheet([own("cash", at)], rules)).toMatchObject({ belowNisab: false, dueUsd: Number((at * 0.025).toFixed(2)) });
    expect(sheet([own("cash", 10)], { nisab: "gold" })).toMatchObject({ nisabUsd: 0, belowNisab: false });
  });

  it("never goes below zero, and pays harvests and finds apart", () => {
    const s = sheet([own("cash", 100), own("debt-cards", 5000), own("crops-rain", 1000), own("crops-watered", 1000), own("treasure", 100)], { nisab: "silver", pricePerGram: 1 });
    expect([s.totalUsd, s.landDueUsd, s.dueUsd]).toEqual([0, 170, 170]);
  });

  it("weighs the nisab the Hanafi way unless the household chose the rounded weights", () => {
    expect(NISAB_STANDARDS.hanafi).toMatchObject({ gold: 87.48, silver: 612.36 });
    expect(NISAB_STANDARDS.rounded).toMatchObject({ gold: 85, silver: 595 });
    expect(NISAB_GRAMS).toEqual({ gold: 87.48, silver: 612.36 });
    const cash = [own("cash", 600)];
    expect(sheet(cash, { nisab: "silver", pricePerGram: 1 })).toMatchObject({ nisabUsd: 612.36, belowNisab: true, dueUsd: 0, nisabGrams: 612.36 });
    expect(sheet(cash, { nisab: "silver", pricePerGram: 1, standard: "rounded" })).toMatchObject({ nisabUsd: 595, belowNisab: false, dueUsd: 15, nisabGrams: 595 });
  });

  it("shows what was already given this year and what is left, never below zero", () => {
    const paid = (amount) => ({ usaItems: [{ id: "z", label: "Zakat to the masjid", amount, category: "zakat" }] });
    expect(sheet([own("cash", 100000)], null, paid(1000))).toMatchObject({ dueUsd: 2500, paidUsd: 1000, leftUsd: 1500 });
    expect(sheet([own("cash", 100000)], null, paid(3000))).toMatchObject({ paidUsd: 3000, leftUsd: 0 });
    expect(sheet([own("cash", 100000)])).toMatchObject({ paidUsd: 0, leftUsd: 2500 });
  });

  it("shows zakat given in rupees as exactly what was typed, without a dollar rounding", () => {
    const year = { ...emptyYear(2026), fxRate: 92.5, fxFrozen: true, items: [{ id: "z", label: "Zakat", amount: 95000, category: "zakat" }] };
    const inr = resolveZakatSheet({ year, displayCurrency: "INR" });
    expect(inr.paid).toBeCloseTo(95000, 2);
  });

  it("counts a retirement pot after tax and the early-withdrawal penalty", () => {
    expect(sheet([own("401k", 100000, { taxPct: 22, penaltyPct: 10 })])).toMatchObject({ ownUsd: 68000, dueUsd: 1700 });
    expect(sheet([own("ira", 100000, { taxPct: 22, penaltyPct: 10 })], { longTerm: 30 }).ownUsd).toBe(68000);
    // Only retirement pots take it; anything else keeps its own share.
    expect(sheet([own("stocks", 100000, { taxPct: 22, penaltyPct: 10 })]).ownUsd).toBe(100000);
    const state = normalizeState({ years: { 2026: { ...emptyYear(2026), zakatAssets: [own("401k", 5, { taxPct: 22, penaltyPct: 99 }), own("cash", 5, { taxPct: 22 })] } } });
    expect(state.years[2026].zakatAssets.map((a) => [a.taxPct, a.penaltyPct])).toEqual([[22, undefined], [undefined, undefined]]);
  });

  it("finds the next zakat date on the Islamic or the usual calendar", () => {
    expect(normalizeZakatDue({ calendar: "islamic", month: 13, day: 1 })).toBe(null);
    expect(normalizeZakatDue({ calendar: "gregorian", month: 2, day: 30 })).toBe(null);
    expect(normalizeZakatRules({ due: { calendar: "islamic", month: 9, day: 1, more: 1 } }).due).toEqual({ calendar: "islamic", month: 9, day: 1 });
    const ramadan = nextZakatDue({ calendar: "islamic", month: 9, day: 1 }, "2026-12-22");
    expect(ramadan).toEqual({ on: "2027-02-08", islamic: { year: 1448, month: 9, day: 1 } });
    expect(islamicName(ramadan.islamic)).toBe("1 Ramadan 1448");
    // Each Islamic year comes about 11 days earlier.
    expect(nextZakatDue({ calendar: "islamic", month: 9, day: 1 }, "2027-02-09").on).toBe("2028-01-28");
    expect(nextZakatDue({ calendar: "islamic", month: 9, day: 1 }, "2027-02-08").on).toBe("2027-02-08");
    expect(nextZakatDue({ calendar: "gregorian", month: 2, day: 29 }, "2027-03-01").on).toBe("2028-02-29");
    expect(nextZakatDue({ calendar: "gregorian", month: 2, day: 29 }, "2026-12-22").on).toBe("2027-02-28");
    expect(nextZakatDue(null, "2026-12-22")).toBe(null);
  });

  it("takes a little more for a solar year", () => expect(sheet([own("cash", 100000)], { solar: true }).dueUsd).toBe(2577));

  it("keeps only sensible choices", () => {
    expect(normalizeZakatRules(null)).toBe(null);
    expect(normalizeZakatRules({ nisab: "lead", pricePerGram: -1, pricedOn: "<b>", solar: "yes", longTerm: 900 }))
      .toEqual({ nisab: "", standard: "hanafi", pricePerGram: 0, pricedOn: "", solar: false, longTerm: 100 });
    const state = normalizeState({ years: { 2026: { ...emptyYear(2026), zakatRules: { nisab: "gold", longTerm: 30 }, zakatAssets: [own("gold-jewelry", 5, { karat: "22", counts: 0 }), own("cash", 5, { counts: "x" })] } } });
    expect(state.years[2026].zakatRules).toMatchObject({ nisab: "gold", longTerm: 30 });
    expect(state.years[2026].zakatAssets.map((a) => [a.karat, a.counts])).toEqual([["22", 0], ["", null]]);
    expect(normalizeState(state).years[2026]).toEqual(state.years[2026]);
  });

  it("keeps tax and penalty through the shared way of saving, and clears them when emptied", async () => {
    const ledger = normalizeState({ years: { 2026: emptyYear(2026) } });
    const added = await applyWriteIntent(ledger, { action: "zakat_asset_add", yearId: "2026", payload: own("401k", 100, { taxPct: 22, penaltyPct: 10 }) });
    expect(added.ledger.years[2026].zakatAssets[0]).toMatchObject({ taxPct: 22, penaltyPct: 10 });
    const id = added.ledger.years[2026].zakatAssets[0].id;
    const cleared = await applyWriteIntent(added.ledger, { action: "zakat_asset_edit", yearId: "2026", payload: own("401k", 100, { id, taxPct: null, penaltyPct: "" }) });
    expect(cleared.ledger.years[2026].zakatAssets[0]).not.toHaveProperty("taxPct");
    expect(cleared.ledger.years[2026].zakatAssets[0]).not.toHaveProperty("penaltyPct");
  });

  it("keeps a row's share through the assistant's own way of saving", async () => {
    const ledger = normalizeState({ years: { 2026: emptyYear(2026) } });
    const res = await applyWriteIntent(ledger, { action: "zakat_asset_add", yearId: "2026", payload: own("401k", 100, { counts: 25 }) });
    expect(res.ledger.years[2026].zakatAssets[0]).toMatchObject({ category: "401k", counts: 25 });
  });

  it("holds for 20,000 made-up households", () => {
    let seed = 7;
    const rand = (n) => (seed = (seed * 48271) % 2147483647) % n;
    for (let i = 0; i < 20000; i++) {
      const assets = Array.from({ length: 1 + rand(6) }, (_, k) => {
        const c = ZAKAT_CATEGORIES[rand(ZAKAT_CATEGORIES.length)];
        return own(c.id, rand(10000000) / 100, { id: `a${k}`, counts: rand(3) ? null : rand(101) });
      });
      const rules = { nisab: ["", "gold", "silver"][rand(3)], pricePerGram: rand(20000) / 100, solar: !rand(2), longTerm: 1 + rand(100) };
      const s = sheet(assets, rules);
      const expected = Math.max(0, s.ownUsd - s.debtsUsd);
      expect(Math.abs(s.totalUsd - expected)).toBeLessThan(0.011);
      const money = s.nisabUsd && s.totalUsd < s.nisabUsd ? 0 : s.totalUsd * (rules.solar ? 0.02577 : 0.025);
      expect(Math.abs(s.dueUsd - money - s.landDueUsd)).toBeLessThan(0.011);
      expect(s.dueUsd).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("zakat worked out again by hand", () => {
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  // Integers only, so this shares neither code nor rounding with the app.
  const near = (a, cents, most, note) => expect(Math.abs(Math.round(a * 100) - cents), note).toBeLessThanOrEqual(most);

  it("agrees in 1,000 random households", () => {
    for (let round = 0; round < 1000; round++) {
      const rows = Array.from({ length: 1 + Math.floor(Math.random() * 12) }, (_, i) => {
        const c = pick(ZAKAT_CATEGORIES);
        return own(c.id, Math.floor(Math.random() * 5e6) / 100, { id: `r${i}`, counts: pick([null, null, 0, 25, 50, 100]) });
      });
      const rules = pick([undefined, { nisab: pick(["", "gold", "silver"]), pricePerGram: pick([1, 90, 140]), longTerm: pick([25, 30, 100]), solar: Math.random() < 0.5 }]);
      const s = sheet(rows, rules);
      const kept = normalizeZakatRules(rules);
      let wealth = 0;
      let debts = 0;
      let land = 0;
      for (const r of rows) {
        const c = ZAKAT_CATEGORIES.find((x) => x.id === r.category);
        const cents = Math.round(r.amount * 100);
        if (c.owed) debts += cents;
        else if (c.rate) land += Math.round((cents * Math.round(c.rate * 1000)) / 1000);
        else wealth += Math.round((cents * (r.counts ?? (c.longTerm && kept ? kept.longTerm : 100))) / 100);
      }
      const total = Math.max(0, wealth - debts);
      const least = kept?.nisab ? Math.round(NISAB_GRAMS[kept.nisab] * kept.pricePerGram * 100) : 0;
      const due = (total < least ? 0 : Math.round((total * (kept?.solar ? 2577 : 2500)) / 100000)) + land;
      const note = JSON.stringify({ rows, rules });
      // Half a cent may round either way on each row.
      near(s.ownUsd, wealth, rows.length, note);
      near(s.debtsUsd, debts, 0, note);
      if (Math.abs(total - least) > rows.length) near(s.dueUsd, due, rows.length + 1, note);
      expect(s.dueUsd).toBeGreaterThanOrEqual(0);
    }
  });
});
