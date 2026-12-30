import { describe, expect, it } from "vitest";
import {
  CATEGORIES,
  categoriesForKind,
  categoryMap,
  categoryMeta,
  CUSTOM_CATEGORY_ICON,
  guessCategory,
  guessCategoryForKind,
  guessIncomeCategory,
  guessInvestCategory,
  INCOME_CATEGORIES,
  INVEST_CATEGORIES,
  normalizeCustomCategory,
  parseCustomCategoryForm,
} from "../src/categories.js";
import { ZAKAT_CATEGORIES } from "../src/zakat.js";

function sortedByLabel(list) {
  return [...list].sort((a, b) =>
    String(a.label).localeCompare(String(b.label), undefined, { sensitivity: "base" })
  );
}

describe("guessCategory", () => {
  it("maps known labels", () => {
    expect(guessCategory("Zakat payment")).toBe("zakat");
    expect(guessCategory("Sadaqah gift")).toBe("sadaqah");
    expect(guessCategory("Milap donation")).toBe("sadaqah");
    expect(guessCategory("BLR flight")).toBe("travel");
    expect(guessCategory("Tanishq gold")).toBe("gold");
    expect(guessCategory("random snack")).toBe("other");
  });

  it("exposes Zakat and Sadaqah as separate expense categories", () => {
    const ids = categoriesForKind("expense").map((c) => c.id);
    expect(ids).toContain("zakat");
    expect(ids).toContain("sadaqah");
    expect(ids).toContain("subscriptions");
    expect(ids).toContain("bank-fees");
    expect(ids).toContain("cc-annual-fees");
    expect(ids).toContain("itr-filing");
    expect(ids).toContain("restaurants");
    expect(categoryMap.zakat.label).toBe("Zakat");
    expect(categoryMap.sadaqah.label).toBe("Sadaqah");
  });

  it("guesses new expense categories", () => {
    expect(guessCategory("Netflix subscription")).toBe("subscriptions");
    expect(guessCategory("HDFC bank fee")).toBe("bank-fees");
    expect(guessCategory("Credit card annual fee")).toBe("cc-annual-fees");
    expect(guessCategory("ITR returns filing")).toBe("itr-filing");
    expect(guessCategory("Dinner restaurant")).toBe("restaurants");
  });

  it("exposes categoryMap entries", () => {
    expect(categoryMap.travel.label).toMatch(/Travel/i);
  });
});

describe("categoriesForKind", () => {
  it("keeps income out of expense/fixed pickers", () => {
    const expense = categoriesForKind("expense").map((c) => c.id);
    const fixed = categoriesForKind("india-fixed").map((c) => c.id);
    expect(expense).not.toContain("income");
    expect(fixed).not.toContain("income");
    expect(expense).toContain("shopping");
  });

  it("offers dedicated income categories for income pickers", () => {
    expect(categoriesForKind("income").map((c) => c.id)).toEqual(
      sortedByLabel(INCOME_CATEGORIES).map((c) => c.id)
    );
    expect(categoriesForKind("usa-income").map((c) => c.id)).toEqual(
      sortedByLabel(INCOME_CATEGORIES).map((c) => c.id)
    );
    expect(categoriesForKind("usa-expense").map((c) => c.id)).not.toContain("salary");
  });

  it("sorts every dropdown A→Z by label", () => {
    for (const kind of ["expense", "income", "india-invest", "usa-fixed"]) {
      const labels = categoriesForKind(kind).map((c) => c.label);
      expect(labels).toEqual(
        [...labels].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
      );
    }
  });

  it("merges custom categories into the sorted list", () => {
    const customs = {
      expense: [{ id: "custom-pet-care", label: "Pet care", color: "#165456", icon: "✨" }],
    };
    const labels = categoriesForKind("expense", customs).map((c) => c.label);
    expect(labels).toContain("Pet care");
    expect(labels).toEqual(
      [...labels].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
    );
    expect(categoryMeta("expense", "custom-pet-care", "other", customs).label).toBe(
      "Pet care"
    );
  });
});

describe("Daily's categories in the ledger", () => {
  it("offers them, and lets a household's own category of that name win", () => {
    expect(categoriesForKind("usa-fixed").map((c) => c.id)).toEqual(expect.arrayContaining(["rent", "groceries", "fuel"]));
    expect(categoriesForKind("income").map((c) => c.id)).toContain("interest");
    const customs = { expense: [{ id: "custom-groceries", label: "Groceries" }] };
    expect(categoriesForKind("expense", customs).filter((c) => c.label === "Groceries").map((c) => c.id)).toEqual(["custom-groceries"]);
    expect(categoryMeta("expense", "groceries", "other", customs).label).toBe("Groceries");
  });

  it("uses each id and name once", () => {
    for (const list of [CATEGORIES, INCOME_CATEGORIES]) {
      expect(new Set(list.map((c) => c.id)).size).toBe(list.length);
      expect(new Set(list.map((c) => c.label)).size).toBe(list.length);
    }
  });

  it("recognises them by name", () => {
    expect(guessCategory("Weekly groceries")).toBe("groceries");
    expect(guessCategory("Petrol")).toBe("fuel");
    expect(guessIncomeCategory("Savings interest")).toBe("interest");
  });
});

