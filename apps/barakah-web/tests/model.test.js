import { describe, expect, it } from "vitest";
import {
  applyTxnLinePatch,
  formatTxnDate,
  normalizeItem,
  normalizeState,
  normalizeTimestamp,
  parseTxnAddForm,
  sanitizeId,
  txnDateTitle,
  txnLineDate,
} from "../src/model.js";

describe("sanitizeId", () => {
  it("strips unsafe characters and limits length", () => {
    expect(sanitizeId('abc"onclick=x')).toBe("abconclickx");
    expect(sanitizeId("<script>")).toMatch(/^[a-zA-Z0-9_-]*$/);
    expect(sanitizeId("a".repeat(100)).length).toBe(64);
  });

  it("falls back when empty", () => {
    expect(sanitizeId("", "fallback")).toBe("fallback");
    expect(sanitizeId("!!!")).toBeTruthy();
  });
});

describe("normalizeItem", () => {
  it("sanitizes ids and coerces amounts", () => {
    const item = normalizeItem({
      id: 'evil"id',
      label: "Tea",
      amount: "12.5",
      category: "food",
      createdAt: "2026-01-15T10:00:00.000Z",
      updatedAt: "not-a-date",
    });
    expect(item.id).toBe("evilid");
    expect(item.amount).toBe(12.5);
    expect(item.label).toBe("Tea");
    expect(item.category).toBe("food");
    expect(item.createdAt).toBe("2026-01-15T10:00:00.000Z");
    expect(item.updatedAt).toBe("2026-01-15T10:00:00.000Z");
  });
});

describe("txn dates", () => {
  it("normalizes timestamps and formats display", () => {
    expect(normalizeTimestamp("nope")).toBeNull();
    expect(normalizeTimestamp("2026-03-01T08:00:00.000Z")).toBe("2026-03-01T08:00:00.000Z");
    expect(formatTxnDate(null)).toBe("—");
    expect(formatTxnDate("2026-03-01T18:00:00.000Z")).toMatch(/2026/);
    expect(txnDateTitle({ createdAt: null, updatedAt: null })).toMatch(/No date/i);
  });

  it("table date uses createdAt only — not updatedAt", () => {
    expect(
      txnLineDate({
        createdAt: "2026-01-10T12:00:00.000Z",
        updatedAt: "2026-11-20T12:00:00.000Z",
      })
    ).toBe("2026-01-10T12:00:00.000Z");
    expect(txnLineDate({ updatedAt: "2026-11-20T12:00:00.000Z" })).toBeNull();
    expect(formatTxnDate(txnLineDate({ createdAt: null }))).toBe("—");
  });

  it("editing one line does not move sibling timestamps", () => {
    const list = [
      {
        id: "a",
        label: "Pureit",
        amount: 3200,
        category: "home",
        createdAt: "2026-01-05T00:00:00.000Z",
        updatedAt: "2026-01-05T00:00:00.000Z",
      },
      {
        id: "b",
        label: "ITR filing",
        amount: 675,
        category: "other",
        createdAt: "2026-02-01T00:00:00.000Z",
        updatedAt: "2026-02-01T00:00:00.000Z",
      },
      {
        id: "c",
        label: "Visa",
        amount: 100,
        category: "travel",
        createdAt: null,
        updatedAt: null,
      },
    ];
    const stamp = "2026-11-20T08:00:00.000Z";
    const patched = applyTxnLinePatch(list, "b", {
      label: "ITR filing",
      amount: 700,
      category: "other",
      createdAt: list[1].createdAt || stamp,
      updatedAt: stamp,
    });
    expect(patched.id).toBe("b");
    expect(patched.amount).toBe(700);
    expect(patched.createdAt).toBe("2026-02-01T00:00:00.000Z");
    expect(patched.updatedAt).toBe(stamp);
    expect(txnLineDate(patched)).toBe("2026-02-01T00:00:00.000Z");

    expect(list[0].createdAt).toBe("2026-01-05T00:00:00.000Z");
    expect(list[0].updatedAt).toBe("2026-01-05T00:00:00.000Z");
    expect(list[0].amount).toBe(3200);
    expect(list[2].createdAt).toBeNull();
    expect(list[2].updatedAt).toBeNull();
    expect(list.filter((x) => x.updatedAt === stamp)).toHaveLength(1);
  });
});

