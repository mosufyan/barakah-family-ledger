/** What else a person asks of their own Daily. Every total here is worked out by hand from the few lines below. */
import { sameChange } from "../lib/assistant/sameQuestion.js";
import { describe, expect, it } from "vitest";
import { readDaily } from "../lib/assistant/dailyWords.js";
import { formOf } from "../lib/assistant/askForm.js";
import { readForm } from "../lib/assistant/formCheck.js";
import { asksNotAdds } from "../lib/assistant/goals.js";
import { plainQuestion } from "../lib/assistant/plainQuestion.js";
import { answerFromGuides } from "../lib/assistant/guideAnswers.js";
import { wrongKind } from "../lib/assistant/unplaced.js";
import { answerFromLedger } from "../lib/assistant/ledgerAnswers.js";
import { typedLedger } from "./assistantThousand.js";
import { freshBook } from "../src/daily/book.js";

const TODAY = "2026-12-16";
const wallet = (id, name, kind, opening) => ({ id, name, kind, currency: "USD", icon: "creditcard.fill", color: "#3D7A9A", opening, inNetWorth: true, archived: false });
const named = (book, words) => book.categories.find((c) => words.test(c.name)).id;
function book() {
  const made = freshBook();
  made.wallets = [wallet("bank", "Bank", "spending", 1000), wallet("card", "Card", "spending", 0), wallet("fund", "Fund", "investment", 3000)];
  const [food, eat] = [named(made, /^groceries$/i), named(made, /^restaurants?$/i)];
  let n = 0;
  const add = (date, amount, category, type = "expense", from = "bank") => made.entries.push({ id: `e${(n += 1)}`, date, amount, category, note: "", type, wallet: from });
  const pay = named(made, /^salary$/i);
  for (const m of ["06", "07", "08", "09", "10", "11"]) { add(`2026-${m}-01`, 4000, pay, "income"); add(`2026-${m}-10`, 1000, food); }
  add("2026-12-05", 60, food);
  add("2026-12-06", 40, eat, "expense", "card");
  return made;
}
const ask = (said) => readDaily(plainQuestion(said, TODAY), { book: book(), today: TODAY, rate: 85 }).message;

