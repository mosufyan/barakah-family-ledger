/**
 * What Barakah does by itself, with nothing sent to an AI service: everyday questions read into the same form, changes told
 * in passing, a lost phone, somebody else's money, and what is usually left. Made-up figures, added up by hand.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as ASK } from "../api/assistant/ask.js";
import { readChangeSaid } from "../lib/assistant/changeSaid.js";
import { noRupees } from "../lib/assistant/ledgerWrite.js";
import { usualMonth } from "../lib/assistant/usualMonth.js";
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
  e("2026-11-28", 600, "profit", "Gold value up", { type: "income", wallet: "gold" });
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
    expect(applyDailySend(state, { auto: true, asks: asks.map((a) => ({ ...a, member: "here-owner", owner: true })) }).ok).toBe(true);
    await putLedger(state);
    await saveHouseholdDefaults({ assistant: true, smart: true });
    for (const role of ROLES) {
      await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, $3, 'x', $4, now())`, [`here-${role}`, `here-${role}@example.test`, `${role} Trial`, role]);
      cookies[role] = (await createSession(`here-${role}`)).cookie.split(";")[0];
      await writeDailyBook({ memberId: `here-${role}`, book });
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

const nothingSent = () => expect(fetch).not.toHaveBeenCalled();

describe("a question with a place for every word is answered here", () => {
  it.each([
    ["Garage in November", /£50/], ["corner shop total for the year", /£1,200/], ["house deposit at the end of March", /£5,000/], ["when was the last school payment", /September 3, 2026|3 September 2026/],
    ["spending on groceries excluding Bazaar this year", /£1,200/], ["what's left on the car", /£1,200/], ["how much did I put on the car loan this year", /£1,200/],
    ["can I afford a £900 sofa", /\*\*Yes/], ["how much more for the house deposit", /£5,000/], ["is mahine kitna kharch hua", /£/], ["wie viel für miete in 2026", /£9,600/], ["how much is my gold", /£1,600/], ["what's in my savings", /£6,700/], ["show my peacock transactions", /Bazaar/],
  ])("%s", async (said, figure) => { const got = await ask(said); expect(got.answer, said).toMatch(figure); expect(card(got)).toBeNull(); nothingSent(); });
  it.each(["how many loans do we have", "avg monthly grocery bill 2026", "roughly what will 2027 cost us"])("a question with a number or a loan in it is no change and no count of payments: %s", async (said) => { const got = await ask(said); expect(got.answer).not.toMatch(/times\*\*|I add one|haven't made a card/); expect(card(got)).toBeNull(); });
  // Each of these once dropped a part of the question and gave a sum for the rest.
  it.each([["rent plus bills for november", /\*\*£800\*\*/], ["what day did my pay come in november", /Rainy day/], ["which wallet has the most money in it", /^Spending/], ["did we pay for both rent and the coat", /\*\*£/]])("no sum for half of it: %s", async (said, wrong) => expect((await ask(said)).answer).not.toMatch(wrong));
  // "Day" is also in the name of the Rainy day fund, and these are not about it.
  it.each([["what did I pay for rent in the past 115 days", /£2,400/], ["in the past 102 days how much did I spend", /You spent/], ["how much was fuel the day before yesterday", /£/]])("a time is no wallet: %s", async (said, right) => { const { answer } = await ask(said, "contributor"); expect(answer).not.toMatch(/Rainy day/); expect(answer).toMatch(right); });
  it("says what it left out when two things were asked", async () => expect((await ask("how much did I spend on clothes this year and when did I buy the coat")).answer).toMatch(/£530[^]*one question at a time[^]*when did I buy the coat/));
});

describe("what is usually left has no growth of gold or funds in it", () => {
  it("in the figure every plan goes by", () => {
    const month = (m, amount) => ({ month: `2026-${m}`, amount });
    expect(usualMonth({ spent: ["09", "10", "11"].map((m) => month(m, 60)), earned: ["09", "10", "11"].map((m) => month(m, 100)), today: "2026-12-05" })).toMatchObject({ came: 100, out: 60, left: 40, months: ["2026-09", "2026-10", "2026-11"] });
    expect(usualMonth({ spent: [month("12", 60)], earned: [month("12", 100)], today: "2026-12-31" }).months).toEqual(["2026-12"]);
  });
  // £2,000 comes in. The £600 gold went up by is no part of it.
  it("in the words of the answer", async () => expect((await ask("what do I usually have left at the end of a month")).answer).toMatch(/£2,000 comes in[^]*£600 of growth in investments[^]*not counted/));
});

