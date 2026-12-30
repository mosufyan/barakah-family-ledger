/** Every country's transactions as one list, on the website and in the iPhone app's core. */
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { LEDGER } from "../e2e/household.js";
import { IOS_CORE } from "../scripts/build-ios-core.mjs";
import { homesOf, listFor } from "../src/homes.js";
import { normalizeState } from "../src/model.js";
import { linesTogether } from "../src/together.js";

const state = normalizeState(structuredClone(LEDGER));
for (const [year, rate] of [["2025", 80], ["2026", 90]]) state.years[year].summary.fxRate = rate;
const total = (rows) => rows.reduce((s, r) => s + r.amount, 0);
const own = (year, home, type) => listFor(state.years[year], home, type).reduce((s, r) => s + Number(r.amount), 0);

const context = createContext({});
runInContext(readFileSync(IOS_CORE, "utf8"), context);
const core = context.LedgerCore;
core.load(JSON.stringify(state));

describe("every country together", () => {
  it("adds each country at the rate of its own year", () => {
    for (const [year, rate] of [["2025", 80], ["2026", 90]]) {
      for (const type of ["expense", "income", "invest"]) {
        expect(total(linesTogether(state, year, type, "USD"))).toBeCloseTo(own(year, "US", type) + own(year, "IN", type) / rate, 0);
        expect(total(linesTogether(state, year, type, "INR"))).toBeCloseTo(own(year, "US", type) * rate + own(year, "IN", type), 0);
      }
    }
  });

  it("makes monthly fixed costs a year's, as the USA's already are", () => {
    expect(total(linesTogether(state, "2026", "fixed", "USD"))).toBeCloseTo(own("2026", "US", "fixed") + (own("2026", "IN", "fixed") * 12) / 90, 0);
  });

  it("keeps where each line lives, and never changes the family's own lines", () => {
    const before = JSON.stringify(state);
    const lines = linesTogether(state, "2026", "expense", "USD");
    expect(new Set(lines.map((x) => x.home))).toEqual(new Set(homesOf(state).filter((h) => listFor(state.years["2026"], h, "expense").length)));
    for (const x of lines) {
      const there = listFor(state.years["2026"], x.home, "expense").find((y) => y.id === x.id);
      expect(x.ownAmount).toBe(Number(there.amount));
    }
    expect(JSON.stringify(state)).toBe(before);
  });

  it("has nothing for a year that is not there", () => expect(linesTogether(state, "1999", "expense", "USD")).toEqual([]));

  it.each(["expense", "income", "invest", "fixed"])("shows the same %s on the iPhone", (type) => {
    for (const money of ["USD", "INR"]) {
      const phone = JSON.parse(core.transactions("2026", "", type, money));
      const web = linesTogether(state, "2026", type, money);
      expect(phone.rows.map((r) => [r.id, r.amount, r.country, r.kind])).toEqual(web.map((r) => [r.id, r.amount, r.home, r.kind]));
      expect(phone.chosen).toBe(false);
      expect(JSON.parse(core.subtotal("2026", "", total(web), money)).total).toBe(phone.total);
      for (const r of phone.rows) expect(r.from).toMatch(/^(USA|India)/);
    }
  });

  it("leaves one country as it was", () => {
    const one = JSON.parse(core.transactions("2026", "IN", "expense"));
    expect(one.total).toContain("₹");
    expect(one.rows[0].from).toBeUndefined();
  });
});