describe("more questions about one's own Daily", () => {
  it("sets two things side by side", () => {
    expect(ask("did I spend more on eating out than on groceries?")).toMatch(/^No\.[\s\S]*\$40\.00[\s\S]*\$60\.00[\s\S]*\$20\.00 more/);
  });
  it("adds up each wallet", () => {
    const said = ask("how much did I spend by wallet this month?");
    expect(said).toContain("**$100.00**");
    expect(said).toContain("**Bank:** $60.00");
    expect(said).toContain("**Card:** $40.00");
  });
  it("says what a rise or a fall in pay would leave", () => {
    expect(ask("what if my income went up by 10 percent?")).toMatch(/\$4,400[\s\S]*\*\*\$400\*\* a month, or \$4,800 a year[\s\S]*\$3,400 a month would be left, instead of \$3,000/);
    expect(ask("what if my income dropped by half?")).toMatch(/\$2,000[\s\S]*\*\*\$1,000\*\* a month would still be left, instead of \$3,000/);
  });
  it("compares with the 50/30/20 rule", () => {
    expect(ask("how do my needs and wants compare with the 50/30/20 rule?")).toMatch(/\$4,000 a month[\s\S]*\*\*75\.0%\*\* is left to save/);
  });
  it("shares out what is left, and weighs a rent against pay", () => {
    expect(ask("I have 800 left and 12 days to go")).toContain("**$66.67** a day");
    expect(ask("i make 6,500 after tax and rent is 2,100, is that too much")).toContain("**32.3%**");
  });
  it("compares quarters and halves of the year", () => {
    expect(ask("compare my spending this quarter with last quarter")).toMatch(/July to September 2026: \*\*\$3,000\.00\*\*[\s\S]*October to December 2026 so far: \*\*\$2,100\.00\*\*/);
    expect(ask("compare my spending in the first half of this year with the second half")).toMatch(/January to June 2026: \*\*\$1,000\.00\*\*[\s\S]*July to December 2026 so far: \*\*\$5,100\.00\*\*/);
  });
  it("counts a day's spending on one thing only", () => expect(ask("how much do I spend a day on groceries this month?")).toContain("**$3.75** a day"));
  it("finds the month most was saved in", () => expect(ask("which month did I save the most?")).toMatch(/\*\*\$3,000\.00\*\*/));
  it("does not count rent or pay again once they are in", () => {
    const paid = book();
    for (const m of ["06", "07", "08", "09", "10", "11", "12"]) paid.entries.push({ id: `r${m}`, date: `2026-${m}-02`, amount: 1500, category: named(paid, /^rent$/i), note: "Rent", type: "expense", wallet: "bank" });
    paid.entries.push({ id: "p12", date: "2026-12-01", amount: 4000, category: named(paid, /^salary$/i), note: "", type: "income", wallet: "bank" });
    const say = (said) => readDaily(plainQuestion(said, TODAY), { book: paid, today: TODAY, rate: 85 }).message;
    expect(say("how much will I spend on rent this month?")).toContain("**$1,500**");
    expect(say("how much will I earn this month?")).toContain("**$4,000**");
    expect(say("how much will I have spent by the end of December?")).toContain("in December 2026");
  });
  it("says so when a wallet is not there, rather than show another's money", () => {
    expect(ask("what is the balance of my savings jar?")).toMatch(/^You have no wallet called “savings jar”/);
    expect(ask("what is my balance?")).toMatch(/^Your net worth/);
  });
  it("never drops a word it cannot place and answers for everything", () => {
    for (const said of ["show my transactions for pension", "what did the wedding cost me", "show my transactions for Amazon last month"]) expect(ask(said), said).toMatch(/^(?:I couldn't find “|There is nothing for )/);
    expect(ask("what if I stop spending on smoking?")).toMatch(/nothing called “smoking”/);
    // A slip of the finger is not another word.
    expect(ask("how much did I spned this month")).toMatch(/^You spent/);
  });
  it("does not make a one-time cost of a repeating bill", () => expect(ask("add a repeating daycare bill 950 starting may")).toMatch(/not one that repeats/));
  it("weighs one more payment against what is left", () => {
    expect(ask("can I afford a car payment for 450 a month?")).toMatch(/^(?:Yes|Not from what is left now)\./);
  });
  it("knows when Ramadan was", () => expect(ask("how much did I spend in Ramadan?")).toMatch(/Feb 18, 2026 to Mar 19, 2026/));
  it("never answers a cut in something that is not there with a cut in everything", () => {
    expect(ask("what if I cut yachting by half?")).toContain("I found nothing called “yachting”");
  });
});

describe("words that are easily taken for something else", () => {
  it("reads a long question with an amount in it as a question", () => {
    expect(asksNotAdds("so we've got the wedding next winter, probably 25k all in, plus a trip in summer, can we do both", TODAY)).toBe(true);
    expect(asksNotAdds("add 25 dollars for lunch with everyone from work at the new place, can you do it under restaurants, can I", TODAY)).toBe(false);
  });
  it("does not take “25k all in” for Albanian money", () => expect(ask("can I afford a wedding for 25k all in?")).not.toMatch(/Albanian/));
  it("keeps what is left out of a sum", () => {
    const read = (except) => readForm(JSON.stringify(formOf({ ask: "total", measure: "given", except })), "how much charity, not counting zakat", { today: TODAY });
    expect(read([]).form).toBeUndefined();
    expect(read([{ said: "zakat", english: "", as: "spent_on" }]).form.except).toHaveLength(1);
  });
});

describe("what the second round of unseen questions got wrong", () => {
  it("keeps a month of last year to that month", () => {
    expect(plainQuestion("how much did I spend in December last year?", TODAY)).toMatch(/December 2025/);
    expect(plainQuestion("how much did I spend last January?", TODAY)).toMatch(/January 2026/);
    expect(plainQuestion("how much did I spend last December?", TODAY)).toMatch(/December 2025/);
  });
  it("takes pounds and quid for British ones, and Egyptian ones only by name", () => {
    expect(ask("add 18 pounds for the bus pass")).toMatch(/British Pounds/);
    expect(ask("add 30 egyptian pounds for lunch")).toMatch(/Egyptian Pounds/);
  });
  it("answers what zakat is due on with the rule for that thing", () => {
    const told = (message) => answerFromGuides({ message, member: { role: "editor" } })?.answer || "";
    expect(told("is zakat due on my pension?")).toMatch(/Pension fund in your name/);
    expect(told("is zakat due on my rental property?")).toMatch(/you rent out or keep, do not count/);
    expect(told("are my RSUs zakatable")).toMatch(/Unvested/);
    expect(told("how much zakat do I owe?")).not.toMatch(/ask a scholar/);
    expect(told("i forgot my password")).toMatch(/Forgot password/);
  });
  it("tells the zakat date the family set, on its own calendar", () => {
    const ledger = typedLedger();
    const when = () => answerFromLedger("when is my zakat date?", { ledger, today: TODAY }).answer;
    expect(when()).toMatch(/No zakat date is set yet/);
    ledger.years["2026"].zakatRules.due = { calendar: "islamic", month: 9, day: 1 };
    expect(when()).toMatch(/1 Ramadan 1448, February 8, 2027/);
    ledger.years["2026"].zakatRules.due = { calendar: "gregorian", month: 3, day: 5 };
    expect(when()).toMatch(/March 5, 2027/);
  });
});

describe("an answer has to be of the kind that was asked for", () => {
  const total = "You spent **$60.00** in Daily this month.";
  it("never gives a total for how to do something, or for something to add", () => {
    expect(wrongKind("how do I change the language?", total)).toMatch(/don't have steps/);
    expect(wrongKind("today's shop takings 640 cash, add it as income", total)).toMatch(/say what, how much/);
    expect(wrongKind("salary not come in list, please add 1900", total)).toMatch(/say what, how much/);
  });
  it("leaves real questions about money alone", () => {
    for (const q of ["how can I save 500 a month?", "how much did I add to savings in 2026?", "how do I cut my spending?", "add up my groceries and fuel", "what did I spend this month?"]) expect(wrongKind(q, total), q).toBe("");
  });
  it("works out what a rise does to a usual month", () => {
    // Groceries are 1,000 of the 4,000 that comes in, so 10% more is 100, and 3,000 left becomes 2,900.
    const said = ask("what if my groceries go up by 10%?");
    expect(said).toMatch(/\*\*\$100\.00\*\* more a month/);
    expect(said).toMatch(/\$2,900\.00\*\* left in a usual month instead of \$3,000\.00/);
  });
  it("compares categories with the year before", () => {
    const made = book(), food = named(made, /^groceries$/i), eat = named(made, /^restaurants?$/i);
    made.entries.push({ id: "old1", date: "2025-06-10", amount: 5000, category: food, note: "", type: "expense", wallet: "bank" }, { id: "old2", date: "2025-06-11", amount: 10, category: eat, note: "", type: "expense", wallet: "bank" });
    // Groceries 5,000 to 6,060; restaurants 10 to 40.
    const said = readDaily("which categories grew the most this year?", { book: made, today: TODAY, rate: 90 }).message;
    expect(said).toMatch(/\*\*Groceries\*\* went up the most: \*\*\$1,060\.00\*\*/);
    expect(said).toMatch(/Restaurants?:\*\* \$10\.00 to \$40\.00, \$30\.00 more \(300%\)/);
  });
  it("reads one stretch of months over two years as that stretch", () => {
    // Six pays of 4,000 from June to November 2026, and nothing in 2025.
    expect(ask("how much did I earn from November 2025 to July 2026?")).toMatch(/\$8,000\.00/);
    expect(ask("how much did I earn november 2025 to july 2026?")).toMatch(/\$8,000\.00/);
    expect(ask("self assessment is due jan, how much did I earn november 2025 to july 2026?")).toMatch(/\$8,000\.00/);
  });
  it("compares the months that were named, not their whole years", () => {
    const said = ask("compare my spending from June 2026 to July 2026 with August 2026 to September 2026");
    expect(said.match(/\$2,000\.00/g)?.length).toBeGreaterThanOrEqual(2);
  });
  it("does not count a thing it cannot find as nothing spent", () => {
    expect(ask("did I spend more on groceries than on yachting this year?")).toMatch(/found nothing for “yachting”/);
  });
  it("takes a thing to add from the end of a longer sentence", () => {
    expect(readDaily(sameChange("one handed typing sorry, add nappies 18.99"), { book: book(), today: TODAY, rate: 90 })).toMatchObject({ kind: "change", entry: { amount: 18.99 } });
  });
  it("does not work out a cut to one thing on all the spending", () => {
    expect(ask("if i send 10 percent less home next year what would i have saved by december 2027")).toMatch(/nothing called “home”/);
    expect(ask("what if I spend 10% less next year?")).toMatch(/on everything/);
    expect(ask("what if I spend 10% less overall?")).toMatch(/on everything/);
    expect(ask("what if I spend 10% less on groceries?")).toMatch(/on Groceries/);
  });
});
