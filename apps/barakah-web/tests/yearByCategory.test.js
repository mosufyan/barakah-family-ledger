import { describe, expect, it } from "vitest";
import { categorySections } from "../src/yearList.js";
import { normalizeState } from "../src/model.js";
import { LEDGER } from "../e2e/household.js";

// Made-up lines only.
const line = (id, label, amount, period, more = {}) => ({ id: `daily-${id}`, label, amount, category: "groceries", period, ...more });

describe("the Year list by category", () => {
  const items = [
    line("a", "Groceries, March 2026", 300, "2026-03", { group: "Food", tint: "#2FB79A", symbol: "cart.fill" }),
    line("b", "Groceries, April 2026", 200, "2026-04", { group: "Food", tint: "#2FB79A", symbol: "cart.fill" }),
    line("c", "Coffee, April 2026", 40, "2026-04", { group: "Food", tint: "#2FB79A", symbol: "cup.and.saucer.fill" }),
    line("d", "Rent, April 2026", 2500, "2026-04", { group: "Home", tint: "#3D7A9A", symbol: "house.fill" }),
    { id: "typed-1", label: "Phone plan", amount: 60, category: "phone" },
  ];
  const groups = categorySections(items, (x) => ({ name: x.category === "phone" ? "Phone" : "Other", color: "#7A868C" }));

  it("puts each line under its Daily group, biggest group first", () => {
    expect(groups.map((g) => [g.name, g.total])).toEqual([["Home", 2500], ["Food", 540], ["Phone", 60]]);
    expect(groups.reduce((s, g) => s + g.share, 0)).toBeCloseTo(1, 6);
  });

  it("adds a category's months together, newest month first, with the month left out of its name", () => {
    const food = groups.find((g) => g.name === "Food");
    expect(food.cats.map((c) => [c.name, c.total, c.symbol])).toEqual([["Groceries", 500, "cart.fill"], ["Coffee", 40, "cup.and.saucer.fill"]]);
    expect(food.cats[0].rows.map((r) => [r.name, r.amount])).toEqual([["April 2026", 200], ["March 2026", 300]]);
    expect(food.tint).toBe("#2FB79A");
  });

  it("files a line typed in the Year under its Year category", () => {
    const phone = groups.find((g) => g.name === "Phone").cats[0];
    expect([phone.name, phone.total, phone.rows]).toEqual(["Phone plan", 60, []]);
  });

  it("keeps every typed line's own id, so each can be changed or deleted even when two share a name", () => {
    const [home] = categorySections([
      { id: "rent-1", label: "Rent", amount: 900, category: "fixed" },
      { id: "rent-2", label: "Rent", amount: 300, category: "fixed" },
    ], () => ({ name: "Fixed", color: "#165456" }));
    expect(home.cats).toHaveLength(1);
    expect([home.cats[0].total, home.cats[0].rows]).toEqual([1200, []]);
    expect(home.cats[0].typed).toEqual([{ id: "rent-1", amount: 900 }, { id: "rent-2", amount: 300 }]);
    // Lines from Daily are never among them.
    expect(groups.flatMap((g) => g.cats).flatMap((c) => c.typed).map((x) => x.id)).toEqual(["typed-1"]);
  });

  it("keeps a sent line's group and colour when the ledger is saved and read back, and nothing harmful", () => {
    const state = normalizeState(structuredClone(LEDGER));
    const year = Object.values(state.years)[0];
    year.items = [line("x", "Groceries, May 2026", 10, "2026-05", { group: "  Food  ", tint: "#2FB79A" }), line("y", "Odd", 5, "2026-05", { group: "Bad\u0007name", tint: "red" })];
    const back = normalizeState(JSON.parse(JSON.stringify(state)));
    const [x, y] = Object.values(back.years)[0].items;
    expect([x.group, x.tint]).toEqual(["Food", "#2FB79A"]);
    expect(y.group).toBeUndefined();
    expect(y.tint).toBeUndefined();
  });

  it("gives an empty list for no lines", () => {
    expect(categorySections([])).toEqual([]);
  });
});
