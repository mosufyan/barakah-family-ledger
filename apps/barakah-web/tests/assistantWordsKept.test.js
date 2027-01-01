/**
 * Every word of a message is used, or Barakah asks or says so: no card with a word left over, and no figure that is
 * true of something else. The household is made up and has neither the USA nor India, so no dollar or rupee is its own.
 *
 * A usual month, June to November: QAR 10,000 comes in and BDT 25,000 rent from a flat; QAR 3,000 rent, 1,000 groceries and
 * 500 eating out go out; 400 goes to the car loan, 200 to Hajj and 100 to savings.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { answerMember } from "../lib/assistant/oneAnswer.js";
import { heldToTheQuestion } from "../lib/assistant/ask.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { validateWriteIntent } from "../lib/assistant/ledgerWrite.js";
import { notCovered } from "../lib/assistant/wordsUsed.js";
import { writeDailyBook } from "../lib/dailyBook.js";
import { sql } from "../lib/db.js";
import { freshBook } from "../src/daily/book.js";
import { normalizeState } from "../src/model.js";

vi.mock("../lib/rates.js", async (original) => ({ ...(await original()), liveRates: async () => ({ USD: 1, QAR: 3.64, BDT: 122, SAR: 3.75, INR: 85 }), monthRates: async () => ({}) }));

const TODAY = "2026-12-31";
const wallet = (id, name, kind, opening, more = {}) => ({ id, name, kind, currency: "QAR", country: "QA", icon: "creditcard.fill", color: "#3D7A9A", opening, inNetWorth: true, archived: false, ...more });
const TAKA = { currency: "BDT", country: "BD" };

function madeUp() {
  const b = freshBook(), saving = b.categories.find((c) => b.groups.find((g) => g.id === c.group)?.type === "savings").id;
  b.wallets = [
    wallet("bank", "Doha bank", "spending", 20000), wallet("cash", "Cash at home", "cash", 700), wallet("nest", "Savings", "savings", 5000), wallet("hajj", "Hajj fund", "savings", 1200, { goal: 12000 }),
    wallet("car", "Car loan", "debt", -10000), wallet("lent", "Bilal", "other", 0), wallet("flat", "Dhaka bank", "spending", 100000, TAKA),
  ];
  let n = 0;
  const e = (date, amount, category, note, more = {}) => b.entries.push({ id: `e${(n += 1)}`, date, amount, category, note, type: "expense", wallet: "bank", ...more });
  const move = (date, amount, to, note, more = {}) => e(date, amount, saving, note, { type: "transfer", to, ...more });
  for (const m of ["06", "07", "08", "09", "10", "11"]) {
    e(`2026-${m}-01`, 10000, "salary", "Salary", { type: "income" });
    e(`2026-${m}-02`, 25000, "income", "Dhaka flat rent", { type: "income", wallet: "flat" });
    e(`2026-${m}-02`, 3000, "rent", "Rent");
    e(`2026-${m}-05`, 1000, "groceries", "Corner market");
    e(`2026-${m}-12`, 500, "restaurant", "Dinner");
    move(`2026-${m}-15`, 400, "car", "Car loan"); move(`2026-${m}-16`, 200, "hajj", "Hajj"); move(`2026-${m}-17`, 100, "nest", "Savings");
  }
  move("2026-10-20", 900, "lent", "Lent to Bilal"); e("2026-11-20", 300, saving, "Bilal paid back", { type: "transfer", wallet: "lent", to: "bank" });
  e("2026-12-04", 600, "groceries", "Corner market"); e("2026-12-09", 100, "restaurant", "Dinner");
  b.budget.sections = [{ id: "s1", name: "Everyday", fixed: false, country: "QA", lines: [{ category: "groceries", amount: 800 }, { category: "restaurant", amount: 400 }] }];
  Object.assign(b.settings, { currency: "QAR", countries: ["QA", "BD"], wallet: "bank" });
  return b;
}

const ledger = normalizeState({ activeYear: "2026", onboardingDone: true, homes: ["QA", "BD"], years: { 2026: { id: "2026", label: "2026", rates: { QAR: 3.64, BDT: 122 }, summary: {}, zakatAssets: [{ id: "z1", category: "cash", amount: 72800, currency: "QAR", country: "QA" }] } } });
let member;
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T18:00:00Z`) }); });
beforeEach(async () => {
  if (member) return;
  const id = `kept-${randomBytes(4).toString("hex")}`;
  await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, 'Zed Test', 'x', 'editor', now())`, [id, `${id}@test.local`]);
  await writeDailyBook({ memberId: id, book: madeUp(), baseUpdatedAt: null });
  member = { id, role: "editor", name: "Zed Test" };
});
afterAll(() => { vi.useRealTimers(); });

const ask = (message, who = member) => answerMember({ message, today: TODAY, ledger, member: who, members: [member, { id: "o", name: "Mina Test", role: "owner" }], policy: DEFAULT_ASSISTANT_POLICY, app: "web" });
async function card(message) {
  const got = await ask(message);
  if (!got.draft) return `asks: ${got.answer}`;
  const rows = Object.fromEntries(got.draft.details.rows.map((r) => [r.label, r.value]));
  return [rows.Type, rows.Amount, rows.From ? `${rows.From} > ${rows.To}` : `${rows.Description}, ${rows.Wallet}`, rows.Date].join(" | ");
}

describe("a card only when every word was used", () => {
  it.each([
    ["put down 45 riyals taxi from monday", "Expense | QAR 45.00 | Taxi, Doha bank | Dec 28, 2026"],
    ["jot down 22 for parking on tuesday", "Expense | QAR 22.00 | Parking, Doha bank | Dec 29, 2026"],
    ["spent 35 on snacks friday", "Expense | QAR 35.00 | Snacks, Doha bank | Dec 25, 2026"],
    ["log 51.5 for a taxi 2 days ago", "Expense | QAR 51.50 | Taxi, Doha bank | Dec 29, 2026"],
    ["add 60 fuel cash at home", "Expense | QAR 60.00 | Fuel, Cash at home | Dec 31, 2026"],
    ["move 500 from doha bank to savings", "Transfer | QAR 500.00 | Doha bank > Savings | Dec 31, 2026"],
  ])("%s", async (said, wanted) => expect((await card(said)).replace(/\u00a0/g, " ")).toBe(wanted));
  it.each([
    "add 120 for the gym every month", "add 500 monthly for the cleaner", "add 60 fuel, 35 snacks and 110 pharmacy", "add 200 for dinner if imran pays me back", "add 30% of 700 for dinner",
    "put 1000 a month in something that gives 6 percent for ten years", "add 45 for a taxi with the blue zebra card",
  ])("no card: %s", async (said) => expect(await card(said)).toMatch(/^asks: /));
  it("a budget said for a year is asked about, and never saved as a month's", async () => expect(await card("set my groceries budget to 12000 a year")).toMatch(/^asks: /));
});

describe("worked out from their own Daily", () => {
  it.each([
    ["who owes us money", ["still owed to you", "600", "Bilal"]],
    ["how much moved from doha bank to savings this year", ["600", "**Doha bank** to **Savings**", "6 transfers"]],
    ["what percentage of the grocery budget is used", ["75%", "600", "800"]],
    ["how often did we go over on groceries this year", ["6 of 7 months"]],
    ["can I spend 250 more on groceries this month", ["No.", "50 over"]],
    ["what if groceries go down to 700", ["300 less", "3,600"]],
    ["how much each month to have the hajj fund by december 2028", ["400", "24 months", "9,600"]],
    ["what are we saving up for", ["Hajj fund", "20%"]],
    ["how much cash is in the house", ["700", "Cash at home"]],
    ["is our debt going down", ["**down**", "2,400"]],
    ["give 2.5% of my salary every month in charity, how much is that", ["250"]],
    ["rent we collected from the dhaka flat this year", ["1,50,000", "Dhaka flat rent", "6 times"]],
    ["split my spending by country for october to november", ["Qatar", "9,000", "100%"]],
    ["what are my savings", []],
  ])("%s", async (said, parts) => { const { answer } = await ask(said); for (const part of parts) expect(answer.replace(/\u00a0/g, " "), said).toContain(part); });
  it("zakat is in the household's own money", async () => {
    const { answer } = await ask("how much zakat is due this year");
    expect(answer).toMatch(/QAR/); expect(answer).not.toMatch(/₹|INR/);
  });
});

describe("no rupees where there is no India", () => {
  it("setting the rate makes no card for a rupee rate", async () => { const { answer, draft } = await ask("set the exchange rate to 3.7", { ...member, role: "owner" }); expect(draft).toBeNull(); expect(answer).toContain("Qatari Riyal and Bangladeshi Taka"); });
  it("freezing the year shows none", () => { const made = validateWriteIntent({ action: "fx_freeze", yearId: "2026", payload: { frozen: true } }, { ledger }); expect(made.ok).toBe(true); expect(JSON.stringify(made)).not.toContain("₹"); });
});

describe("a figure only when every word that matters was used", () => {
  it.each(["how much did the blue zebra cost", "is 4000 for groceries sensible", "did zebras cost more than groceries", "how much of the groceries was for the picnic"])("honest: %s", async (said) => expect((await ask(said)).answer).toMatch(/^(?:I'm not sure|I couldn't find|I didn't understand|I can only help)/));
  it("names the word", () => expect(notCovered("rent we collected this year", "Your family's spending in **2026**:\n- **Rent:** QAR 3,000, Qatar")).toBe("collected"));
  it("wants a number they gave", () => expect(notCovered("is 1800 for groceries ok", "Yes. **Groceries:** QAR 900 this month, so it fits")).toBe("1800"));
  it.each([["hiya wat did we spend on grocries last month", "**Groceries** came to QAR 900 in November 2026"], ["how much went on petrol", "You spent QAR 90 on Fuel this month"]])("a slip or another word for it is fine: %s", (q, a) => expect(notCovered(q, a, { means: { fuel: "petrol diesel" } })).toBe(""));
  it("an answer understood in another language stands", () => {
    const result = { answer: "You spent **QAR 90** on Fuel", usedLlm: true };
    expect(heldToTheQuestion(result, { question: "petrol par kitna", tongue: "hi", ledger })).toBe(result);
  });
});

describe("true, plain answers about the app", () => {
  it.each([
    ["is my data shared with the people who run this app", ["Not unless your household lets them in", "not end-to-end encryption"]],
    ["what's the difference between Daily and fixed costs", ["guide only", "never added to the totals"]],
    ["how do i make somebody else the owner", ["one Household owner", "Barakah admin"]],
    ["add my cousin Tahmid to the family", ["Invite someone"]],
    ["I want Mina to see only the qatar side", ["That can't be set"]],
    ["what sort of things can you do for me", ["Here is what I can do"]],
    ["when does ramadan begin, and what should we set aside", ["Ramadan", "one question at a time"]],
  ])("%s", async (said, parts) => { const owner = { ...member, role: "owner" }, { answer } = await ask(said, owner); for (const part of parts) expect(answer, said).toContain(part); });
});
