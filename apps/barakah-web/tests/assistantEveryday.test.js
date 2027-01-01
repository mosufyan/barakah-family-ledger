/**
 * Everyday ways of asking that were once answered with the wrong thing, or with "I'm not sure", asked through the same door a
 * person uses. The book is made up, and every sum is worked out by hand from its lines.
 *
 * June to November, each month: 4,000 in; 1,500 rent, 500 Costco, 285 dinner, 10 Netflix, 5 Spotify, ₹1,700 (20 dollars) Reliance out:
 * 2,320, so 1,680 is left, and 500 of it goes to the car loan (300) and Umrah (200). December: 10 Netflix, 349 Kroger, 201 Costco, 48.50 dinner.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { answerMember } from "../lib/assistant/oneAnswer.js";
import { readAskedMore } from "../lib/assistant/askedMore.js";
import { inSeason } from "../lib/assistant/plainAsks.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { writeDailyBook } from "../lib/dailyBook.js";
import { sql } from "../lib/db.js";
import { dailySums, freshBook } from "../src/daily/book.js";
import { normalizeState } from "../src/model.js";

vi.mock("../lib/rates.js", async (original) => ({ ...(await original()), liveRates: async () => ({ USD: 1, INR: 85, AED: 3.6725, GBP: 0.75 }), monthRates: async () => ({}) }));

const TODAY = "2026-12-31";
const wallet = (id, name, kind, opening, more = {}) => ({ id, name, kind, currency: "USD", country: "US", icon: "creditcard.fill", color: "#3D7A9A", opening, inNetWorth: true, archived: false, ...more });
const RUPEES = { currency: "INR", country: "IN" };

function madeUp() {
  const b = freshBook();
  b.wallets = [
    // Today: 10,000 · 4,000 · 100 · 600 owed · 20,000 · 2,000 of 7,000 · 6,000 owed · 900 owed · ₹85,000 · ₹8,500
    wallet("bank", "City checking", "spending", 4608.5), wallet("nest", "Nest savings", "savings", 4000), wallet("cash", "Cash", "cash", 100),
    wallet("visa", "Visa card", "debt", -600), wallet("index", "Index fund", "investing", 20000, { invest: "etf" }), wallet("umrah", "Umrah fund", "savings", 800, { goal: 7000 }),
    wallet("car", "Car loan", "debt", -7800), wallet("aunt", "Aunt Sara loan", "debt", -900), wallet("inb", "India bank", "spending", 95200, RUPEES), wallet("inc", "India cash", "cash", 8500, RUPEES),
  ];
  let n = 0;
  const e = (date, amount, category, note, more = {}) => b.entries.push({ id: `e${(n += 1)}`, date, amount, category, note, type: "expense", wallet: "bank", ...more });
  e("2026-03-05", 1200, "education", "School fees");
  for (const m of ["06", "07", "08", "09", "10", "11"]) {
    e(`2026-${m}-01`, 4000, "salary", "Salary", { type: "income" });
    e(`2026-${m}-01`, 1500, "rent", "Rent");
    e(`2026-${m}-04`, 500, "groceries", "Costco");
    e(`2026-${m}-03`, 10, "subscriptions", "Netflix");
    e(`2026-${m}-03`, 5, "subscriptions", "Spotify");
    e(`2026-${m}-12`, 285, "restaurant", "Dinner");
    e(`2026-${m}-15`, 1700, "groceries", "Reliance", { wallet: "inb" });
    e(`2026-${m}-20`, 300, b.categories.find((c) => b.groups.find((g) => g.id === c.group)?.type === "savings").id, "Car", { type: "transfer", to: "car" });
    e(`2026-${m}-21`, 200, b.categories.find((c) => b.groups.find((g) => g.id === c.group)?.type === "savings").id, "Umrah", { type: "transfer", to: "umrah" });
  }
  e("2026-12-03", 10, "subscriptions", "Netflix");
  e("2026-12-10", 349, "groceries", "Kroger");
  e("2026-12-27", 201, "groceries", "Costco");
  e("2026-12-30", 48.5, "restaurant", "Dinner");
  b.budget.sections = [{ id: "s1", name: "Food", fixed: false, country: "US", lines: [{ category: "groceries", amount: 500 }] }];
  b.settings.countries = ["US", "IN"];
  b.settings.wallet = "bank";
  return b;
}

const ledger = normalizeState({ activeYear: "2026", onboardingDone: true, homes: ["US", "IN"], years: { 2026: { id: "2026", label: "2026", summary: { fxRate: 85 } } } });
let member;
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T18:00:00Z`) }); });
beforeEach(async () => {
  if (member) return;
  const id = `blind-${randomBytes(4).toString("hex")}`;
  await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, 'Zed Test', 'x', 'viewer', now())`, [id, `${id}@test.local`]);
  await writeDailyBook({ memberId: id, book: madeUp(), baseUpdatedAt: null });
  member = { id, role: "viewer", name: "Zed Test" };
});
afterAll(() => { vi.useRealTimers(); });

const ask = async (message, more = {}) => (await answerMember({ message, ledger, member, members: [member, { id: "o", name: "Mina Test", role: "owner" }], policy: DEFAULT_ASSISTANT_POLICY, today: TODAY, place: "dashboard", llmQuotaAvailable: false, ...more })).answer;
/** Each way of saying it, and what every answer to it must hold. */
const CASES = [
  ["what each visit costs: 3,201 over 7", ["What do I spend on average each time I go to Costco?", "How much is my average Costco visit?", "average spend per visit to Costco this year"], ["$457.29", "$3,201"]],
  ["two shops: 3,201 and 349", ["Did I spend more at Costco or Kroger this year?", "Which shop got more of my money this year, Costco or Kroger?"], ["Costco", "Kroger", "$3,201", "$349", "$2,852"]],
  ["two categories", ["Which costs me more this year, restaurants or groceries?", "What do I spend more on this year, groceries or restaurants?"], ["$1,758.50", "$3,670", "$1,911.50"]],
  ["why one month differs: 608.50 against 2,320", ["Why was December cheaper than November?", "Why did I spend less in December than in November?"], ["$1,711.50", "Rent", "$1,500", "$236.50"]],
  ["a price that stayed the same", ["Has Netflix gone up in price?", "Did Netflix get more expensive?"], ["Netflix", "$10", "same"]],
  ["which way spending goes: 1,749.50 a month after 2,320", ["Is my spending going up or down?", "Am I spending more or less than before?"], ["down", "$1,749.50", "$2,320"]],
  ["living on less than is usual", ["Could I live on 2000 a month?", "Can I live on $2,000 a month?", "Could I manage on 2000 dollars a month?"], ["$2,320", "$320"]],
  ["living on more than is usual", ["Could I live on 2500 a month?"], ["Yes", "$2,320", "$180"]],
  ["a goal reached sooner: 5,000 to go", ["How can I reach my Umrah goal faster?", "How do I get to my Umrah goal sooner?"], ["$5,000", "$200", "$300", "17 months", "$400", "13 months"]],
  ["a debt done sooner: 6,000 owed", ["How can I pay the car loan off quicker?", "How can I clear my car loan faster?"], ["$6,000", "$300", "$450", "14 months", "$600", "10 months"]],
  ["a goal by a month: 5,000 more in 6 months", ["How much do I need to save each month to have 7000 in Umrah by June?", "What must I put aside a month to have 7,000 in my Umrah fund by June 2027?"], ["$834", "$5,000", "6 months", "June 2027"]],
  ["which debt first", ["Should I pay the Visa card or the car loan first?", "Which should I pay off first, the Visa card or the car loan?"], ["$600", "$6,000", "interest"]],
  ["a limit, every month", ["Did I stay under my groceries limit every month?", "Have I kept to my groceries limit each month?"], ["1 of 10 months", "December 2026", "$50"]],
  ["slang for spending", ["How much did I blow on Netflix this year?", "How much did I splash out on Netflix this year?", "What did I fork out for Netflix this year?"], ["Netflix", "$70"]],
  ["slang, and a month", ["What did I cough up for dinner in October?"], ["$285", "October 2026"]],
  ["a season in one country: 3 times 1,700 rupees", ["How much did I spend in India in autumn?", "How much did I spend in India last autumn?"], ["₹5,100", "Nov 30, 2026"]],
  ["a season nobody wrote down", ["What did I spend last winter?"], ["December 2025", "February 2026"]],
  ["two bare months of their own", ["Compare my October and November"], ["$2,320", "October 2026", "November 2026"]],
];
describe("everyday questions, as people ask them", () => {
  for (const [what, ways, holds] of CASES) for (const message of ways) it(`${what}: ${message}`, async () => { const said = await ask(message); for (const part of holds) expect(said).toContain(part); });

  it("says what it cannot find, and never makes up a sum for it", async () => {
    expect(await ask("What do I spend on average each time I go to Starbucks?")).not.toMatch(/\$\d/);
    expect(await ask("Did I spend more at Costco or Starbucks this year?")).toMatch(/Starbucks/);
    expect(await ask("Has Spotify gone up in price?")).toContain("$5");
    expect(await ask("Has Hulu gone up in price?")).not.toMatch(/\$\d/);
  });
  it("does not claim more than it read", async () => {
    expect(await ask("What do I spend each time I go to Costco in India?")).not.toContain("$262.14");
    expect(await ask("Did I spend more at Costco or Kroger or Reliance?")).not.toContain("by **$469**");
    expect(await ask("Has Costco gone up in price?")).toMatch(/no one price.*\$457\.29/);
    expect(await ask("What was the difference between October and November?")).toMatch(/the same in both, \*\*\$2,320/);
    expect(await ask("How can I pay my loans off faster?")).toMatch(/Which one.*\n.*Visa card/);
    expect(await ask("How can I reach my goal faster?")).toContain("Umrah fund");
    expect(await ask("How much did I burn through in October?")).toContain("$2,320");
  });
  it("reads two times as two times, never as two shops", async () => {
    expect(await ask("Did I spend more on groceries in October than in December?")).toMatch(/\$520[\s\S]*\$550|\$550[\s\S]*\$520/);
    expect(await ask("Did I spend more on groceries in 2026 than in 2025?")).not.toMatch(/couldn't find “20/);
  });
  it("leaves the family's figures to Family", async () => {
    for (const message of ["How much did everyone together spend this year?", "How much did all of us together spend this year?"]) {
      const said = await ask(message);
      expect(said).not.toContain("$15,728");
      expect(said).toContain("2026");
    }
  });
});

/** Each of these was once answered with a confident figure for something else. */
describe("a question only half read is never answered as if it were whole", () => {
  const own = (entries, wallets, today = TODAY) => { const book = madeUp(); book.entries = entries.map((e, i) => ({ id: `x${i}`, type: "expense", wallet: "bank", category: "subscriptions", note: "", ...e })); if (wallets) book.wallets = wallets; const sums = dailySums(book, { USD: 1, INR: 85 }, today); return (said) => readAskedMore(said, { book, sums, today, money: (code, n) => `${code} ${n.toFixed(2)}`, categories: () => [] })?.answer ?? null; };
  const months = ["06", "07", "08", "09", "10", "11"];

  it("does not put a whole category in the place of a shop that is not there", async () => {
    expect(await ask("Did I spend more at Kroger or Walmart this year?")).toMatch(/couldn't find “Walmart”/);
    expect(await ask("What do I spend on average each time I go to Walmart?")).not.toMatch(/\$\d/);
  });
  it("says when one of the two is inside the other", async () => {
    expect(await ask("Did I spend more on groceries or at Costco this year?")).toContain("Costco is counted in Groceries as well");
  });
  it("adds “3000 more” to what is there", async () => {
    expect(await ask("How much do I need to save each month to have 3000 more in Umrah by June?")).toMatch(/\$500.*\$5,000/);
  });
  it("reads a date to its last word", async () => {
    // 5,000 to go: 17 months to May 2028, 12 months to December 2027.
    expect(await ask("How much do I need to save each month to have 7000 in Umrah by June 1, 2028?")).toMatch(/\$295.*May 2028/);
    expect(await ask("How much do I need to save each month to have 7000 in Umrah by December next year?")).toMatch(/\$417.*December 2027/);
  });
  it("does not read “500 less a month” as 500 a month", async () => {
    for (const said of ["Could I live on 500 less a month?", "Could I live on 300 more a month?"]) expect(await ask(said)).not.toMatch(/\$1,820|\$2,020|more\*\* than that/);
  });
  it.each(["How can I reach my house deposit goal faster?", "How can I pay off my mortgage and car loan faster?", "How can I pay off my student loan faster?"])("gives no plan for another goal or debt: %s", async (said) => {
    expect(await ask(said)).not.toMatch(/Umrah fund\*\* has|Car loan\*\* has|to go\*\*|left to pay/);
  });
  it("does not take a city break for City checking", async () => {
    const said = await ask("How much do I need to save each month to have 3000 for a city break by June?");
    expect(said).not.toContain("City checking");
    expect(said).toContain("$500");
  });
  it("counts what is paid to a card that is also used, and pay that goes straight into a goal", () => {
    const wallets = [...madeUp().wallets.map((w) => (w.id === "visa" ? { ...w, opening: -1000 } : w))], rows = months.flatMap((m) => [
      { date: `2026-${m}-01`, type: "income", category: "salary", amount: 3000 }, { date: `2026-${m}-01`, type: "income", category: "salary", amount: 500, wallet: "umrah" },
      { date: `2026-${m}-02`, type: "transfer", amount: 400, to: "visa" }, { date: `2026-${m}-03`, amount: 450, wallet: "visa" },
    ]), said = own(rows, wallets);
    expect(said("how can i pay off my visa card faster?")).toMatch(/usually pay USD 400\.00 a month.*USD 450\.00 a month of new spending/);
    expect(said("should i pay the visa card or the car loan first?")).toMatch(/Visa card:\*\* .*USD 400\.00 a month paid now/);
    expect(said("how can i reach my umrah goal faster?")).toMatch(/USD 500\.00, as now|reached its goal/);
  });
  it("dates a bare month by the one beside it, and says when either is not over", () => {
    const spent = [["2025-11-03", 100], ["2025-12-03", 40], ["2026-01-03", 30], ["2026-11-03", 900], ["2026-12-03", 5]].map(([date, amount]) => ({ date, amount })), said = own(spent, null, "2026-12-05");
    expect(said("why was december 2025 cheaper than november?")).toMatch(/November 2025 \(USD 100/);
    expect(said("why was january 2026 cheaper than december?")).toMatch(/December 2025 \(USD 40/);
    expect(said("why was november more expensive than december?")).toContain("December 2026 is not over yet");
  });
  it("leaves what is not a price to the steps that know it, and never joins two things into one", async () => {
    expect(await ask("Has my spending on groceries gone up?")).toMatch(/Groceries/);
    for (const said of ["Has my spending on groceries gone up?", "Has my index fund gone up?", "Has the dollar gone up?"]) expect(await ask(said)).not.toMatch(/so there is nothing to work out/);
    const apple = own([{ date: "2026-06-01", amount: 11, note: "Apple Music" }, { date: "2026-11-01", amount: 7, note: "Apple TV" }]);
    expect(apple("has apple gone up in price?")).toMatch(/More than one thing.*Apple Music.*Apple TV/);
    const hulu = own([{ date: "2026-06-01", amount: 11, note: "Hulu" }, { date: "2026-11-01", amount: 7, note: "Hulu" }]);
    expect(hulu("has the price of hulu changed?")).toMatch(/^Yes, it went down/);
    expect(own([{ date: "2026-06-01", amount: 0, note: "Hulu" }])("has hulu gone up?")).toBe(null);
  });
  it("does not look for a shop called Budget", async () => {
    for (const said of ["Did I spend more on groceries than my budget?", "Did I spend more on groceries than I should?"]) expect(await ask(said)).not.toMatch(/couldn't find “(?:Budget|I should)/i);
  });
  it("turns a season into days only when looking back", () => {
    for (const said of ["Add 50 for summer", "How much should I save for summer?", "What will I spend in summer 2027?", "What did I spend in summer 2027?"]) expect(inSeason(said, TODAY)).toBe(said);
    expect(inSeason("What did I spend last winter?", TODAY)).toBe("What did I spend from 1 December 2025 to 28 February 2026?");
  });
});
