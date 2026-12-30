/** What the assistant reads as the amount without asking a model. A wrong amount is far worse than a question. */
import { beforeAll, describe, expect, it } from "vitest";
import { readDaily } from "../lib/assistant/dailyWords.js";
import { prepareOutboundLlmPayload } from "../lib/assistant/llmPrivacy.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { parseWriteRequest } from "../lib/assistant/writeParse.js";
import { handleWriteRequest } from "../lib/assistant/writeRequest.js";
import { freshBook } from "../src/daily/book.js";
import { emptyYear } from "../src/seed.js";
import { putLedger } from "./helpers/ledger.js";

const wallet = (id, name, currency) => ({ id, name, kind: "spending", currency, icon: "creditcard.fill", color: "#3D7A9A", opening: 1000, inNetWorth: true, archived: false });
function book() {
  const made = freshBook();
  made.wallets = [wallet("bank", "Bank", "USD"), wallet("india", "India bank", "INR"), wallet("euro", "Euro purse", "EUR")];
  made.entries = [{ id: "rent-1", date: "2026-12-02", amount: 1650, category: "rent", note: "Rent", type: "expense", wallet: "bank" }];
  return made;
}
const daily = (said) => readDaily(said, { book: book(), today: "2026-12-21", rate: 85 });

/** [what is said about the money, the amount or null when the person is asked] */
const AMOUNTS = [
  ["2 and a half lakh rupees", 250000], ["two and a half lakh rupees", 250000], ["half a lakh rupees", 50000], ["half a million dollars", 500000], ["quarter million dollars", 250000], ["2 and a half", 2.5], [".50 dollars", 0.5], ["about 500 dollars", 500], ["a quarter million dollars", 250000],
  ["one and a half thousand dollars", 1500], ["1 and a half thousand dollars", 1500], ["two and a half dollars", 2.5], ["two point five lakh rupees", 250000], ["twenty five hundred dollars", 2500], ["2 thousand 500 rupees", 2500], ["1.5 lakh rupees", 150000],
  ["5 L rupees", 500000], ["5L rupees", 500000], ["₹5L", 500000], ["₹5 L", 500000], ["5 cr rupees", 50000000], ["5 k rupees", 5000], ["five k dollars", 5000], ["two grand", 2000], ["a grand", 1000], ["1,250 dollars", 1250], ["2,87,650 rupees", 287650], ["1.234,50 dollars", 1234.5], ["1,50 euros", 1.5], ["$45.50", 45.5],
  ["10-15 thousand rupees", null], ["10 to 15 thousand rupees", null], ["ten to fifteen thousand rupees", null], ["5,000 - 6,000 rupees", null], ["5,000–6,000 rupees", null], ["5k-6k rupees", null], ["1.5 to 2k dollars", null], ["10 or 15 dollars", null], ["around 5 or 6 hundred dollars", null], ["between 10 and 15 thousand rupees", null], ["between 10 and 15 dollars", null],
  ["1/2 lakh rupees", null], ["2 1/2 lakh rupees", null], ["½ lakh rupees", null], ["2½ lakh rupees", null], ["quarter of a million dollars", null], ["half of 500 dollars", null], ["a lakh and a half rupees", null],  ["20% of 500 dollars", null],
  ["1,50 dollars", null], ["12,5 dollars", null], ["1.250 dollars", null], ["2 x 50 dollars", null], ["2x50 dollars", null], ["2 x 50", null], ["2 times 50 dollars", null], ["3 for 20", null], ["50+20 dollars", null], ["50 + 20", null], ["-50 dollars", null], ["-50", null], ["-$50", null],
  ["1 lakh 50 rupees", null], ["1 lakh 50", null], ["a couple of hundred dollars", null], ["a couple hundred dollars", null], ["several thousand dollars", null], ["a few hundred rupees", null], ["one fifty dollars", null], ["one fifty", null], ["twenty thirty dollars", null], ["50 cents", null], ["20 dollars and 50 cents", null], ["20 dollars and 30 dollars", null], ["50 dollars each", null], ["2 point 5 dollars", null], ["minus 50 dollars", null], ["50 dollars minus 5 dollars", null], ["nineteen dollars ninety nine cents", null], ["nine ninety nine", null], ["$20 + $5", null], ["1 crore 20", null], ["1 lakh to 2 lakh rupees", null],
];

describe("the amount in a request", () => {
  it.each(AMOUNTS)("%s", (said, amount) => {
    for (const text of [`add ${said} for rent`, `add rent ${said}`, `I paid ${said} for rent`]) {
      const read = parseWriteRequest(text, ["IN", "US", "DE"]);
      expect(read, text).toMatchObject({ action: "add", amount });
      // What is left of an unclear amount is not a name.
      expect(read.description.toLowerCase(), text).toBe("rent");
      const inDaily = daily(text);
      // Daily takes the word "euros" off first, and "1,50" alone could be 150: it asks.
      if (amount === null || said === "1,50 euros") expect(inDaily.kind, text).toBe("ask");
      else expect(inDaily.entry?.amount, `${text}: ${inDaily.message}`).toBe(amount);
    }
    const edit = `change rent to ${said}`;
    expect(parseWriteRequest(edit, ["IN", "US", "DE"]).amount ?? null, edit).toBe(amount);
    expect(parseWriteRequest(edit, ["IN", "US", "DE"]).description.toLowerCase(), edit).toBe("rent");
    const changed = daily(edit);
    expect(changed.changes?.amount ?? null, edit).toBe(said === "1,50 euros" ? null : amount);
  });

  it.each([
    ["change rent from 500 to 600 dollars", 600, 500], ["change rent from twenty to thirty dollars", 30, 20], ["change rent from 5 thousand to 6 thousand rupees", 6000, 5000], ["change rent from 500 to 600 or 700 dollars", undefined, 500],
  ])("%s", (said, amount, current) => {
    const read = parseWriteRequest(said);
    expect(read.amount ?? undefined).toBe(amount);
    expect(read.current_amount).toBe(current);
  });
});

