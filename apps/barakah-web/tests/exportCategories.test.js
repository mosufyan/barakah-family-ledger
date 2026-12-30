/** The family's exports name every country's categories, the added ones too. Made-up figures. */
import { describe, expect, it } from "vitest";
import { buildExcelSheets } from "../src/exportFormats.js";
import { SEED } from "../src/seed.js";

describe("categories in the family's Excel file", () => {
  const state = structuredClone(SEED);
  const id = Object.keys(state.years)[0];
  state.activeYear = id;
  state.customCategories = { ...state.customCategories, expense: [{ id: "custom-tutor", label: "Tutor", color: "#112233" }], "usa-expense": [{ id: "custom-tutor", label: "Tutor", color: "#112233" }] };
  state.years[id].items = [{ id: "a", label: "Lessons", amount: 900, category: "custom-tutor" }];
  state.years[id].usaItems = [{ id: "b", label: "Piano", amount: 30, category: "custom-tutor" }, { id: "c", label: "Milk", amount: 10, category: "groceries" }];
  const sheets = new Map(buildExcelSheets(state, id));

  it("has the USA's own two pages, in dollars", () => {
    expect(sheets.get("Categories USA").map((r) => r[1])).toEqual(["Amount ($)", 30, 10]);
    expect(sheets.get("Top USA")[1].slice(1, 4)).toEqual(["Piano", "Tutor", 30]);
  });
  it("calls an added category by its name, not Other", () => {
    expect(sheets.get("Categories")[1][0]).toBe("Tutor");
    expect(sheets.get("Top items")[1][2]).toBe("Tutor");
  });
  it("leaves the USA out when nothing was spent there", () => {
    const none = structuredClone(state);
    none.years[id].usaItems = [];
    expect(buildExcelSheets(none, id).map(([n]) => n)).not.toContain("Categories USA");
  });
});
