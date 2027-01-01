import { describe, expect, it } from "vitest";
import { asksForGoal, planGoal, readNumbers } from "../lib/assistant/goals.js";

const today = "2026-12-30";
const months = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];
/** 5,000 in, 3,000 out (2,000 rent, 600 groceries, 400 restaurants), 500 invested. */
const spent = months.flatMap((month) => [["Rent", 2000], ["Groceries", 600], ["Restaurants", 400]].map(([name, amount]) => ({ month, name, amount })));
const usual = {
  spent, earned: months.map((month) => ({ month, amount: 5000 })), invested: months.map((month) => ({ month, amount: 500 })),
  today, unit: "USD", money: (n) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
};
const held = { ready: 4500, debts: [], growing: 0 };
const ask = (text, more = {}) => planGoal(text, { ...usual, held, ...more }).answer;

describe("goals, savings and debts", () => {
  it("works out what a goal takes a month, and whether it fits", () => {
    expect(ask("I want to save 24000 by December 2028")).toMatch(/\*\*\$24,000\*\* by December 2028.*\*\*\$1,000\*\* a month for 2 years[\s\S]*This fits[\s\S]*\$1,000 would still be left/);
    const hard = ask("save 30000 in 10 months");
    expect(hard).toContain("**$3,000** a month for 10 months");
    expect(hard).toContain("$1,000 a month more than is left now");
    expect(hard).toContain("1 year and 3 months (15 months), by March 2028");
    // Groceries and restaurants are 1,000 together: all of it is needed.
    expect(hard).toContain("Cutting 100%");
  });

  it("says when a sum is reached", () => {
    expect(ask("If I save 400 a month when will I have 10000?")).toContain("**2 years and 1 month (25 months)**, by **January 2029**");
    expect(ask("how long to save 15000?")).toContain("**8 months**, by **August 2027**");
    expect(ask("I already have 5000, how long to save 15000 at 1000 a month")).toContain("**10 months**");
  });

  it("adds growth only when a rate is said", () => {
    const flat = ask("if I save 500 a month for 10 years");
    expect(flat).toContain("**$60,000**");
    expect(flat).toContain("No growth is counted");
    // 500 × ((1.005^120 − 1) / 0.005) = 81,939.67
    expect(ask("if I save 500 a month for 10 years at 6%")).toContain("**$81,940**, of which $21,940 is growth");
    // 100,000 × 0.005 / (1.005^120 − 1) = 610.21
    expect(ask("save 100000 in 10 years at 6%")).toMatch(/\*\*\$610\*\* a month[\s\S]*Without any, it takes \$833 a month/);
  });

  it("measures an emergency fund against a usual month", () => {
    const said = ask("do I have an emergency fund?");
    expect(said).toContain("about **1.5 months**");
    expect(said).toContain("**3 months** is $9,000: $4,500 to go, about 3 months");
    expect(said).toContain("**6 months** is $18,000: $13,500 to go");
  });

  it("pays a debt off, with interest when it is said", () => {
    const owes = { held: { ready: 4500, growing: 0, debts: [{ name: "Car loan", owed: 12000 }] } };
    expect(ask("how long to pay off my debts?", owes)).toContain("**6 months**, by **June 2027**");
    expect(ask("if I pay 500 a month on my loan", owes)).toContain("**2 years**");
    expect(ask("if I pay 500 a month on my loan at 8%", owes)).toContain("(27 months)");
    expect(ask("if I pay 70 a month on my loan at 8%", owes)).toContain("never be paid off");
  });

  it("shows what is not invested yet, and never says what to buy", () => {
    const said = ask("how can I invest more?");
    expect(said).toContain("**$500** a month, **10.0%**");
    expect(said).toMatch(/Another \*\*\$1,500\*\*.*\$18,000 in a year and \$90,000 in 5 years/);
    expect(said).toContain("I can't tell you what to buy");
  });

  it("checks up on the whole of it", () => {
    const said = ask("how am I doing financially?");
    expect(said).toContain("**40.0%** of what comes in: $2,000 of $5,000");
    expect(said).toContain('"Things you need" : 2000');
    expect(ask("how can I improve my finances?", { spent: spent.map((x) => ({ ...x, amount: x.amount * 2 })) })).toContain("More goes out than comes in");
  });

  it("turns another currency into the book's own, and says so", () => {
    const said = ask("save 9 lakh rupees in 10 months", { convert: (n) => n / 90 });
    expect(said).toContain("**$10,000**");
    expect(said).toContain("₹9,00,000 is about $10,000");
  });

  it("knows other money than dollars and rupees, and says when it has no rate", () => {
    const about = { EUR: 0.8, GBP: 0.8, AED: 4, PKR: 250 };
    const convert = (n, from) => n / about[from];
    for (const said of ["20,000 euros", "€20,000", "20000 EUR", "20000 pounds", "£20000"]) expect(ask(`I want to save ${said} in 10 months`, { convert }), said).toContain("**$2,500** a month");
    expect(ask("save 40000 dirhams in 10 months", { convert })).toContain("**$1,000** a month");
    expect(ask("save 250000 pakistani rupees in 10 months", { convert })).toContain("**$100** a month");
    // In a book kept in Pakistani rupees, "rupees" are those.
    expect(ask("save 250000 rupees in 10 months", { unit: "PKR", convert: () => NaN })).toContain("**$25,000** a month");
    expect(ask("save 20000 euros in 10 months", { convert: () => NaN })).toContain("no exchange rate for Euro");
    // Everyday words are no currency codes.
    expect(ask("I want to save 5000 all in 10 months", { convert: () => NaN })).toContain("**$500** a month");
  });

  it("answers odd times and rates in words", () => {
    for (const q of ["save 100 a month for 8000 years", "if I save 500 a month for 101 years"]) expect(ask(q), q).toContain("more than 100 years");
    expect(ask("if I save 500 a month for 5 years at 99999%")).toContain("up to 100%");
    expect(ask("save 5000 by 2020")).toContain("December 2020 is over");
    const none = ask("how long would my savings last", { held: { ready: -50, debts: [], growing: 0 } });
    expect(none).toContain("Nothing is ready for an emergency yet");
    expect(none).not.toContain("0.0 months");
  });

  it("has no answer to give from an empty book, and no broken figures", () => {
    for (const q of ["save 5000 in 10 months", "how long to save 5000?", "how can I invest more?", "how am I doing financially?", "do I have an emergency fund?", "long term savings plan", "how long to pay off my debts?"]) {
      expect(ask(q, { spent: [], earned: [], invested: [], held: { ready: 0, debts: [], growing: 0 } }), q).not.toMatch(/NaN|Infinity|undefined/);
    }
  });

  it("leaves other questions alone", () => {
    for (const q of ["how much did I save last year?", "add 500 to my savings", "how much did I invest in 2025?", "should I take a loan?", "set a budget of 500 for groceries", "how much did we spend on rent?", "delete the loan payment"]) expect(asksForGoal(q, today), q).toBe("");
    expect(readNumbers("20000 by 2029", today)).toMatchObject({ target: 20000, months: 36, until: "2029-12" });
  });
});
