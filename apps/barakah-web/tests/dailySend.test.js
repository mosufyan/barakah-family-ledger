import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { LEDGER } from "../e2e/household.js";
import { applyDailySend, periodName, planDailySend } from "../src/daily/send.js";
import { normalizeState } from "../src/model.js";

let state;
beforeEach(() => (state = normalizeState(structuredClone(LEDGER))));
const salary = { category: "salary", name: "Salary", group: "income", amount: 5200 };
const ask = (over = {}) => ({ member: "ab12-cd34-ef56-7890", country: "US", type: "income", period: "2026-12", lines: [salary], ...over });
const total = (list) => Math.round(list.reduce((sum, x) => sum + x.amount, 0) * 100) / 100;
const income = () => state.years["2026"].usaIncome;

describe("sending Daily totals to the ledger", () => {
  it("shows what would change without changing it", () => {
    const before = JSON.stringify(state);
    const plan = planDailySend(state, ask());
    expect(plan).toMatchObject({ ok: true, name: "December 2026", sum: "$5,200", changes: true });
    expect(plan.lines[0]).toMatchObject({ label: "Salary, December 2026", to: "salary", was: "", on: true });
    expect(JSON.stringify(state)).toBe(before);
  });

  it("adds once, however often it is sent", () => {
    const before = total(income());
    expect(applyDailySend(state, ask()).ok).toBe(true);
    expect(total(income())).toBe(before + 5200);
    expect(applyDailySend(state, ask())).toMatchObject({ ok: false, message: "Family already has these totals." });
    const created = income().at(-1).createdAt;
    applyDailySend(state, ask({ lines: [{ ...salary, amount: 5400.555 }] }));
    expect(total(income())).toBe(before + 5400.56);
    expect(income().at(-1).createdAt).toBe(created);
  });

  it("keeps its entries through a save and a reload", () => {
    applyDailySend(state, ask());
    const again = normalizeState(JSON.parse(JSON.stringify(state)));
    expect(again.years["2026"].usaIncome).toEqual(income());
    expect(planDailySend(again, ask()).lines[0].same).toBe(true);
  });

  it("lets a whole year take over from its months, and stops a month after the year", () => {
    const before = total(income());
    applyDailySend(state, ask());
    applyDailySend(state, ask({ period: "2026-11" }));
    const plan = planDailySend(state, ask({ period: "2026", lines: [{ ...salary, amount: 60000 }] }));
    expect(plan.gone).toHaveLength(2);
    applyDailySend(state, ask({ period: "2026", lines: [{ ...salary, amount: 60000 }] }));
    expect(total(income())).toBe(before + 60000);
    expect(planDailySend(state, ask())).toMatchObject({ ok: false, problem: expect.stringContaining("already sent all of 2026") });
  });

  it("removes what Daily no longer has, but only from that period and member", () => {
    const bonus = { category: "bonus", name: "Bonus", group: "income", amount: 300 };
    applyDailySend(state, ask({ lines: [salary, bonus] }));
    applyDailySend(state, ask({ member: "someone-else", lines: [bonus] }));
    applyDailySend(state, ask({ period: "2026-11", lines: [bonus] }));
    const count = income().length;
    const plan = planDailySend(state, ask());
    expect(plan.gone.map((x) => x.label)).toEqual(["Bonus, December 2026"]);
    applyDailySend(state, ask());
    expect(income()).toHaveLength(count - 1);
  });

  it("offers typed entries in the same category, and replaces only the ticked ones", () => {
    state.years["2026"].usaIncome = [
      { id: "typed1", label: "Paychecks", amount: 98000, category: "salary" },
      { id: "typed2", label: "Card points", amount: 50, category: "cashback" },
    ];
    expect(planDailySend(state, ask()).typed[0]).toEqual({ id: "typed1", label: "Paychecks", value: "$98,000", on: false, likely: true });
    expect(planDailySend(state, ask()).after).toBe("$103,250");
    const all = ask({ replace: ["typed1"] });
    expect(planDailySend(state, all).after).toBe("$5,250");
    applyDailySend(state, all);
    expect(income().map((x) => x.id)).toEqual(["typed2", expect.stringMatching(/^daily-/)]);
  });

  it("leaves out unticked lines and keeps a chosen category next time", () => {
    const lines = [{ category: "rent", name: "Rent", group: "home", amount: 1650 }, { category: "fuel", name: "Fuel", group: "transport", amount: 40 }];
    const spend = ask({ type: "expense", lines, skip: ["fuel"], to: { rent: "family" } });
    const list = () => state.years["2026"].usaItems;
    const count = list().length;
    applyDailySend(state, spend);
    expect(list()).toHaveLength(count + 1);
    expect(list().at(-1)).toMatchObject({ category: "family", amount: 1650 });
    expect(planDailySend(state, ask({ type: "expense", lines })).lines.map((x) => x.to)).toEqual(["family", "fuel"]);
  });

  it("matches a household's own category by its name", () => {
    state.customCategories.expense = [{ id: "custom-bowling", label: "Bowling", color: "#165456", icon: "🎳" }];
    const line = { category: "x".repeat(60), name: "bowling", group: "fun", amount: 18.25 };
    const plan = planDailySend(state, ask({ country: "IN", type: "expense", lines: [line] }));
    expect(plan.lines[0]).toMatchObject({ to: "custom-bowling", value: "₹18.25" });
    expect(plan.lines[0].id.length).toBeLessThanOrEqual(64);
  });

  it("gives every category Daily starts with a home of its own", () => {
    const swift = readFileSync(new URL("../../barakah-ios/Barakah/Daily/DailyBook.swift", import.meta.url), "utf8")
      .split("static func fresh()")[1].split("return book")[0];
    const all = swift.split(/\badd\("/).slice(1).flatMap((part) => {
      const group = part.slice(0, part.indexOf('"'));
      return [...part.matchAll(/\("(\w+)", "([^"]+)", "/g)].map(([, category, name]) => ({ category, name, group, amount: 1 }));
    });
    expect(all.length).toBeGreaterThan(45);
    for (const type of ["expense", "income"]) {
      const lines = all.filter((x) => x.group !== "savings" && (x.group === "income") === (type === "income"));
      const to = planDailySend(state, ask({ type, lines })).lines.map((x) => [x.category, x.to]);
      expect(to.filter(([from, id]) => ["other", "income"].includes(id) && from !== id)).toEqual([]);
      // Qurbani is kept with Charity in Family, under its own name; every other one has a place to itself.
      const shared = to.filter(([from]) => from === "qurbani");
      expect(shared.every(([, id]) => id === "donations")).toBe(true);
      expect(new Set(to.map(([, id]) => id)).size).toBe(lines.length - shared.length);
    }
  });

  it("adds an owner's own Daily category to the ledger once, and nobody else's", () => {
    const own = [{ category: "k1", name: "Bowling", amount: 9 }, { category: "k2", name: "bowling", amount: 4 }];
    expect(planDailySend(state, ask({ type: "expense", lines: own })).lines.map((x) => x.to)).toEqual(["other", "other"]);
    const all = ask({ type: "expense", lines: own, owner: true });
    expect(planDailySend(state, all).lines[0]).toMatchObject({ to: "new:Bowling", toLabel: "Bowling (new)" });
    expect(applyDailySend(state, all).ok).toBe(true);
    expect(state.customCategories.expense.filter((c) => /bowling/i.test(c.label))).toHaveLength(1);
    expect(state.years["2026"].usaItems.filter((x) => x.category === "custom-bowling")).toHaveLength(2);
    expect(planDailySend(state, all).changes).toBe(false);
  });

  it("refuses a missing year, a bad period and prototype names", () => {
    expect(planDailySend(state, ask({ period: "2031-01" })).problem).toContain("no 2031");
    for (const period of ["2026-13", "", "__proto__", "2026-1"]) expect(planDailySend(state, ask({ period })).ok).toBe(false);
    expect(planDailySend(state, ask({ country: "constructor" })).ok).toBe(false);
    expect(planDailySend(state, ask({ member: "" })).ok).toBe(false);
  });

  it("matches adding by hand for 1,000 random rounds", () => {
    let seed = 7;
    const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
    const cats = ["salary", "bonus", "refund", "own1", "own2"];
    const want = new Map();
    const base = total(income());
    for (let round = 0; round < 1000; round += 1) {
      const period = `2026-${String(1 + random(12)).padStart(2, "0")}`;
      const lines = cats.filter(() => random(3)).map((category) => ({ category, name: category, amount: random(900000) / 100 }));
      applyDailySend(state, ask({ period, lines }));
      want.set(period, lines.reduce((sum, x) => sum + x.amount, 0));
      if (round % 50 === 0) state = normalizeState(JSON.parse(JSON.stringify(state)));
      expect(total(income())).toBeCloseTo(base + [...want.values()].reduce((a, b) => a + b, 0), 1);
      expect(new Set(income().map((x) => x.id)).size).toBe(income().length);
    }
  });

  it("names periods", () => expect([periodName("2026-02"), periodName("2026")]).toEqual(["February 2026", "2026"]));
});

