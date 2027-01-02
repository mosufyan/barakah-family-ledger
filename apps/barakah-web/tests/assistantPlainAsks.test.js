/**
 * Everyday questions about somebody's own budgets, wallets and single transactions, through the real route with nothing
 * sent anywhere. Each of these once got a plain total, another question's answer, a card for the wrong place, or "I can
 * only help with Barakah". The figures are made up, and small enough to add up by hand.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as ASK } from "../api/assistant/ask.js";
import { VIEWER_WRITE_MESSAGE } from "../lib/assistant/permissions.js";
import { createSession } from "../lib/auth.js";
import { writeDailyBook } from "../lib/dailyBook.js";
import { sql, withHousehold } from "../lib/db.js";
import { saveHouseholdDefaults } from "../lib/householdControls.js";
import { barakahAsks, dailySums, freshBook } from "../src/daily/book.js";
import { applyDailySend } from "../src/daily/send.js";
import { fixedRates } from "../src/homes.js";
import { normalizeState } from "../src/model.js";
import { putLedger } from "./helpers/ledger.js";

vi.mock("../lib/rates.js", async (original) => ({ ...(await original()), liveRates: async () => ({ USD: 1, GBP: 0.8, INR: 80 }), monthRates: async () => ({}) }));

// The made-up figures belong to this day. The server takes a day from the app only when its own clock is near it.
vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-31T20:00:00Z") });
const TODAY = "2026-12-31", ROLES = ["owner", "contributor", "viewer"], cookies = {};
const wallet = (id, name, kind, opening, more = {}) => ({ id, name, kind, currency: "GBP", country: "GB", icon: "creditcard.fill", color: "#3D7A9A", opening, inNetWorth: true, archived: false, ...more });
const RUPEES = { currency: "INR", country: "IN" };
function madeUp() {
  const b = freshBook();
  b.wallets = [
    wallet("bank", "Thistle", "spending", 1000), wallet("cash", "Cash", "cash", 200), wallet("rainy", "Rainy day fund", "savings", 700), wallet("house", "House deposit", "savings", 5000, { goal: 10000 }), wallet("hajj", "Hajj fund", "savings", 1000, { goal: 4000 }),
    wallet("shares", "Shares", "investing", 3000, { invest: "etf" }), wallet("gold", "Gold", "investing", 1000, { invest: "gold" }),
    wallet("car", "Car loan", "debt", -2400), wallet("rupee", "Peacock", "spending", 10000, RUPEES),
  ];
  let n = 0;
  const e = (date, amount, category, note, more = {}) => b.entries.push({ id: `e${(n += 1)}`, date, amount, category, note, type: "expense", wallet: "bank", ...more });
  for (let i = 1; i <= 12; i += 1) {
    const day = (d) => `2026-${String(i).padStart(2, "0")}-${d}`;
    e(day("01"), 2000, "salary", "Salary", { type: "income" });
    e(day("02"), 800, "rent", "Rent");
    e(day("06"), 100, "groceries", "Corner shop");
    e(day("12"), i === 11 ? 90 : 40, "restaurant", "Supper");
    e(day("15"), 50, "fuel", "Garage");
    e(day("20"), 100, "transfer", "", { type: "transfer", to: "car" });
    e(day("21"), 800, "groceries", "Bazaar", { wallet: "rupee" });
  }
  e("2026-07-10", 30, "clothes", "Shirt"); e("2026-05-10", 500, "clothes", "Coat");
  e("2026-09-03", 250, "education", "School");
  b.budget.sections = [{ id: "s1", name: "Home", country: "GB", fixed: false, lines: [{ category: "groceries", amount: 120 }, { category: "restaurant", amount: 60 }, { category: "fuel", amount: 45 }] }];
  b.settings.countries = ["GB", "IN"]; b.settings.wallet = "bank"; b.settings.currency = "GBP";
  return b;
}
beforeAll(async () => {
  vi.stubEnv("GROK_API_KEY", "made-up-key-for-tests");
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("nothing may be sent"); }));
  await withHousehold("home-1", async () => {
    const state = normalizeState({ activeYear: "2026", onboardingDone: true, homes: ["GB", "IN"], years: { 2026: { id: "2026", label: "2026", summary: { fxRate: 80 }, rates: { GBP: 0.8 } } } }), book = madeUp();
    const asks = barakahAsks(book, dailySums(book, { USD: 1, GBP: 0.8, INR: 80, months: {}, years: fixedRates(state, 2026) }, TODAY));
    expect(applyDailySend(state, { auto: true, asks: asks.map((a) => ({ ...a, member: "plain-owner", owner: true })) }).ok).toBe(true);
    await putLedger(state);
    await saveHouseholdDefaults({ assistant: true, smart: true });
    for (const role of ROLES) {
      await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, $3, 'x', $4, now())`, [`plain-${role}`, `plain-${role}@example.test`, `${role} Trial`, role]);
      cookies[role] = (await createSession(`plain-${role}`)).cookie.split(";")[0];
      await writeDailyBook({ memberId: `plain-${role}`, book });
    }
  });
});
afterAll(() => { expect(fetch).not.toHaveBeenCalled(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
beforeEach(() => withHousehold("home-1", async () => { for (const table of ["rate_limit_buckets", "assistant_drafts"]) await sql(`delete from ${table}`); }));
const ask = async (message, role = "owner") => {
  const got = await (await ASK(new Request("http://localhost/api/assistant/ask", { method: "POST", headers: { cookie: cookies[role], origin: "http://localhost", host: "localhost", "content-type": "application/json" }, body: JSON.stringify({ message, today: TODAY }) }))).json();
  expect(got.ok, JSON.stringify(got)).toBe(true);
  return got;
};
const card = (got) => got.draft || got.drafts?.[0] || null;

describe("the wrong card", () => {
  it.each(["viewer", "contributor"])("a %s asking for a change on the Family page is refused, with no card for their own Daily", async (role) => {
    const got = await ask("put 300 rent on the family yearly page", role);
    expect(got.answer).toBe(VIEWER_WRITE_MESSAGE);
    expect(card(got)).toBeNull();
  });
  it("gold that was bought is a transfer into Gold, not an expense", async () => {
    const got = await ask("bought gold for 600");
    expect(got.answer).toMatch(/Transfer, £600/);
    expect(card(got)).toBeTruthy();
  });
  it("a budget goes up by an amount, not to it", async () => { const got = await ask("bump the petrol budget up by 20 a month"); expect(got.answer).toMatch(/Fuel budget to £65\.00 a month/); expect(card(got)).toBeTruthy(); });
});

describe("the right figure", () => {
  it.each([
    ["can we still afford to eat out this week or is that budget gone", /£20[\s\S]*£40[\s\S]*£60/], ["what's the total of all our budgets put together", /£225/], ["what budgets do we have set up", /Groceries[\s\S]*£120[\s\S]*Fuel[\s\S]*£45/],
    ["which budget did we do best on this year", /did best against its budget this year: £/], ["have we gone over on petrol for the year", /Yes[\s\S]*£60[\s\S]*£600[\s\S]*£540/], ["how far over were we on eating out in november", /£30[\s\S]*£90[\s\S]*£60/],
    ["how much did the car loan drop this year", /£1,200/], ["what was the thistle balance at the end of october", /October 31, 2026[\s\S]*Thistle/], ["what came into my thistle account this month", /£2,000/],
    ["total in rupee accounts", /₹400/], ["balance of all accounts", /Thistle[\s\S]*Hajj fund/], ["spent on clothes betwen 1 june and 31 aug", /£30\b/], ["which months did we earn less than we spent", /None|no month/i],
    ["so basically I was wondering, like, out of everything we earned this year how much is actually left after expenses", /Savings in[\s\S]*UK[^\n]*£11,290/], ["show uk only figures for 2026 spending and income", /UK[\s\S]*24,000/],
    ["how many pounds more did we spend in november than in september", /£1,048[\s\S]*£1,248[\s\S]*\(£200\.00\) more in September 2026/], ["did we eat out less this month compared to last", /^Yes\. Restaurants:[\s\S]*more in November 2026/],
    ["last 3 months versus the 3 before that for groceries", /£330|£324/], ["average weekly grocery bill", /£2\d\.\d\d\*\* a week/], ["show me everything over 200 quid in december", /Rent[\s\S]*£800/], ["how much on school fees so far", /£250|250/],
    ["what date is eid al fitr in 2027", /March \d+, 2027/], ["how much gold do you need to have before zakat kicks in", /nisab/i], ["if i give 100 zakat each month from now will it be enough", /£1,200/], ["did I spend more on restaurants in October than in November", /^No\b[\s\S]*£40[\s\S]*£90/], ["did I spend less on restaurants in October 2026 than November 2026", /^Yes\b/],
    // The "day" in a time is no part of a wallet's name, but the whole name is.
    ["what were my expenses the day before yesterday", /^There is nothing in your Daily on Dec 29, 2026/], ["how much is in my rainy day fund", /Rainy day fund[\s\S]*£700/], ["which goal is furthest behind", /\*\*Hajj fund\*\* is furthest[\s\S]*25%/],
  ])("%s", async (said, right) => {
    const got = await ask(said);
    expect(got.answer).toMatch(right);
    expect(got.answer).not.toMatch(/I can only help with Barakah/);
    expect(card(got)).toBeNull();
  });
  it("a giving from the cash wallet is taken from Cash", async () => {
    const got = await ask("give 50 to charity from cash");
    expect(card(got), got.answer).toBeTruthy();
    expect(JSON.stringify(card(got))).toMatch(/"cash"|Cash/);
  });
  it("what the app can and cannot do is said plainly", async () => {
    expect((await ask("can i add an expense", "viewer")).answer).toMatch(/own Daily[\s\S]*Not in Family/);
    expect((await ask("how do i get a notification when a bill is due")).answer).toMatch(/no reminder for a single bill yet/);
  });
});
