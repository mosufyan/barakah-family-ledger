/** The amount a question is about: its size, its money and how often. Every expected figure is worked out by hand. */
import { describe, expect, it } from "vitest";
import { amountSaid, amountsSaid } from "../lib/assistant/amountSaid.js";
import { readDaily } from "../lib/assistant/dailyWords.js";
import { plainQuestion } from "../lib/assistant/plainQuestion.js";
import { freshBook } from "../src/daily/book.js";

const convert = (n, from, to) => (n / { USD: 1, INR: 80, GBP: 0.8 }[from]) * { USD: 1, INR: 80, GBP: 0.8 }[to];
const month = (said) => Math.round((amountSaid(said, "USD", convert)?.monthly ?? 0) * 100) / 100;

describe("the amount in a question", () => {
  it.each([
    ["can I afford a car for 5 years at $450 a month", 450],
    ["can I afford a 2 bedroom for 1800 a month", 1800],
    ["can I afford a 3 year loan at 450 a month", 450],
    ["can I afford 3 classes at 50 each a month", 150],
    ["can I afford a 2026 Toyota at $450 a month", 450],
    ["can I afford 2000 a month", 2000],
    ["can I afford $30,000 car at 450 monthly", 450],
    ["can I afford 100 a week", 433.33],
    ["can I afford 1.2k a year", 100],
    ["every month can I afford 300", 300],
    ["can I afford 40000 rupees a month", 500],
    ["can I afford ₹40,000 a month", 500],
    ["can I afford 1 lakh a month", 1250],
    ["can I afford £80 a month", 100],
    ["can I afford 5 thousand a month", 5000],
    ["can I afford 20 dollars a day", 608.33],
    ["a monthly payment of 350 for 4 years", 350],
    ["can I afford 1,200 for rent a month", 1200],
  ])("%s", (said, each) => expect(month(said)).toBe(each));
  it("says when two amounts are equally likely", () => expect(amountSaid("can I afford 450 a month and 200 a month", "USD", convert).many).toBe(true));
  it("finds none in a time, a share or a year", () => {
    for (const said of ["can I retire in 10 years", "save 10% more", "a budget for 2027"]) expect(amountSaid(said, "USD", convert), said).toBeNull();
  });
  it("never passes other money off as theirs", () => expect(amountSaid("can I afford ₹5000 a month", "USD").monthly).toBeNaN());
  it("stays quick on long text", () => {
    const began = performance.now();
    for (const x of ["1 ", "$1,", "5 a ", "9 each ", "a ", "1 lakh and "]) amountsSaid(x.repeat(4000 / x.length), "USD", convert);
    expect(performance.now() - began).toBeLessThan(1500);
  });
});

const TODAY = "2026-12-30";
const wallet = (id, name, kind, opening) => ({ id, name, kind, currency: "USD", icon: "creditcard.fill", color: "#3D7A9A", opening, inNetWorth: true, archived: false });
/** $5,000 comes in each month; $1,500 rent and $400 groceries go out. March and July go over. */
function book(change = () => {}) {
  const made = freshBook(), of = (words) => made.categories.find((c) => words.test(c.name)).id;
  made.wallets = [wallet("bank", "Bank", "spending", 1000), wallet("fund", "Broker", "investment", 1000)];
  for (let m = 1; m <= 12; m += 1) {
    const at = `2026-${String(m).padStart(2, "0")}`;
    made.entries.push({ id: `a${m}`, date: `${at}-01`, amount: 5000, category: of(/^salary$/i), note: "", type: "income", wallet: "bank" });
    made.entries.push({ id: `b${m}`, date: `${at}-02`, amount: 1500, category: of(/^rent$/i), note: "Rent", type: "expense", wallet: "bank" });
    made.entries.push({ id: `c${m}`, date: `${at}-10`, amount: m === 3 || m === 7 ? 4000 : 400, category: of(/^groceries$/i), note: "", type: "expense", wallet: "bank" });
  }
  change(made, of);
  return made;
}
const ask = (said, given = book()) => readDaily(plainQuestion(said, TODAY), { book: given, today: TODAY, rate: { INR: 80, GBP: 0.8 } }).message;

describe("answers with an amount in them", () => {
  it("weighs the monthly price, not the first number", () => {
    expect(ask("can I afford a car for 5 years at $450 a month?")).toMatch(/Paying \*\*\$450\.00\*\* a month/);
    expect(ask("can I afford 40000 rupees a month?")).toMatch(/\*\*\$500\.00\*\* a month[\s\S]*₹40,000/);
    expect(ask("can I afford 450 a month and 200 a month?")).toMatch(/more than one amount/);
  });
  it("reads thousands, lakhs, weeks, years and rupees in a rise", () => {
    expect(ask("what if my rent goes up by 2k?")).toContain("**$2,000.00** more a month");
    expect(ask("what if my rent goes up by 5 thousand?")).toContain("**$5,000.00** more a month");
    expect(ask("what if my rent goes up by 1200 a year?")).toContain("**$100.00** more a month");
    expect(ask("what if my rent goes up by ₹8000?")).toContain("**$100.00** more a month");
    expect(ask("what if my rent goes up by 10%?")).toContain("**$150.00** more a month");
  });
  it("sets a rent beside the pay for the same length of time", () => {
    expect(ask("my rent is 1500 and my salary is 90000 a year, is that ok?")).toContain("**20.0%**");
    expect(ask("my rent is 400 a week and I earn 5000 a month, is that too much?")).toContain("**34.7%**");
    expect(ask("my rent is 1500 and my salary is 90000, is that ok?")).toMatch(/for a month or for a year/);
  });
  it("cuts by a week's or a year's amount", () => {
    expect(ask("what if I cut groceries by 600 a year?")).toMatch(/\*\*\$50\*\* a month/);
    expect(ask("what if I cut groceries by 50 a week?")).toMatch(/\*\*\$217\*\* a month/);
  });
  it("turns rupees into dollars for a budget and for days left", () => {
    expect(ask("suggest a budget that saves ₹8000 a month")).toContain("$100 a month");
    expect(ask("I have 2 lakh left for 10 days")).toContain("**$250.00** a day");
  });
  it("looks at the whole year when no time was said", () => {
    for (const said of ["In which months did I spend more than I earned?", "did I spend more than I earned in any month this year?"]) expect(ask(said), said).toMatch(/\*\*2\*\* of 12 months[\s\S]*March 2026[\s\S]*July 2026/);
  });
  it("takes a wallet below zero off what the wallets hold", () => {
    const given = book((made, of) => made.entries.push({ id: "z", date: "2026-12-20", amount: 1650 + 34000 - 0, category: of(/^groceries$/i), note: "", type: "expense", wallet: "bank" }));
    const spent = 12 * 1500 + 10 * 400 + 2 * 4000 + 35650, bank = 1000 + 60000 - spent;
    expect(bank).toBe(-4650);
    expect(ask("what is my split between cash and investments?", given)).toMatch(/-\$3,650\.00|below zero/);
  });
});