describe("keeping Family up to date settles: the same Daily never changes it twice", () => {
  const again = (asks) => {
    const first = applyDailySend(state, { auto: true, asks });
    // Saved and read back, as the server does between two loads of Daily.
    state = normalizeState(JSON.parse(JSON.stringify(state)));
    return [first, applyDailySend(state, { auto: true, asks })];
  };

  it("with a household category named after a built-in giving one", () => {
    state.customCategories = { ...state.customCategories, expense: [...(state.customCategories?.expense || []), { id: "custom-mosque", label: "Mosque", color: "#165456", icon: "·", custom: true }] };
    const mosque = { category: "d-mosque", name: "Mosque", group: "giving", amount: 500 };
    const [first, second] = again([ask({ country: "IN", type: "expense", period: "2026-11", lines: [mosque], replaceTyped: true })]);
    expect(first.ok).toBe(true);
    expect(second).toMatchObject({ ok: false, message: "Family already has these totals." });
  });

  it("with a year whose stored investment total has no lines behind it", () => {
    const year = state.years["2026"];
    year.indiaInvestItems = [];
    year.summary.indiaInvestInr = 240000;
    state = normalizeState(JSON.parse(JSON.stringify(state)));
    const asks = [ask({ country: "IN", type: "invest", period: "2026", lines: [], replaceTyped: true })];
    again(asks);
    const hidden = () => state.years["2026"].typedBefore?.["IN:invest"]?.length ?? 0;
    const before = [hidden(), JSON.stringify(state.years["2026"].indiaInvestItems)];
    for (let i = 0; i < 3; i += 1) {
      const [first, second] = again(asks);
      expect(first.ok).toBe(false);
      expect(second.ok).toBe(false);
    }
    expect([hidden(), JSON.stringify(state.years["2026"].indiaInvestItems)]).toEqual(before);
    // Nothing invented from the old total is left on show.
    expect(state.years["2026"].indiaInvestItems).toEqual([]);
  });

  it("never keeps the same hidden line twice, nor one that was only made up from a total", () => {
    const year = state.years["2026"];
    const made = { id: "migrated-india-invest", label: "India investments (from year total)", amount: 240000, category: "other" };
    const typed = { id: "abc12345", label: "PPF", amount: 500, category: "ppf" };
    year.typedBefore = { "IN:invest": [typed, made, made, typed, made] };
    state = normalizeState(JSON.parse(JSON.stringify(state)));
    expect(state.years["2026"].typedBefore["IN:invest"].map((x) => x.id)).toEqual(["abc12345"]);
  });
});