describe("parseCustomCategoryForm", () => {
  it("creates a custom category for the chosen type", () => {
    const parsed = parseCustomCategoryForm({ type: "expense", label: "  Pet care  " });
    expect(parsed.ok).toBe(true);
    expect(parsed.bucket).toBe("expense");
    expect(parsed.category.label).toBe("Pet care");
    expect(parsed.category.id).toMatch(/^custom-pet-care$/);
  });

  it("rejects duplicates of builtin or custom labels", () => {
    expect(parseCustomCategoryForm({ type: "expense", label: "Shopping" }).ok).toBe(false);
    expect(
      parseCustomCategoryForm({
        type: "income",
        label: "Side hustle",
        customCategories: {
          income: [{ id: "custom-side-hustle", label: "Side hustle" }],
        },
      }).ok
    ).toBe(false);
  });
});

describe("guessCategoryForKind", () => {
  it("guesses income categories and remaps income guesses for expenses", () => {
    expect(guessCategoryForKind("Monthly salary", "income")).toBe("salary");
    expect(guessCategoryForKind("FNF settlement", "expense")).toBe("other");
  });
});

describe("income categories", () => {
  it("maps income labels", () => {
    expect(guessIncomeCategory("January salary")).toBe("salary");
    expect(guessIncomeCategory("Amex cashback")).toBe("cashback");
    expect(guessIncomeCategory("Wedding gift")).toBe("gifts");
    expect(guessIncomeCategory("Annual bonus")).toBe("bonus");
    expect(guessIncomeCategory("Crypto profit Q1")).toBe("crypto-profit");
    expect(guessIncomeCategory("AAPL dividends")).toBe("dividends");
    expect(guessIncomeCategory("Income tax refund")).toBe("tax-refund");
    expect(guessIncomeCategory("Amazon refund")).toBe("refund");
    expect(guessIncomeCategory("Stocks profit")).toBe("stocks-profit");
    expect(guessIncomeCategory("Medical claim refund")).toBe("medical-claim");
  });
});

describe("invest categories", () => {
  it("exposes investment category list for invest kinds", () => {
    expect(categoriesForKind("india-invest").map((c) => c.id)).toEqual(
      sortedByLabel(INVEST_CATEGORIES).map((c) => c.id)
    );
    expect(guessInvestCategory("Roth IRA contribution")).toBe("roth-ira");
    expect(guessInvestCategory("College 529")).toBe("529-plan");
    expect(guessInvestCategory("VOO ETF")).toBe("etf");
    expect(guessCategoryForKind("Bitcoin bag", "usa-invest")).toBe("crypto");
    expect(guessInvestCategory("Family health insurance")).toBe("health-insurance");
    expect(guessInvestCategory("Term insurance premium")).toBe("term-insurance");
    expect(guessInvestCategory("Critical illness cover")).toBe("critical-illness");
    expect(guessInvestCategory("HDFC Life Sanchay Plus")).toBe("hdfc-sanchay-plus");
  });
});

describe("category emoji icons", () => {
  it("uses emoji (or currency) glyphs for expense, invest, income, and zakat categories", () => {
    const geometric = /[◎◇△✚✦▣♨↻¤▤⌂☽✧♡↑·▲◐◑◉↺]/;
    for (const cat of [...CATEGORIES, ...INVEST_CATEGORIES, ...INCOME_CATEGORIES, ...ZAKAT_CATEGORIES]) {
      expect(cat.icon, cat.id).toBeTruthy();
      expect(cat.icon, cat.id).not.toMatch(geometric);
      expect([...cat.icon].length, cat.id).toBeGreaterThanOrEqual(1);
    }
    expect(normalizeCustomCategory({ label: "Pet care" }).icon).toBe(CUSTOM_CATEGORY_ICON);
  });

  it("strips HTML from custom category icons", () => {
    expect(normalizeCustomCategory({ label: "Pets", icon: "<img/x>" }).icon).toBe("img/x");
    expect(normalizeCustomCategory({ label: "Pets", icon: "<>\"'" }).icon).toBe(CUSTOM_CATEGORY_ICON);
  });
});
