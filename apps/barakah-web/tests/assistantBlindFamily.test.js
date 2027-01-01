/**
 * Family, guide, zakat and Hindi, Urdu and Arabic questions a blind test answered wrongly, each with other ways to say it,
 * asked through the real route. The rule: an answer to a different question is the worst result.
 * The book is made up, and every sum here is worked out by hand from the lines below.
 *
 * Every month: 4,000 salary; 1,000 rent, 40 insurance, 40 sadaqah, ₹850 (10 dollars) of groceries in India, and electricity
 * of 40, but in June to August 100 in 2025 and 120 in 2026. Also every month:
 *   2025: groceries 300, eating out once for 100, fuel 50       2026: groceries 400, eating out twice for 100, fuel 60
 * Once: holidays 500 in July 2025 and 300 in July 2026; a car repair of 150 in April 2026; ₹8,500 flat rent on 5 November 2026.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as ASK } from "../api/assistant/ask.js";
import { createSession } from "../lib/auth.js";
import { writeDailyBook } from "../lib/dailyBook.js";
import { sql } from "../lib/db.js";
import { barakahAsks, dailySums, freshBook } from "../src/daily/book.js";
import { applyDailySend } from "../src/daily/send.js";
import { fixedRates } from "../src/homes.js";
import { normalizeState } from "../src/model.js";
import { inOtherWords } from "../lib/assistant/plainQuestion.js";
import { putLedger } from "./helpers/ledger.js";

vi.mock("../lib/rates.js", async (original) => ({ ...(await original()), liveRates: async () => ({ USD: 1, INR: 85 }), monthRates: async () => ({}) }));

const ORIGIN = "http://localhost", TODAY = "2026-12-31";
const PEOPLE = { owner: { id: "blindfam-owner", role: "owner", name: "Owner" }, contributor: { id: "blindfam-contributor", role: "contributor", name: "Helper" }, viewer: { id: "blindfam-viewer", role: "viewer", name: "Looker" } };
const wallet = (id, name, kind, opening, more = {}) => ({ id, name, kind, currency: "USD", country: "US", icon: "creditcard.fill", color: "#3D7A9A", opening, inNetWorth: true, archived: false, ...more });
const RUPEES = { currency: "INR", country: "IN" };

function madeUp() {
  const b = freshBook(), saving = b.categories.find((c) => b.groups.find((g) => g.id === c.group)?.type === "savings").id;
  b.wallets = [
    wallet("bank", "City checking", "spending", 20000), wallet("hdfc", "HDFC account", "spending", 250000, RUPEES), wallet("inc", "India cash", "cash", 0, RUPEES),
    wallet("umrah", "Umrah fund", "savings", 0, { goal: 4000 }), wallet("index", "Index fund", "investing", 1000, { invest: "etf", start: 1000 }), wallet("gold", "Gold", "investing", 500, { invest: "gold" }),
    wallet("mf", "Mutual fund", "investing", 0, { ...RUPEES, invest: "mutual-funds" }),
  ];
  let n = 0;
  const e = (date, amount, category, note, more = {}) => b.entries.push({ id: `e${(n += 1)}`, date, amount, category, note, type: "expense", wallet: "bank", ...more });
  const move = (date, amount, note, from, to) => e(date, amount, saving, note, { type: "transfer", wallet: from, to });
  for (const y of [2025, 2026]) for (let i = 1; i <= 12; i += 1) {
    const day = (d) => `${y}-${String(i).padStart(2, "0")}-${String(d).padStart(2, "0")}`, now = y === 2026;
    e(day(1), 4000, "salary", "Salary", { type: "income" });
    e(day(1), 1000, "rent", "Rent");
    e(day(5), 40, "insurance", "Car insurance");
    e(day(6), 40, "sadaqah", "Sadaqah");
    e(day(8), 850, "groceries", "Kirana", { wallet: "hdfc" });
    e(day(10), now ? 400 : 300, "groceries", "Costco");
    e(day(14), 100, "restaurant", "Dinner");
    if (now) e(day(24), 100, "restaurant", "Lunch");
    e(day(20), now ? 60 : 50, "fuel", "Shell");
    e(day(25), i >= 6 && i <= 8 ? (now ? 120 : 100) : 40, "electricity", "Electricity bill");
    move(day(9), 5000, "SIP", "hdfc", "mf");
    move(day(21), 100, "Index fund", "bank", "index");
    if (now) move(day(22), 100, "Umrah", "bank", "umrah");
  }
  e("2025-07-17", 500, "travel", "Lake house");
  e("2026-07-17", 300, "travel", "Cabin");
  e("2026-04-18", 150, "car", "Car repair");
  e("2026-11-05", 8500, "income", "Flat rent received", { type: "income", wallet: "hdfc" });
  e("2026-12-15", 340, "profit", "Gain", { type: "income", wallet: "index" });
  const bill = (id, category, amount, note, next) => ({ id, type: "expense", category, amount, note, wallet: "bank", repeats: "month", start: `2025-01-${next.slice(8)}`, next });
  b.bills = [bill("b1", "subscriptions", 10, "Netflix", "2027-01-03"), bill("b2", "rent", 1000, "Rent", "2027-01-01")];
  b.budget.sections = [{ id: "s1", name: "Food", fixed: false, country: "US", lines: [{ category: "restaurant", amount: 150 }] }, { id: "s2", name: "India", fixed: false, country: "IN", lines: [{ category: "groceries", amount: 1000 }] }];
  b.settings.countries = ["US", "IN"];
  b.settings.wallet = "bank";
  return b;
}
const year = (id) => ({ id, label: id, summary: { fxRate: 85 } });
function ledger() {
  const state = normalizeState({ activeYear: "2026", onboardingDone: true, homes: ["US", "IN"], years: { 2025: year("2025"), 2026: year("2026") } });
  const book = madeUp(), asks = barakahAsks(book, dailySums(book, { USD: 1, INR: 85, months: {}, years: fixedRates(state, 2026) }, TODAY));
  const sent = applyDailySend(state, { auto: true, asks: asks.map((a) => ({ ...a, member: PEOPLE.owner.id, owner: true })) });
  expect(sent.ok).toBe(true);
  return state;
}

const cookies = {};
async function ask(message, who = "owner", more = {}) {
  const res = await ASK(new Request(`${ORIGIN}/api/assistant/ask`, {
    method: "POST", body: JSON.stringify({ message, today: TODAY, place: "dashboard", ...more }),
    headers: { origin: ORIGIN, host: "localhost", "content-type": "application/json", cookie: cookies[who], "x-real-ip": randomBytes(4).join(".") },
  }));
  expect(res.status, message).toBe(200);
  return res.json();
}
const words = async (message, who) => (await ask(message, who)).answer.replace(/\n/g, " ");
/** Every one of the parts is in the answer. */
async function says(message, parts, who) { const got = await words(message, who); for (const part of [parts].flat()) expect(got, message).toContain(part); return got; }
const REPORT = /snapshot|\*\*Income:\*\*|^Expenses in|\*\*Total:\*\*/;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T18:00:00Z`) });
  vi.stubGlobal("fetch", async () => { throw new Error("no network in tests"); });
  for (const p of Object.values(PEOPLE)) await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, $3, 'x', $4, now()) on conflict (id) do nothing`, [p.id, `${p.id}@example.test`, p.name, p.role]);
});
beforeEach(async () => {
  for (const table of ["rate_limit_buckets", "assistant_quota_buckets", "assistant_drafts"]) await sql(`delete from ${table}`);
  await putLedger(ledger());
  for (const p of Object.values(PEOPLE)) cookies[p.role] = (await createSession(p.id)).cookie.split(";")[0];
  for (const p of Object.values(PEOPLE)) await writeDailyBook({ memberId: p.id, book: madeUp(), baseUpdatedAt: null });
});
afterAll(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("a total is never given for a question that asked for more", () => {
  it.each(["asdfghjkl", "is groceries tax deductible", "money", "how much did we spend per person", "how much did we pay in taxes", "total cash spent", "who paid for the insurance", "how much was groceries before we moved", "groceries for helper", "is it safe to buy a car now"])("%s", async (q) => {
    const got = await ask(q);
    expect(got.answer).toMatch(/^I'm not sure/);
    expect(got.answer).not.toMatch(REPORT);
    expect(got.answer).toContain("You could ask:");
  });
  // Two shops a month in 2026: 400 dollars, and 850 rupees at 85 to the dollar, which is 10. 12 times 410 is 4,920, over 24.
  it("the average of one grocery trip is worked out, never the total alone", async () => { await says("average grocery trip cost", ["**$205 each time** on average", "$4,920 over 24 transactions"]); });
  it.each(["how are we doing", "summary of 2026", "give me a summary of our money", "2025 overview"])("a real wish for the picture still gets it: %s", async (q) => expect(await words(q)).toMatch(/2025|2026/));
  it.each(["just spent 30 dollars at target", "i paid 45 for petrol", "we paid the plumber 120 yesterday", "please shift 500 around"])("something told never gets a report: %s", async (q) => expect(await words(q)).not.toMatch(REPORT));
});

describe("part of a month", () => {
  // 1 to 15 June: 1,000 + 40 + 40 + 10 + 400 + 100.
  it.each(["spending between 1 june and 15 june 2026", "spending from june 1 to june 15", "what did we spend 1-15 june 2026", "between 1st and 15th of june what did we spend", "spent from 1 jun till 15 jun 2026"])("%s", async (q) => { await says(q, ["$1,590.00", "Jun 1, 2026 to Jun 15, 2026"]); });
  it("counts two weeks as fourteen days", async () => { await says("how much did we spend in the first two weeks of june", ["$1,590.00", "Jun 14, 2026"]); });
  it("keeps the category", async () => { await says("how much did i spend on groceries between 1 june and 15 june", ["$410.00", "Groceries"]); });
  // Only the days are rewritten, so the thing is never lost: fuel is 60, on the 20th.
  it.each(["between 10 and 23 may 2026, what did fuel cost me?", "how much money have I put into fuel from May 10 to May 23 2026 as an expense", "sum up my fuel expenses from May 10 to May 23 2026", "fuel between 10 and 23 May 2026, how much did I spend?", "what did fuel cost between 10 and 23 may 2026"])("one thing in part of a month: %s", async (q) => { await says(q, ["$60.00", "Fuel"]); });
  it("subscriptions in a stretch of time are what was paid, not the list of them", async () => { expect(await words("my expenses for subscriptions in January")).not.toContain("You pay for"); expect(await words("how much money went to Netflix from me in March?")).not.toContain("a year"); });
  it.each([["june 1-15", "$1,590.00"], ["groceries june 1 to june 15", "$410.00"], ["electricity from 1 july to 31 july", "$120.00"]])("no verb, and never a card: %s", async (q, sum) => { const got = await ask(q); expect(got.answer).toContain(sum); expect(got.drafts ?? []).toHaveLength(0); });
  // April 16 to 30: 60 + 100 + 40 and the repair of 150. May 16 to 31 has no repair.
  it.each(["compare 16-30 april with 16-31 may", "did we spend more between 16 and 30 april than between 16 and 31 may"])("two stretches: %s", async (q) => { await says(q, ["April 16, 2026 to April 30, 2026:** $350", "May 16, 2026 to May 31, 2026:** $200", "$150 more from April"]); });
  // 18 February to 19 March: 60 + 100 + 40, then 1,000 + 40 + 40 + 10 + 400 + 100.
  it.each(["how much did we spend during ramadan", "spending over ramadan", "how much did we spend in ramadhan 2026", "what did we spend in ramzan"])("Ramadan's own days: %s", async (q) => { await says(q, ["$1,790.00", "Feb 18, 2026 to Mar 19, 2026"]); });
  // Thirty days of Ramadan, beside the thirty before it.
  it.each(["did our spending go up in ramadan", "did spending go up in Ramadan"])("Ramadan beside the days before it: %s", async (q) => { await says(q, ["**Ramadan, February 18, 2026 to March 19, 2026:** $1,790", "**January 19, 2026 to February 17, 2026:** $"]); });
  it("another year's Ramadan has other days", async () => { await says("how much did we spend in ramadan 2025", "Mar 1, 2025 to Mar 29, 2025"); });
});

describe("Family, by its own months", () => {
  // Fuel 12 x 60, insurance 12 x 40, the repair 150.
  it.each(["how much have we spent on the car this year, fuel insurance and repairs all together", "how much altogether on fuel, insurance and car costs in 2026", "fuel, insurance and car costs combined this year"])("several categories: %s", async (q) => { await says(q, ["$1,350", "**Fuel:** $720", "**Insurance:** $480"]); });
  it.each(["is our eating out getting worse", "are our restaurant bills getting out of hand", "is our eating out creeping up", "has our eating out got worse this year"])("getting worse: %s", async (q) => { await says(q, ["up 100%", "$2,400", "$1,200"]); });
  it("says when the thing is not there", async () => { await says("is our smoking getting worse", "couldn't find “smoking”"); });
  it.each(["what if we halved eating out", "if we cut eating out in half how much would we save", "how much would we save by halving our eating out", "what would halving restaurants save us"])("half: %s", async (q) => { await says(q, "$1,200 a year"); });
  it("one change at a time", async () => { await says("what if we halve groceries and double fuel", "one change at a time"); });
  it.each(["what if petrol doubled", "what would it cost us if fuel prices doubled", "what happens if fuel doubles"])("double: %s", async (q) => { await says(q, "$720 a year"); });
  it.each(["which categories went down this year", "what did we spend less on this year", "which costs dropped compared to last year", "did any category go down this year"])("went down: %s", async (q) => { const got = await says(q, ["**Holidays:** $500 to $300, $200 less", "**1 category**"]); expect(got).not.toContain("Groceries"); });
  // The average of 360 and 300.
  it.each(["what will electricity cost us next summer", "how much will electricity be next summer", "estimate next summer's electric bill"])("next summer: %s", async (q) => { await says(q, ["$330", "June 2027 to August 2027"]); });
  // 480 of 48,000 + 100 + 340.
  it.each(["what share of our income goes to charity", "what percentage of our income is given to charity", "how much of our income did we give away this year"])("given away: %s", async (q) => { await says(q, ["**1.0%**", "$480 of $48,440"]); });
  it.each(["are we better off this year than last", "are we doing better than last year", "are we worse off than last year"])("better off: %s", async (q) => { await says(q, ["2025", "2026", "less"]); });
  it.each(["groceries us vs india", "compare us with india for groceries in 2026", "groceries in usa or india, which is more"])("one thing in two countries: %s", async (q) => { await says(q, ["Groceries", "$4,800", "₹10,200"]); });
  it.each(["compare fuel in the first half and the second half of 2026", "fuel in the first half vs the second half of 2026", "compare fuel in h1 and h2 2026"])("halves of a year: %s", async (q) => { await says(q, ["January to June 2026", "July to December 2026", "$360"]); });
});

describe("what only their own Daily knows", () => {
  it.each(["total cash across all accounts", "how much cash do we have in total", "all our money in the banks together"])("cash: %s", async (q) => { await says(q, ["$73,419.41", "$70,830", "$1,200"]); });
  it.each(["whats our return on the index fund", "how did our index fund do this year", "did we make any money on the index fund", "what's the gain on our index fund"])("growth: %s", async (q) => { await says(q, ["$3,740", "$3,400", "$340", "10%"]); });
  it.each(["did we make or lose money on gold", "are we losing money on gold", "have we made a profit on gold", "is our gold worth more than we paid"])("nothing recorded: %s", async (q) => { await says(q, ["I can't say", "$500", "not recorded", "Add what you put in"]); });
  it("says what was put in, for one wallet, a kind and a country", async () => {
    await says("how much have I invested in the index fund", ["ou put in **$3,400**", "$3,740", "$340"]);
    await says("what is the index fund worth", ["$3,740", "**You put in:** $3,400"]);
    await says("how much have I invested in gold", "not recorded");
    await says("what's my gain on my investments in the USA", ["$340", "not recorded"]);
  });
  it("best only when one can be named", async () => {
    await says("which investment did best", "I can't say which did best: only **Index fund** has what you put in recorded");
    await says("worst investment", "I can't say which did worst");
  });
  it.each(["how much have we put in SIP since 2025", "how much sip have we done since 2025"])("put in: %s", async (q) => { await says(q, ["₹1,20,000", "24 payments"]); });
  it.each(["what bills are coming up", "upcoming payments", "which bills are due soon", "what's due in january", "what do we have to pay next week"])("bills: %s", async (q) => { await says(q, ["$1,010", "**Netflix:** $10, January 3, 2027", "**Rent:** $1,000, January 1, 2027"]); });
  it.each(["how much is netflix a month", "netflix cost", "what is netflix costing me", "what do we pay for netflix each month"])("one bill: %s", async (q) => { await says(q, ["$10 a month", "$120 a year"]); });
  it.each(["whats our eating out budget", "how much is the eating out budget", "budget for eating out"])("one budget: %s", async (q) => { await says(q, ["$150", "$200", "$50 over"]); });
  it.each(["how many times did we eat out in december", "number of times we ate out in december", "how often did we eat out in december"])("times: %s", async (q) => { await says(q, ["**2 times** in December 2026", "$200"]); });
  it.each(["when did we last pay for car repair", "when did we last have the car repaired", "when was the last car repair"])("last time: %s", async (q) => { await says(q, ["April 18, 2026", "$150"]); });
  it.each(["did we get the rent from the india flat in november", "did the india flat rent arrive in november", "has the flat rent come in for november"])("came in: %s", async (q) => { await says(q, ["Yes", "₹8,500", "November 5, 2026"]); });
  it.each(["how are we doing on the umrah goal", "how much more do we need for umrah", "umrah goal progress"])("goal: %s", async (q) => { await says(q, ["$1,200 of $4,000", "**30%**", "$2,800"]); });
  it.each(["how much did we take out of savings this year", "have we dipped into our savings this year"])("taken out: %s", async (q) => { await says(q, ["Nothing was taken out", "$1,200"]); });
  it.each(["how much do we send to india every month", "how much money did we send back to india this year"])("sent: %s", async (q) => { await says(q, "no money sent to India"); });
  // 24 December has the lunch of 100, and Costco is 400 a month in 2026.
  it.each([["what did we spend on 24 dec", "$100.00"], ["how much did we spend on december 24th", "$100.00"], ["how much did we spend at costco this year", "$4,800.00"], ["what did we pay to costco last month", "$400.00"], ["how many days until rent", "**1 day**"], ["how much was the last electricity bill", "December 25, 2026"]])("%s", async (q, part) => { await says(q, part); });
  it.each([["any subscriptions i should cancel?", "$120"], ["what am i subscribed to", "Netflix"], ["we r bleeding money help", "Where you could save"], ["money just disappears every month", "Where you could save"]])("%s", async (q, part) => { await says(q, part); });
});

describe("near things that must stay as they were", () => {
  it("a goal with a sum is not a question about the date of Hajj", async () => { expect(await words("how many months until I have $7500 for Hajj")).not.toContain("days of Hajj"); });
  it("the year before last is a time, not a thing", async () => { expect(await words("How many times did I buy fuel the year before last?")).not.toContain("fuel before"); });
  it("times between two months", async () => { await says("How many times did I buy fuel between January and February 2026?", ["**2 times**", "$120"]); });
  it("what is owned less what is owed is net worth", async () => { await says("what is everything I own minus what I owe?", "net worth"); });
});

describe("moving money between their own wallets, in the money of the first", () => {
  it.each(["shift 10k from hdfc to cash india", "transfer 10000 rupees from hdfc to india cash", "move 10000 to india cash from hdfc"])("%s", async (q) => {
    const got = await ask(q);
    expect(got.drafts?.[0]?.intent?.payload, q).toMatchObject({ type: "transfer", amount: 10000, wallet: "hdfc", to: "inc" });
  });
});

describe("a country said in reply", () => {
  it.each([["usa", "$90.00"], ["india", "₹90.00"], ["the US", "$90.00"]])("%s", async (reply, sum) => {
    const first = await ask("set grocery budget to 90");
    expect(first.pendingWrite, first.answer).toBeTruthy();
    const got = await ask(reply, "owner", { pendingWrite: first.pendingWrite });
    expect(got.answer).toContain(sum);
    expect(got.drafts).toHaveLength(1);
  });
});

describe("how the app works", () => {
  it.each([
    ["whats the difference between a viewer and a contributor", "counts in Family", "owner"], ["contributor vs viewer", "counts in Family", "owner"], ["what is a contributor", "**Contributor:**", "owner"], ["what can i do as a viewer", "**Viewer:**", "viewer"],
    ["why cant i add anything", "own Daily", "viewer"], ["why can't i change the family figures", "You are a Viewer", "viewer"],
    ["how do i get my wife on here", "**Invite someone**", "owner"], ["add my brother to the family", "**Invite someone**", "owner"], ["how do i add another country", "Add or remove countries", "owner"], ["where do i set a budget", "Where it is", "owner"],
    ["can i scan a receipt", "does not read the amount", "owner"], ["how do i sign in with face id", "passkey", "owner"], ["my balance is wrong", "isn't connected to your bank", "owner"], ["my wallet doesn't match the bank", "isn't connected to your bank", "contributor"],
  ])("%s", async (q, part, who) => { await says(q, part, who); });
  it.each(["is my data safe", "is my data encrypted", "how secure is this app"])("security words are true: %s", async (q) => {
    const got = await says(q, ["in one database", "only reach its own records", "encrypted"]);
    expect(got).not.toMatch(/own database|separate database|no one can ever/i);
  });
  it.each(["can the admin see my money", "can barakah staff read our ledger", "can the app developers see our data"])("only when let in: %s", async (q) => { await says(q, ["Not unless your household lets them in", "for how long"]); });
  it("other households, and what it can't speak for", async () => {
    await says("can other families see our figures", "Each household can only reach its own records", "viewer");
    await says("do you sell our data", "I can't speak for the people who run Barakah");
    expect(await words("is it safe to buy a car now")).not.toContain("Kept apart");
    expect(await words("are our totals different from last year")).not.toContain("connected to your bank");
    await says("when is the next eid", "March 9, 2027");
    await says("who can see my data", ["only you, unless you share it", "Barakah admin"]);
  });
});

describe("zakat rules in general words, with a scholar for one's own case", () => {
  it.each([
    ["can i give zakat to my brother", "Commonly, yes"], ["is my poor sister allowed to receive my zakat", "Commonly, yes"], ["can i pay zakat to my parents", "Commonly, no"], ["can i give zakat to my son", "Commonly, no"],
    ["who can receive zakat", "9:60"], ["how much zakat al fitr do i pay", "2.5 to 3 kg"], ["what is fitrana", "Zakat al-Fitr"], ["zakat al fitr for 5 people", "12.5 to 15 kg"],
    ["do i take my mortgage off before zakat", "12 months"], ["does debt reduce zakat", "12 months"],
  ])("%s", async (q, part) => { const got = await says(q, part); expect(got).toMatch(/scholar/i); });
});

describe("Hindi, Urdu and Arabic, in either letters", () => {
  it.each([
    ["is mahine kitna kharch hua", "December 2026"], ["pichle mahine kitna kharcha hua", "November 2026"], ["इस महीने कितना खर्च हुआ", "December 2026"], ["اس مہینے کتنا خرچ ہوا", "December 2026"], ["كم صرفنا هذا الشهر", "December 2026"], ["kam sarafna hatha el shahr", "December 2026"],
    ["pichle saal bahar khane par kitna kharch hua", "$1,200"], ["पिछले साल पेट्रोल पर कितना खर्च हुआ", "$600"], ["كم صرفنا على البنزين هذا السنة", "$720"],
  ])("%s", async (q, part) => { await says(q, part); });
  it.each([
    ["zakat kis ko de sakte hain", "9:60"], ["kya main zakat apne bhai ko de sakta hoon", "Commonly, yes"], ["کیا میں اپنی بہن کو زکوٰۃ دے سکتا ہوں", "Commonly, yes"], ["هل يجوز أن أعطي الزكاة لأخي", "Commonly, yes"], ["ज़कात किसे दे सकते हैं", "9:60"],
    // November: 4,000 and the flat's 100 in; 1,000 + 40 + 40 + 10 + 400 + 200 + 60 + 40 out.
    ["पिछले महीने कितनी बचत हुई", "$2,310"], ["pichle mahine kitna bacha", "$2,310"], ["petrol pe is saal kitna laga", "$720"], ["mera balance kya hai", "Your bank balances"],
  ])("rules, savings and balances: %s", async (q, part) => { await says(q, part); });
  it.each([
    ["mujhe koi kahani sunao", /^Maaf kijiye/], ["मुझे एक कविता सुनाओ", /^माफ़ कीजिए/], ["مجھے ایک کہانی سناؤ", /^معاف کیجیے/], ["أخبرني نكتة", /^عذرًا/],
    ["is mahine kitna kharch hua jab hum shimla gaye", /^Maaf kijiye/],
  ])("not understood is said in that language, with no figures: %s", async (q, start) => {
    const got = await ask(q);
    expect(got.answer).toMatch(start);
    expect(got.answer).not.toMatch(/\$|₹\d|snapshot/);
  });
  it.each(["is", "can we save more", "tel me our rent", "what is the total", "kids school fees", "Kam's birthday gift 20", "main street dinner 40"])("English is not taken for another language: %s", (q) => expect(inOtherWords(q)).toBeNull());
  it("reads a payment in Hindi as one", async () => {
    const got = await ask("aaj 200 rupees sabzi par kharch kiye");
    expect(got.drafts?.[0]?.intent?.payload).toMatchObject({ type: "expense", amount: 200, category: "groceries", wallet: "hdfc" });
  });
});
