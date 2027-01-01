import { describe, expect, it } from "vitest";
import { applyDailyIntent } from "../lib/assistant/daily.js";
import { readDaily } from "../lib/assistant/dailyWords.js";
import { amountsIn, asksAhead, asksForBudget, limitFor, lookAhead, planBudget } from "../lib/assistant/planAhead.js";
import { checkDailyBook } from "../lib/dailyBook.js";
import { writeRiskForIntent } from "../src/assistant/confirmCard.js";
import { freshBook } from "../src/daily/book.js";

const TODAY = "2026-12-16";
const wallet = (id, currency, kind = "spending") => ({ id, name: id, kind, currency, icon: "creditcard.fill", color: "#3D7A9A", opening: 1000, inNetWorth: true, archived: false });
/** Every month from June to November: rent 1,500, groceries 400 to 500, restaurants 300, pay 4,000; one sofa. */
function book({ india = false } = {}) {
  const made = freshBook();
  made.wallets = [wallet("Bank", "USD"), wallet("Fund", "USD", "investing"), ...(india ? [wallet("Bharat", "INR")] : [])];
  made.entries = [];
  const add = (month, category, amount, more = {}) => made.entries.push({ id: `e${made.entries.length}`, date: `2026-${month}-05`, amount, category, note: "", type: "expense", wallet: "Bank", ...more });
  ["06", "07", "08", "09", "10", "11"].forEach((m, i) => {
    add(m, "rent", 1500); add(m, "groceries", 400 + i * 20); add(m, "restaurant", 300);
    add(m, "salary", 4000, { type: "income" }); add(m, "transfer", 500, { type: "transfer", to: "Fund" });
    if (india) add(m, "groceries", 9000, { wallet: "Bharat" });
  });
  add("09", "furniture", 3000, { note: "Sofa" });
  add("12", "groceries", 50);
  return checkDailyBook(made).book;
}
const known = { today: TODAY, rate: { INR: 90, months: {}, years: {} } };
const ask = (text, given = {}) => readDaily(text, { book: book(given), ...known, ...given });

describe("which questions look ahead", () => {
  it.each(["How much will I spend next month?", "Predict my expenses for next year", "forecast my income", "What will I save by the end of the year?", "What is the chance I spend over 3000 next month?", "How much will we invest in 2027?", "estimate my grocery costs for the next 3 months"])("%s", (text) => expect(asksAhead(text, TODAY)).toBe(true));
  it.each(["How much did I spend last month?", "Predict the stock market", "Will bitcoin go up next year?", "What will the exchange rate be next month?", "add 20 dollars for lunch", "How much zakat will be due next year?", "Compare this year with last year", "What did we spend in 2025?"])("not: %s", (text) => expect(asksAhead(text, TODAY)).toBe(false));
});

describe("what is asked of a budget", () => {
  it.each([
    ["Create a budget", "make"], ["Can you make me a budget based on last year", "make"], ["Build a budget for next month to save 500", "make"],
    ["Suggest a budget", "suggest"], ["What should my budget be?", "suggest"], ["How much should I budget for groceries?", "suggest"], ["Plan a budget for 2027", "suggest"],
    ["Set my groceries budget to 400", "set"], ["Change the budget for restaurants to $250", "set"], ["Clear my budget", "clear"],
    ["What is left in my budget?", ""], ["Am I over budget?", ""], ["How much did I spend?", ""], ["Should I delete my budget?", ""],
  ])("%s", (text, wanted) => expect(asksForBudget(text)).toBe(wanted));
  it("reads the category and the amount", () => {
    expect(limitFor("Set my groceries budget to 400")).toBe("groceries");
    expect(limitFor("Change the budget for restaurants to $250")).toBe("restaurants");
    expect(amountsIn("save 500 a month from the last 6 months of 2026")).toEqual([500]);
    expect(amountsIn("stay under 1.5 lakh")).toEqual([150000]);
    expect(amountsIn("save 20% next year")).toEqual([]);
    expect(amountsIn("save 2000 a month in 2027")).toEqual([2000]);
    expect(amountsIn("stay under 2025 dollars, based on 2025")).toEqual([2025]);
  });
});