describe("numbers that are not the amount", () => {
  it.each([
    ["spent 20 dollars at 7 eleven", 20, "7 eleven"], ["spent 20 dollars at 7-Eleven", 20, "7-Eleven"], ["spent 20 dollars at Seven Eleven", 20, "Seven Eleven"], ["spent 20 at 7 eleven", 20, "7 eleven"], ["add 7-Eleven 20 dollars", 20, "7-Eleven"], ["add 7 eleven 20", 20, "7 eleven"],
    ["spent 45 dollars at Forever 21", 45, "Forever 21"], ["add 60 for 99 Ranch", 60, "99 Ranch"], ["add Studio 54 80 dollars", 80, "Studio 54"], ["add 800 dollars for iPhone 17", 800, "iPhone 17"], ["add 800 for iPhone 17", 800, "iPhone 17"], ["add $30 for two shirts", 30, "two shirts"], ["add 30 dollars for eleven apples", 30, "eleven apples"],
    ["add 45 for 3 days parking", 45, "3 days parking"], ["add 3 days parking 45", 45, "3 days parking"], ["add 45 for 2 coffees", 45, "2 coffees"],
    ["add 3 shirts for 45", null], ["add 3 days parking", null], ["add 7 eleven", null], ["add iPhone 17", null], ["add emi 3 of 12 500 rupees", null], ["add 401k 500 dollars", 500, "401k"], ["add dinner for two Rs. 500", 500, "dinner for two"], ["add lunch on May 5", null], ["add 5 star hotel 45", null], ["add vitamin B12 5k", 5000, "vitamin B12"],
  ])("%s", (said, amount, name) => {
    const read = parseWriteRequest(said.replace(/^spent/, "I spent"));
    expect(read.amount).toBe(amount);
    if (name) expect(read.description).toBe(name);
  });
  it("Daily keeps the shop's name", () => {
    expect(daily("spent 20 dollars at 7 eleven").entry).toMatchObject({ amount: 20, note: "7 eleven" });
    expect(daily("add 20 dollars for 7-Eleven").entry).toMatchObject({ amount: 20, note: "7-Eleven" });
  });
});

describe("answering “How much was it?”", () => {
  const ledger = { activeYear: "2026", years: { 2026: { ...emptyYear(2026), items: [] } } };
  beforeAll(() => putLedger(ledger));
  const ask = (message, pending = "") => handleWriteRequest({ message, pending, ledger, member: { id: "own-read", role: "owner" }, policy: DEFAULT_ASSISTANT_POLICY });
  it.each([
    ["add 10-15 thousand rupees for rent", "12000 rupees", 12000], ["add 10 to 15 thousand rupees for rent", "12000", 12000], ["add half of 90 rupees for rent", "45", 45], ["add 20 rupees and 30 rupees for rent", "50 rupees", 50],
  ])("%s, then %s", async (first, answer, amount) => {
    const asked = await ask(first);
    expect(asked.answer).toMatch(/How much/);
    expect((await ask(answer, asked.pending)).draft.intent.payload).toMatchObject({ label: "Rent", amount });
  });
});

describe("amounts that reached the model", () => {
  it.each([
    ["five k on travel", "⟦L1⟧ on travel"], ["two grand for rent", "⟦L1⟧ for rent"], ["a grand for rent", "⟦L1⟧ for rent"], ["I spent a grand", "I spent ⟦L1⟧"], ["it cost several thousand", "it cost ⟦L1⟧"], ["a couple of hundred for tea", "⟦L1⟧ for tea"], ["10 to 15 thousand for rent", "⟦L1⟧ to ⟦L2⟧ for rent"],
    ["10-15 thousand on rent", "⟦L2⟧-⟦L1⟧ on rent"], ["½ lakh rent", "⟦L1⟧ rent"], ["it costs 25 a week, 14 for parking", "it costs ⟦L1⟧ a week, ⟦L2⟧ for parking"],
  ])("%s", (said, sent) => expect(prepareOutboundLlmPayload({ userMessage: said }).userMessage).toBe(sent));
  it.each(["the grand total", "a grand piano", "two grand pianos", "the special k diet", "several of us", "a few days", "my 401k"])("leaves alone: %s", (said) => expect(prepareOutboundLlmPayload({ userMessage: said }).userMessage).toBe(said));
});

it.skipIf(process.env.COVERAGE)("a long hostile request is read in a moment", () => {
  const now = () => (process.threadCpuUsage ? process.threadCpuUsage().user / 1000 : performance.now());
  for (const piece of ["1 to ", "1-", "5,", "1 and a half ", "half a ", "20 dollars ", "seven ", "7 eleven ", "couple of ", "1/2 ", "2x", "5 k "]) {
    const text = `add ${piece.repeat(4000)}`.slice(0, 4000);
    parseWriteRequest(text);
    const started = now();
    parseWriteRequest(text);
    expect(now() - started, piece).toBeLessThan(process.threadCpuUsage ? 150 : 600);
  }
});