describe("normalizeState", () => {
  it("fills blank years and clamps role", () => {
    const state = normalizeState({ role: "hacker", years: {} });
    expect(state.role).toBe("owner");
    const year = new Date().getFullYear();
    expect(Object.keys(state.years).sort()).toEqual([year - 2, year - 1, year].map(String));
  });

  it("preserves per-year fxFrozen lock", () => {
    const state = normalizeState({
      activeYear: "2026",
      years: {
        2025: { summary: { fxRate: 88 } },
        2026: { fxFrozen: true, summary: { fxRate: 90 } },
      },
    });
    expect(state.years["2026"].fxFrozen).toBe(true);
    expect(state.years["2025"].fxFrozen).toBe(false);
  });

  it("normalizes nested items safely", () => {
    const state = normalizeState({
      activeYear: "2026",
      years: {
        2026: {
          items: [{ id: 'x"><img', label: "Flight", amount: 100 }],
        },
      },
    });
    expect(state.years["2026"].items[0].id).toBe("ximg");
  });

  it("migrates summary USA expenses into usaItems when empty", () => {
    const state = normalizeState({
      activeYear: "2026",
      years: {
        2026: {
          summary: { usaExpenses: 1200, fxRate: 90 },
          usaItems: [],
        },
      },
    });
    expect(state.years["2026"].usaItems).toHaveLength(1);
    expect(state.years["2026"].usaItems[0].amount).toBe(1200);
    expect(state.years["2026"].usaIncome).toEqual([]);
  });

  it("migrates year-total investments into invest item lists", () => {
    const state = normalizeState({
      activeYear: "2026",
      years: {
        2026: {
          summary: { indiaInvestInr: 612000, usaInvest: 3700, fxRate: 90 },
        },
      },
    });
    expect(state.years["2026"].indiaInvestItems[0].amount).toBe(612000);
    expect(state.years["2026"].usaInvestItems[0].amount).toBe(3700);
  });

  it("migrates year-total zakat into an India expense line", () => {
    const state = normalizeState({
      activeYear: "2026",
      years: {
        2026: {
          summary: { zakatInr: 368420, fxRate: 90 },
          items: [],
        },
      },
    });
    const zakat = state.years["2026"].items.find((i) => i.id === "migrated-zakat");
    expect(zakat).toMatchObject({ amount: 368420, category: "zakat" });
    expect(state.years["2026"].summary.zakatInr).toBe(0);
  });

  it("does not inject migrated-zakat when an expense already has zakat category", () => {
    const state = normalizeState({
      activeYear: "2026",
      years: {
        2026: {
          summary: { zakatInr: 368420, fxRate: 90 },
          items: [
            {
              id: "paid-zakat",
              label: "Zakat paid",
              amount: 50000,
              category: "zakat",
            },
          ],
        },
      },
    });
    const year = state.years["2026"];
    expect(year.items.some((i) => i.id === "migrated-zakat")).toBe(false);
    expect(year.items.filter((i) => i.category === "zakat")).toHaveLength(1);
    expect(year.items.find((i) => i.id === "paid-zakat").amount).toBe(50000);
    expect(year.summary.zakatInr).toBe(0);
  });

  it("migrates legacy global fixed lines and invest targets into each year", () => {
    const state = normalizeState({
      activeYear: "2026",
      monthlyInvestInr: 5000,
      monthlyInvestUsd: 200,
      indiaFixed: [{ id: "wifi", label: "Wi-Fi", amount: 800, category: "fixed" }],
      usaFixed: [{ id: "xfinity", label: "Xfinity", amount: 90, category: "fixed" }],
      years: {
        2025: { summary: { fxRate: 90 } },
        2026: { summary: { fxRate: 90 } },
      },
    });
    expect(state.years["2025"].indiaFixed[0].label).toBe("Wi-Fi");
    expect(state.years["2026"].usaFixed[0].amount).toBe(90);
    expect(state.years["2026"].monthlyInvestInr).toBe(5000);
    expect(state.years["2025"].monthlyInvestUsd).toBe(200);
    // Globals cleared after migrate
    expect(state.indiaFixed).toEqual([]);
    expect(state.monthlyInvestInr).toBe(0);
  });

  it("keeps per-year fixed lists independent once present", () => {
    const state = normalizeState({
      activeYear: "2026",
      indiaFixed: [{ id: "legacy", label: "Legacy", amount: 1, category: "fixed" }],
      years: {
        2026: {
          indiaFixed: [{ id: "rent", label: "Rent", amount: 2000, category: "fixed" }],
          monthlyInvestInr: 1000,
          summary: { fxRate: 90 },
        },
      },
    });
    expect(state.years["2026"].indiaFixed).toHaveLength(1);
    expect(state.years["2026"].indiaFixed[0].label).toBe("Rent");
    expect(state.years["2026"].monthlyInvestInr).toBe(1000);
  });
});

describe("parseTxnAddForm", () => {
  it("requires description and positive amount", () => {
    expect(parseTxnAddForm({ label: "  ", amount: 10 }).ok).toBe(false);
    expect(parseTxnAddForm({ label: "Tea", amount: 0 }).error).toMatch(/greater than 0/i);
    expect(parseTxnAddForm({ label: "Tea", amount: -1 }).ok).toBe(false);
  });

  it("allowlists category and defaults by kind", () => {
    const expense = parseTxnAddForm({
      label: "Amazon",
      category: "nope",
      amount: 120,
      kind: "expense",
    });
    expect(expense.ok).toBe(true);
    expect(expense.item.category).toBe("other");
    expect(expense.item.label).toBe("Amazon");

    const income = parseTxnAddForm({
      label: "Refund",
      category: "shopping",
      amount: 50,
      kind: "income",
    });
    expect(income.item.category).toBe("income");

    const remapped = parseTxnAddForm({
      label: "Prime",
      category: "income",
      amount: 10,
      kind: "expense",
    });
    expect(remapped.item.category).toBe("other");
  });
});