describe("a forecast from someone's own Daily", () => {
  // 1,500 + 450 + 300 on average, and the sofa is not a habit.
  it("is the average of the last six whole months, without one-time purchases", () => {
    const { message, speak } = ask("How much will I spend next month in Daily?");
    expect(message).toContain("**$2,250** in January 2027");
    expect(message).toMatch(/estimate/i);
    expect(message).toMatch(/leaving out Sofa \(\$3,000\) as one-time/);
    expect(message).toContain("```mermaid");
    expect(speak).not.toMatch(/[*`]/);
  });
  it("covers income, savings, investments, one category and a whole year", () => {
    expect(ask("Predict my income for next month in Daily").message).toContain("**$4,000**");
    expect(ask("How much will I invest next year in Daily?").message).toContain("**$6,000** in 2027");
    expect(ask("How much will I spend on groceries next month in Daily?").message).toContain("**$450** on Groceries");
    expect(ask("Forecast my spending for 2027 in Daily").message).toContain("**$27,000** in 2027");
    // Both sides leave the sofa out, so 4,000 less 2,250.
    expect(ask("How much will I save next month in Daily?").message).toContain("**$1,750**");
  });
  it("says how likely it is, and never as a certainty", () => {
    expect(ask("What is the chance I spend more than 5000 next month in Daily?").message).toMatch(/less than 1 in 20/);
    expect(ask("What is the chance I spend more than 2250 next month in Daily?").message).toMatch(/about 5 in 10/);
  });
  it("keeps what the month already holds", () => {
    // 50 spent, and 15 of December's 31 days to come.
    expect(ask("What will I have spent on groceries by the end of the month in Daily?").message).toContain(`**$${Math.round(50 + (450 * 15) / 31)}**`);
  });
  it("says so when there is not one whole month yet", () => {
    const fresh = { ...book(), entries: book().entries.filter((e) => e.date > "2026-12") };
    expect(readDaily("How much will I spend next month in Daily?", { book: fresh, ...known }).message).toMatch(/at least one whole month/);
  });
});

describe("a budget from someone's own Daily", () => {
  it("keeps needed costs and trims the rest", () => {
    const { message } = ask("Suggest a budget for me in Daily");
    expect(message).toContain("**Rent:** $1,500, from $1,500");
    expect(message).toMatch(/\*\*Restaurants?[^:]*:\*\* \$270, from \$300/);
    expect(message).toContain("```mermaid");
  });
  it("reaches the saving asked for", () => {
    const made = ask("Create a budget to save 2000 a month in Daily");
    expect(made).toMatchObject({ kind: "change", intent: { action: "daily_budget_add" } });
    const total = made.intent.payload.lines.reduce((s, x) => s + x.amount, 0);
    expect(total).toBeLessThanOrEqual(2000);
    expect(total).toBeGreaterThan(1950);
  });
  it("says when a goal cannot be reached", () => {
    expect(ask("Suggest a budget to save 3500 a month in Daily").message).toMatch(/too tight/);
  });
  it("is saved only as its card says, green to add, amber to change, red to clear", () => {
    const made = ask("Create a budget in Daily");
    expect(writeRiskForIntent(made.intent).level).toBe("low");
    const first = applyDailyIntent(book(), made.intent);
    expect(first.ok).toBe(true);
    expect(checkDailyBook(first.book).problem).toBeUndefined();
    expect(first.book.entries).toEqual(book().entries);
    const change = readDaily("Set my groceries budget to 350 in Daily", { book: first.book, ...known });
    expect(writeRiskForIntent(change.intent).level).toBe("medium");
    const second = applyDailyIntent(first.book, change.intent);
    expect(second.book.budget.sections.flatMap((s) => s.lines).find((x) => x.category === "groceries").amount).toBe(350);
    // The green card is too old now: it would change a limit without saying so.
    expect(applyDailyIntent(second.book, made.intent)).toMatchObject({ ok: false, status: 409 });
    const clear = readDaily("Clear my budget in Daily", { book: second.book, ...known });
    expect(writeRiskForIntent(clear.intent).level).toBe("high");
    expect(applyDailyIntent(second.book, clear.intent).book.budget.sections).toEqual([]);
  });
  it("takes amounts changed on the card, and refuses what cannot be a limit", () => {
    const { intent } = ask("Set my groceries budget to 400 in Daily");
    const [{ category }] = intent.payload.lines;
    expect(applyDailyIntent(book(), { ...intent, payload: { ...intent.payload, [`limit_${category}`]: 420 } }).book.budget.sections[0].lines).toEqual([{ category, amount: 420 }]);
    for (const amount of [0, -5, "x"]) expect(applyDailyIntent(book(), { ...intent, payload: { ...intent.payload, [`limit_${category}`]: amount } }).ok).toBe(false);
    expect(applyDailyIntent(book(), { ...intent, payload: { ...intent.payload, lines: [{ category: "salary", amount: 5 }] } }).ok).toBe(false);
  });
  it("asks which country, and keeps each country's own money", () => {
    expect(ask("Create a budget in Daily", { india: true })).toMatchObject({ kind: "ask", choices: expect.arrayContaining([expect.stringMatching(/India/)]) });
    const made = ask("Create a budget for India in Daily", { india: true });
    expect(made.intent.payload).toMatchObject({ country: "IN", currency: "INR", lines: [{ category: "groceries" }] });
    expect(applyDailyIntent(book({ india: true }), made.intent).book.budget.sections[0].country).toBe("IN");
  });
});

describe("the family's", () => {
  const months = ["2026-09", "2026-10", "2026-11"];
  const given = { spent: months.flatMap((month) => [{ month, name: "Rent", amount: 1000 }, { month, name: "Travel", amount: 500 }]), earned: months.map((month) => ({ month, name: "Income", amount: 2000 })), today: TODAY, money: (n) => `$${n.toFixed(0)}`, unit: "USD", mine: false };
  it("is worked out the same way", () => {
    expect(lookAhead("What will we spend next year?", given).answer).toContain("**$18000** in 2027");
    expect(planBudget("Suggest a family budget", given).answer).toContain("**Rent:** $1000");
    expect(planBudget("Suggest a budget to stay within 1300 a month", given).answer).toContain("**Travel:** $300");
  });
});