describe("a phone that is gone, the bank and a wallet kept private", () => {
  it.each(["my phone got stolen", "I lost my laptop, how do I log it out", "someone stole my iphone", "I left my phone on the train"])("%s", async (said) => expect((await ask(said, "viewer")).answer).toMatch(/Do this now[^]*Sign out all devices[^]*Passkeys[^]*Change your password/));
  it.each([["does this connect to my bank", /does not connect to your bank/], ["sign me out everywhere", /To sign out everywhere/], ["can I hide one wallet from my wife", /Private wallets/]])("%s", async (said, words) => expect((await ask(said, "viewer")).answer).toMatch(words));
  it("a new phone or its price is still a question about money", async () => expect((await ask("how much did I spend on my lost phone")).answer).not.toMatch(/Do this now/));
});

describe("somebody else's money", () => {
  it.each(["how much is in contributor's hajj pot", "what is my wife's balance", "how much does my husband earn"])("%s: private, with no family total beside it", async (said) => { const { answer } = await ask(said, "viewer"); expect(answer).toMatch(/private until they share it/); expect(answer).not.toMatch(/£\d/); });
});

describe("only what is clearly about something else is refused", () => {
  it.each(["what's the weather tomorrow", "recipe for lentil soup", "fix this python code"])("%s", async (said) => expect((await ask(said)).answer).toMatch(/^I can only help with Barakah/));
  it.each(["the thing with the stuff", "blarg wizzle"])("not understood: %s", async (said) => { const got = await ask(said); expect(got.answer).not.toMatch(/only help with Barakah|£\d/); expect(got.suggestions.length).toBeGreaterThan(1); });
});

describe("changes told in passing", () => {
  const read = (said) => readChangeSaid(said, { book: madeUp(), today: TODAY });
  it.each([
    ["Garage 38.20 yesterday", { amount: 38.2, type: "expense", date: "2026-12-30" }], ["salary landed 2100 on the 25th", { amount: 2100, type: "income", date: "2026-12-25" }], ["got 60 for a cake order", { amount: 60, type: "income", date: TODAY }],
    ["aaj groceries pe 25 kharch kiye", { amount: 25, type: "expense", date: TODAY }], ["gestern 12 für mittagessen ausgegeben", { amount: 12, type: "expense", date: "2026-12-30" }], ["semalam beli groceries 45", { amount: 45, type: "expense", date: "2026-12-30" }],
    ["اليوم دفعت 30 بنزين", { amount: 30, type: "expense", date: TODAY }],
  ])("adds: %s", (said, fields) => expect(read(said)).toMatchObject({ action: "add", payload: fields }));
  it("takes a short day name, and no guess left in the note", () => {
    expect(read("supper with the family 48.20 sat")).toMatchObject({ action: "add", payload: { date: "2026-12-26" } });
    expect(read("i think i spent about 20 at boots")?.payload?.note).toBe("Boots");
    expect(read("200 from thistle to rainy day fund")).toMatchObject({ action: "add", payload: { type: "transfer", wallet: "bank", to: "rainy" } });
  });
  it("corrects and deletes only an entry found without doubt", () => {
    expect(read("the coat was 480 not 500")).toMatchObject({ action: "edit", payload: { amount: 480 } });
    expect(read("delete the coat")).toMatchObject({ action: "delete" });
    expect(read("delete the supper")).toMatchObject({ ask: expect.stringMatching(/^Which /) });
  });
  it.each(["groceries over 1500 this year", "100 pounds in rupees", "groceries june 1 to june 15", "how much did the coat cost", "can I spend 40 on supper"])("a question is no change: %s", (said) => expect(read(said)?.action).toBeUndefined());
  // Each of these once became a card with the words nobody understood in its note.
  it.each(["don't add 60 for supper", "add 45 for fuel last month", "add 45 for fuel in november", "add rent 800 for january", "add 45 for fuel on christmas day", "add £800 rent from 1 january", "gita paid back 50", "spent 20 on supper the other day", "add 45 for fuel with the blue zebra card", "move 300 to hajj fund for ten months", "put 100 a week in shares"])("no card: %s", (said) => expect(read(said)?.action).toBeUndefined());
  it("nothing is saved without the card, and nothing is sent", async () => {
    const got = await ask("Garage 38.20 yesterday");
    expect(card(got)).toBeTruthy();
    expect((await ask("how much did I spend on fuel in December")).answer).toMatch(/£50/);
    nothingSent();
  });
});

describe("exchange rates speak of the household's own money", () => {
  it("only a household with India sets the rupee rate", () => {
    expect(noRupees({ homes: ["US", "IN"] })).toBeFalsy();
    expect(noRupees({ homes: ["GB", "CA"] })).not.toMatch(/^$/);
    expect(noRupees({ homes: ["US"] })).toMatch(/dollar/i);
  });
});
