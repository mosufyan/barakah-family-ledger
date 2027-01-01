/** Names, conditions and money in a question about Daily. Made-up book. */
import { describe, expect, it } from "vitest";
import { readDaily, readDetails, takeSpan } from "../lib/assistant/dailyWords.js";
import { parseWriteRequest, severalAdds } from "../lib/assistant/writeParse.js";
import { dailySums, freshBook } from "../src/daily/book.js";

const TODAY = "2026-12-21";
const wallet = (id, name, currency, country) => ({ id, name, kind: "spending", currency, country, icon: "creditcard.fill", color: "#3D7A9A", opening: 1000, inNetWorth: true, archived: false });
const e = (id, date, amount, category, more = {}) => ({ id, date, amount, category, note: "", type: "expense", wallet: "bank", ...more });
function book() {
  const made = freshBook();
  made.wallets = [wallet("bank", "Everyday bank", "USD", "US"), wallet("cash", "Cash", "USD", "US")];
  made.entries = [
    e("t1", "2026-12-02", 30, "taxi"), e("t2", "2026-12-03", 20, "transit"), e("g1", "2026-12-04", 60, "groceries"), e("g2", "2026-12-15", 10, "groceries", { wallet: "cash" }),
    e("g3", "2026-11-04", 40, "groceries"), e("r1", "2026-12-01", 900, "rent"), e("r2", "2026-11-01", 900, "rent"), e("o1", "2026-10-09", 7, "coffee"), e("s1", "2026-12-01", 3000, "salary", { type: "income" }),
  ];
  return made;
}
const say = (text, made = book()) => readDaily(text, { book: made, today: TODAY, rate: 85 });

describe("what a name means", () => {
  it("is a whole group before part of a category", () => {
    expect(say("How much did I spend on transport this month?").message).toContain("**$50.00** on Transport");
    expect(say("How much did I spend on food this month?").message).toContain("**$70.00** on Food and drinks");
    expect(say("How much did I spend on groceries this month?").message).toContain("**$70.00** on Groceries");
    expect(say("How much did I spend on public transport this month?").message).toContain("**$20.00** on Public transport");
    expect(readDetails("How much did I spend on transport this month?", { book: book(), today: TODAY, rate: 85 }).message).toContain("**Total:** $50.00");
  });
  it("still finds what was filed under a category that was put away", () => {
    const made = book();
    made.categories.find((c) => c.id === "taxi").removed = true;
    expect(say("How much did I spend on taxi this month?", made).message).toContain("**$30.00** on Taxi");
    expect(say("add 5 dollars for a taxi to Daily", made).entry.category).not.toBe("taxi");
  });
});

describe("every condition counts", () => {
  it.each([
    ["How much did I spend on groceries in November and December?", ["**$40.00** on Groceries in November 2026", "**$70.00** in December 2026", "**$110.00** in all"]],
    ["Compare groceries in November and December", ["**$40.00** on Groceries", "$30.00 more"]],
    ["How much did I spend on rent and groceries this month?", ["**$970.00**", "Rent and Groceries"]],
    ["How much did I spend this month excluding rent?", ["**$120.00**", "except Rent"]],
    ["How much did I spend on groceries from cash this month?", ["**$10.00**", "from Cash"]],
    ["How much did I spend on groceries since November?", ["**$110.00**", "since"]],
    ["How much did I spend from December 1 to December 5?", ["$1,010.00"]],
    ["How much did I spend on groceries from 1 to 5 December?", ["**$60.00**"]],
    ["How much did I spend on groceries from November to December?", ["**$110.00**"]],
  ])("%s", (text, wanted) => { for (const part of wanted) expect(say(text).message).toContain(part); });
  it("next month has nothing in it yet", () => expect(say("How much did I spend next month?").message).toMatch(/nothing in your Daily next month/));
  it("reads runs of days over a new year", () => {
    const span = (text, today = TODAY) => takeSpan(text, book(), today).span;
    expect(span("since November", "2026-01-10")).toEqual({ start: "2025-11-01", end: "2027-12-31" });
    expect(span("from November to January", "2026-02-10")).toEqual({ start: "2025-11-01", end: "2026-01-31" });
    expect(span("December 5 to 9")).toEqual({ start: "2026-12-05", end: "2026-12-09" });
  });
});

describe("money added now with a later date", () => {
  const later = () => {
    const made = book();
    made.entries.push(e("n1", "2026-12-28", 500, "groceries", { now: true }), e("w1", "2026-12-29", 7000, "groceries"));
    return made;
  };
  const rate = 85;
  const sums = () => dailySums(later(), rate, TODAY, "");
  const text = (n) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
  const ask = (q) => say(q, later()).message;
  it("is the page's figure in each kind of answer, and what waits for its day is in none", () => {
    const page = sums();
    const groceries = page.year(2026, "expense", "groceries");
    expect(groceries.total).toBe(610);
    expect(ask("How much did I spend on groceries this month?")).toContain(text(groceries.months[11]));
    expect(ask("Which month did I spend the most on groceries this year?")).toContain(`December 2026**: **${text(groceries.months[11])}`);
    expect(ask("How much do I spend on groceries a month?")).toContain(`${text(groceries.total)} over`);
    expect(ask("How much did I spend on groceries since November?")).toContain(text(groceries.total));
    expect(ask("Compare my groceries this month with last month")).toContain(text(groceries.months[11]));
    expect(ask("Compare groceries in November and December")).toContain(text(groceries.months[11]));
    const latest = ask("Show my last transactions");
    expect(latest).toContain("$500");
    expect(latest).not.toContain("7,000");
  });
  it("is in the look at the last months too", () => {
    const month = sums().year(2026, "expense").months[11];
    expect(ask("Analyse my spending this month")).toContain(text(month));
  });
});

describe("adding", () => {
  it("never takes euros for dollars", () => {
    for (const text of ["add 20 euros for lunch to Daily", "add €20 for lunch to Daily", "add 20 EUR for lunch", "add 20 pounds for lunch"]) expect(say(text), text).toMatchObject({ kind: "answer", message: expect.stringMatching(/None of your Daily wallets keeps/) });
    expect(say("add 20 dollars for lunch to Daily").kind).toBe("change");
    expect(say("add 5 dollars for 2 pounds of rice").kind).toBe("change");
  });
  it("asks for one at a time", () => {
    const two = say("add 5 dollars for coffee and 12 for lunch");
    expect(two.kind).toBe("answer");
    expect(two.next).toEqual(["Add 5 dollars for coffee to Daily", "Add 12 dollars for lunch to Daily"]);
    for (const text of two.next) expect(say(text).kind).toBe("change");
    for (const one of ["add 5 dollars for bread and milk", "add 20 dollars for dinner and 2 people", "add 45 for 2 coffees", "add 30 dollars for tea on 5 December"]) expect(severalAdds(one), one).toBeNull();
  });
  it("knows what comes in from what goes out", () => {
    expect(say("add 50 dollars bank interest to Daily").entry).toMatchObject({ type: "income", category: "interest" });
    expect(say("add 9 dollars dividends to Daily").entry.type).toBe("income");
    expect(say("add 50 dollars loan interest to Daily").entry.type).toBe("expense");
    expect(parseWriteRequest("add 50 dollars bank interest").type).toBe("income");
  });
});
