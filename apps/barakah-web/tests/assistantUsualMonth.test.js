/** A usual month is one figure, however it is asked for. Every amount here is worked out by hand from the rows below. */
import { describe, expect, it } from "vitest";
import { planGoal } from "../lib/assistant/goals.js";
import { asksMore } from "../lib/assistant/dailyMore.js";
import { lookAhead, planBudget } from "../lib/assistant/planAhead.js";
import { usualMonth } from "../lib/assistant/usualMonth.js";

const months = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"], today = "2026-12-16";
const row = (month, name, amount, note = "") => ({ month, name, amount, group: "", note });
const money = (n) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const base = { today, money, unit: "USD", single: true, invested: [] };
// 1,000 rent and 500 groceries: 1,500 a month. A sofa of 1,200 was bought once, in August. 2,500 comes in.
const spent = [...months.flatMap((m) => [row(m, "Rent", 1000), row(m, "Groceries", 300), row(m, "Groceries", 200), row(m, "Shopping", 0.01)]), row("2026-08", "Shopping", 1200, "Sofa")], earned = months.map((m) => row(m, "Salary", 2500));

describe("one usual month", () => {
  it("leaves a sofa out of the plan, the forecast and the budget alike", () => {
    const got = usualMonth({ spent, earned, today, single: true });
    expect(Math.round(got.out)).toBe(1500); expect(Math.round(got.left)).toBe(1000); expect([...got.once].map((x) => x.note)).toEqual(["Sofa"]);
    expect(lookAhead("how much will I spend next month", { ...base, spent, earned }).answer).toContain("**$1,500** in January 2027");
    expect(planBudget("suggest a budget", { ...base, spent, earned }).answer).toContain("You spent about $1,500 a month");
    expect(planGoal("how am I doing with my money", { ...base, spent, earned }).answer).toMatch(/\$1,000 of \$2,500 a month/);
  });
  it("leaves out one month unlike the rest, and says which", () => {
    // Totals by month, as Family keeps them: five of 1,500 and one of 6,000. Pay is 2,500, with a bonus of 9,000 in September.
    const totals = months.map((m) => row(m, "Everything", m === "2026-08" ? 6000 : 1500)), pay = months.map((m) => row(m, "Salary", m === "2026-09" ? 11500 : 2500)), of = { ...base, single: false, spent: totals, earned: pay };
    const ahead = lookAhead("how much will we spend next month", of).answer;
    expect(ahead).toContain("**$1,500** in January 2027"); expect(ahead).toContain("leaving out August 2026, which was unlike the rest");
    expect(lookAhead("how much will we save next month", of).answer).toContain("**$1,000**");
    expect(planBudget("suggest a budget", of).answer).toContain("about $1,500 a month");
    // Months they name are all counted: (5 × 1,500 + 6,000) / 6 = 2,250.
    expect(lookAhead("how much will we spend next month based on the last 6 months", of).answer).toContain("**$2,250**");
  });
  it("counts a month on its last day in every answer", () => {
    const more = [...spent, row("2026-12", "Rent", 1600), row("2026-12", "Groceries", 500)], day = { ...base, today: "2026-12-31", spent: more, earned: [...earned, row("2026-12", "Salary", 2500)] };
    // July to December: five of 1,500 and one of 2,100.
    expect(Math.round(usualMonth({ ...day }).out)).toBe(1600);
    expect(lookAhead("how much will I spend next month", day).answer).toContain("**$1,600**");
    expect(planBudget("suggest a budget", day).answer).toContain("about $1,600 a month");
  });
  it("answers a plain question about it, and leaves an average with its own months alone", () => {
    for (const said of ["What do I usually spend a month?", "what is my usual month", "how much do I spend in a normal month"]) expect(asksMore(said), said).toBe("usual");
    for (const said of ["what do I usually spend on groceries a month", "what is my average monthly spending this year"]) expect(asksMore(said), said).toBe("");
  });
});
