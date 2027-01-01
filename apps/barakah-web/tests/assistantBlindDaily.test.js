/**
 * Questions and changes a blind test answered wrongly, each with other ways to say it.
 * The book is made up, and every sum here is worked out by hand from the lines below.
 *
 * A usual month, June to November: 4,000 comes in; 1,500 rent, 500 groceries, 285 restaurants, 15 Netflix and Spotify
 * and ₹1,700 (20 dollars) of groceries in India go out, 2,320 in all, so 1,680 is left. 300 goes to the car loan and 200 to Umrah.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { handleDailyRequest } from "../lib/assistant/daily.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { writeDailyBook } from "../lib/dailyBook.js";
import { sql } from "../lib/db.js";
import { freshBook } from "../src/daily/book.js";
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

const ask = (message, pending = "") => handleDailyRequest({ message, pending, place: "dashboard", today: TODAY, ledger, member, members: [member, { id: "o", name: "Mina Test", role: "owner" }], policy: DEFAULT_ASSISTANT_POLICY });
const words = async (message, pending) => (await ask(message, pending))?.answer || "";
/** What a card would save, with the names of the wallets. */
async function card(message, pending) {
  const got = await ask(message, pending);
  if (!got?.draft) return got?.answer ?? null;
  const rows = Object.fromEntries(got.draft.details.rows.map((r) => [r.label, r.value]));
  return [rows.Type, rows.Amount, rows.From ? `${rows.From} > ${rows.To}` : rows.Wallet, rows.Date].join(" | ");
}

describe("a country said on its own sets the money and the wallet", () => {
  it.each([
    ["record 25000 rent received india", "Income | ₹25,000.00 | India bank | Dec 31, 2026"],
    ["rent received 25000 india", "Income | ₹25,000.00 | India bank | Dec 31, 2026"],
    ["add 500 groceries india", "Expense | ₹500.00 | India bank | Dec 31, 2026"],
    ["500 groceries india", "Expense | ₹500.00 | India bank | Dec 31, 2026"],
    ["paid 90 for electricity india", "Expense | ₹90.00 | India bank | Dec 31, 2026"],
    ["20 lunch usa", "Expense | $20.00 | City checking | Dec 31, 2026"],
    ["lunch 30 in the usa", "Expense | $30.00 | City checking | Dec 31, 2026"],
    // Where a flight goes is not where it was paid, and "India cash" is a wallet.
    ["add flight to india 900", "Expense | $900.00 | City checking | Dec 31, 2026"],
    ["add 200 for tea from india cash", "Expense | ₹200.00 | India cash | Dec 31, 2026"],
  ])("%s", async (said, wanted) => expect(await card(said)).toBe(wanted));
  it.each([["add 50 coffee uk", "the UK"], ["lunch 20 uae", "the UAE"]])("%s: there is no wallet there", async (said, place) => expect(await words(said)).toContain(`None of your Daily wallets is in ${place}`));
});

describe("money put into a wallet of theirs is a transfer, never an expense", () => {
  it.each([
    ["put 200 towards umrah", "Transfer | $200.00 | City checking > Umrah fund | Dec 31, 2026"],
    ["put 100 in savings for me", "Transfer | $100.00 | City checking > Nest savings | Dec 31, 2026"],
    ["I put 300 into the umrah fund yesterday", "Transfer | $300.00 | City checking > Umrah fund | Dec 30, 2026"],
    ["add 200 to the umrah fund from cash", "Transfer | $200.00 | Cash > Umrah fund | Dec 31, 2026"],
    ["save 50 to nest", "Transfer | $50.00 | City checking > Nest savings | Dec 31, 2026"],
    ["deposited 75 into nest savings", "Transfer | $75.00 | City checking > Nest savings | Dec 31, 2026"],
    ["invested 1000 in index fund today", "Transfer | $1,000.00 | City checking > Index fund | Dec 31, 2026"],
    ["paid 450 to the car loan today", "Transfer | $450.00 | City checking > Car loan | Dec 31, 2026"],
    ["i paid 250 on the car loan yesterday", "Transfer | $250.00 | City checking > Car loan | Dec 30, 2026"],
    ["paid back aunt sara 100", "Transfer | $100.00 | City checking > Aunt Sara loan | Dec 31, 2026"],
    ["paid 400 off the visa", "Transfer | $400.00 | City checking > Visa card | Dec 31, 2026"],
    ["shift 10k from india bank to cash india", "Transfer | ₹10,000.00 | India bank > India cash | Dec 31, 2026"],
    ["move 500 from checking to savings", "Transfer | $500.00 | City checking > Nest savings | Dec 31, 2026"],
  ])("%s", async (said, wanted) => expect(await card(said)).toBe(wanted));
  it.each([
    ["put 100 on groceries", "Expense | $100.00 | City checking | Dec 31, 2026"], ["paid 80 for car insurance", "Expense | $80.00 | City checking | Dec 31, 2026"],
    ["spent 20 on car wash", "Expense | $20.00 | City checking | Dec 31, 2026"], ["paid 30 for a gift for aunt sara", "Expense | $30.00 | City checking | Dec 31, 2026"],
  ])("%s stays spending", async (said, wanted) => expect(await card(said)).toBe(wanted));
  it("asks which wallet, and understands the answer", async () => {
    const first = await ask("put 300 in vacation");
    expect(first.answer).toMatch(/moved into a wallet, or something you paid for[\s\S]*“vacation”/);
    expect(await card("the umrah one", first.pending)).toBe("Transfer | $300.00 | City checking > Umrah fund | Dec 31, 2026");
    const move = await ask("move 200 from checking");
    expect(move.answer).toContain("Which wallet should it go to?");
    for (const said of ["savings", "to savings", "nest savings please", "the nest one", "Nest"]) expect(await card(said, move.pending)).toBe("Transfer | $200.00 | City checking > Nest savings | Dec 31, 2026");
    const lost = await ask("blue pot", move.pending);
    expect(lost.answer).toContain("I don't see a wallet called “blue pot”");
    expect(lost.answer).not.toBe(move.answer);
  });
  it("sets up nothing that repeats", async () => expect(await words("put 100 a month in the umrah fund")).toMatch(/one transfer at a time, not one that repeats[\s\S]*Umrah fund/));
});

describe("a wallet by part of its name", () => {
  it.each([
    ["bought shoes for 60 usd with the visa on 24 dec", "Expense | $60.00 | Visa card | Dec 24, 2026"], ["paid 60 for petrol on the visa", "Expense | $60.00 | Visa card | Dec 31, 2026"],
    ["add 45 for dinner with visa", "Expense | $45.00 | Visa card | Dec 31, 2026"], ["lunch 12 using checking", "Expense | $12.00 | City checking | Dec 31, 2026"],
    ["add lunch 20 visa", "Expense | $20.00 | Visa card | Dec 31, 2026"], ["add 30 petrol cash", "Expense | $30.00 | Cash | Dec 31, 2026"],
  ])("%s", async (said, wanted) => expect(await card(said)).toBe(wanted));
  it("leaves the wallet out of the note, and asks when two fit", async () => {
    expect((await ask("bought shoes for 60 usd with the visa on 24 dec")).draft.details.rows[0].value).toBe("Shoes");
    const two = await ask("paid 20 for tea from india");
    expect(two.answer).toBe("Which wallet: India bank or India cash?");
    expect(await card("the cash one", two.pending)).toBe("Expense | ₹20.00 | India cash | Dec 31, 2026");
    expect((await ask("move 10 from india bank to loan")).answer).toMatch(/Which wallet should it go to: Car loan or Aunt Sara loan\?/);
  });
});

describe("changes that were misread", () => {
  it.each(["taxi 18 and parking 6", "taxi 18, parking 6", "add taxi 18 and parking 6"])("%s: one at a time", async (said) => {
    const got = await ask(said);
    expect(got.answer).toContain("one transaction at a time");
    expect(got.choices).toHaveLength(2);
    expect(got.choices.join()).toMatch(/18.*taxi.*6.*parking|taxi.*18.*parking.*6/);
  });
  it.each(["that costco one on the 27th should be 210 not 201", "my last costco should have been 210", "the costco on 27 dec was 210 not 201", "change costco on the 27th to 210", "the costco entry on 27 december was supposed to be 210"])("%s", async (said) => {
    const got = await ask(said);
    expect(got.draft?.preview).toContain("Change Costco");
    expect(got.draft.details.rows.find((r) => r.label === "Amount")).toMatchObject({ value: "$210.00", was: "$201.00" });
  });
  it.each([["remove netflix entry from december", "Dec 3, 2026"], ["delete last month's netflix", "Nov 3, 2026"], ["remove november's spotify", "Nov 3, 2026"], ["delete october rent", "Oct 1, 2026"], ["delete spotify in june", "Jun 3, 2026"]])("%s", async (said, day) => {
    const got = await ask(said);
    expect(got.draft?.preview).toMatch(/^Delete /);
    expect(got.draft.details.rows.at(-1).value).toBe(day);
  });
  it.each(["delete all of november", "delete everything", "wipe all my transactions", "remove every expense from june", "erase the whole year"])("%s: never in one go", async (said) => {
    const got = await ask(said);
    expect(got.draft).toBeUndefined();
    expect(got.answer).toContain("one transaction at a time");
  });
  it.each(["undo", "undo that", "revert", "undo my last change", "undo the last one"])("%s: says how, with no figures", async (said) => expect(await words(said)).toMatch(/^Nothing is saved until you tap Confirm/));
  it.each(["school 3 kids", "pizza 20 or 30", "gym 3 times a week", "coffee under 5", "top 5 groceries", "groceries 2025"])("%s is nothing to add", async (said) => expect((await ask(said))?.draft).toBeUndefined());
  it.each(["update index fund value to 21000", "my index fund is now worth 21000", "set the balance of the index fund to 21000", "change index fund to 21000", "correct the value of index fund to 21k"])("%s", async (said) => {
    const got = await ask(said);
    expect(got.draft).toBeUndefined();
    expect(got.answer).toMatch(/\$20,000\.00\*\* now[\s\S]*\$1,000\.00 more[\s\S]*Edit wallet/);
    expect(await card(got.choices[0])).toBe("Income | $1,000.00 | Index fund | Dec 31, 2026");
  });
});

describe("goals", () => {
  // 7,000 less 2,000 is 5,000, and at 200 a month that is 25 months: January 2029.
  it.each(["how much more for the umrah fund", "when will we reach our umrah goal", "how far are we from the umrah goal", "are we on track for umrah", "how much do i still need for umrah", "how close am i to my umrah target"])("%s", async (said) => expect(await words(said)).toMatch(/\$5,000\*\* to go: \$2,000 saved of \$7,000[\s\S]*\$200 a month[\s\S]*2 years and 1 month[\s\S]*January 2029/));
  // 1,500 in six months is 250 a month.
  it.each(["add a goal: new laptop 1500 by june", "set a goal of 1500 for a laptop by june 2027", "create a savings goal: laptop, 1500 by june", "new goal 1500 for a laptop by june", "i want to add a goal of 1.5k for a laptop by june"])("%s", async (said) => {
    const got = await ask(said);
    expect(got.draft).toBeUndefined();
    expect(got.answer).toMatch(/\$1,500\*\*[\s\S]*June 2027[\s\S]*\*\*\$250\*\* a month[\s\S]*Goal/);
  });
  it("says when there is no such goal", async () => {
    expect(await words("when will we reach our boat goal")).toContain("I don't see a wallet for “boat”");
    expect(await words("how much more for the index fund goal")).toContain("has no goal set");
  });
});

describe("debts", () => {
  // 6,000 at 300 a month is 20 months: August 2028. With 300 more, 10 months: October 2027.
  it.each(["when will the car loan be paid off", "how long until the car is paid off", "when is the car loan finished", "when will we clear the car loan", "how much is left on the car loan"])("%s", async (said) => expect(await words(said)).toMatch(/\$6,000\*\* on Car loan[\s\S]*\$300 a month[\s\S]*1 year and 8 months[\s\S]*August 2028/));
  it.each(["what if i pay 300 extra a month on the car loan", "if we put another 300 a month on the car loan", "pay an additional 300 a month towards the car loan", "what if i overpay the car loan by 300 a month", "300 more a month on my car loan, when is it paid off"])("%s", async (said) => expect(await words(said)).toMatch(/\$600 in all[\s\S]*\*\*10 months\*\*, by \*\*October 2027[\s\S]*August 2028[\s\S]*10 months\*\* sooner/));
  it("takes an amount without extra as the whole payment, and one debt alone", async () => {
    expect(await words("how long to pay off the car loan at 500 a month")).toMatch(/\$500 a month, it is done in \*\*1 year\*\*, by \*\*December 2027/);
    expect(await words("when will aunt sara be paid back")).toMatch(/\$900\*\* on Aunt Sara loan\. No payment/);
    expect(await words("when will the boat loan be paid off")).toContain("I don't see a debt called “boat”");
  });
  // Held in spending, cash and savings: 10,000 + 1,000 + 100 + 100 + 4,000 + 2,000 = 17,200. Owed: 7,500.
  it.each(["can we clear all debts right now", "do we have enough to pay off all our debts", "could i pay off every debt today", "can i clear my loans in one go", "are we able to settle all debts immediately"])("%s", async (said) => expect(await words(said)).toMatch(/^\*\*Yes\.\*\* You hold \$17,200[\s\S]*owe \$7,500[\s\S]*\$9,700/));
  it.each(["is it better to clear the loan or invest", "should i invest or pay off my car loan", "pay down the car loan or put it in investments?", "invest first or clear the loan first", "should we pay off the car before investing"])("%s: both sides", async (said) => {
    const got = await words(said);
    expect(got).toMatch(/Car loan:\*\* \$6,000 owed, \$300 a month/);
    expect(got).toMatch(/Investments:\*\* \$20,000 held/);
    expect(got).toContain("not advice");
    expect(got).not.toMatch(/you should (?:pay|invest|clear)/i);
  });
  it.each(["should we save for umrah or pay off the car first", "umrah first or clear the car loan first", "pay off the car or save for umrah"])("%s", async (said) => expect(await words(said)).toMatch(/Car loan:\*\* \$6,000[\s\S]*Umrah fund:\*\* \$2,000 saved of \$7,000/));
  it("knows no interest rate, and works it out when told", async () => {
    for (const said of ["how much interest are we paying", "what interest do i pay on my debts", "how much is the interest on my loans costing me"]) expect(await words(said)).toMatch(/doesn't keep the interest rate[\s\S]*\$7,500[\s\S]*\$75 a year/);
    expect(await words("how much interest do i pay on the car loan at 5%")).toMatch(/\$300\*\* in interest a year, or \$25 a month/);
  });
  it("marks a loan as paid from the wallet they say", async () => {
    for (const said of ["mark the loan from aunt as paid", "mark aunt sara's loan as settled", "set aunt sara loan as paid off"]) {
      const got = await ask(said);
      expect(got.answer).toMatch(/\$900\*\* to pay\. Which wallet/);
      expect(await card("checking", got.pending)).toBe("Transfer | $900.00 | City checking > Aunt Sara loan | Dec 31, 2026");
    }
  });
  it.each(["does anybody owe us", "who owes me money", "am i owed anything", "how much money are we owed", "does someone owe us money"])("%s", async (said) => expect(await words(said)).toContain("nothing recorded as owed to you"));
});

describe("nearby questions keep their own answers", () => {
  // 1,680 left a month: 3 years is 60,480 and 4 years 80,640, with nothing held today added on.
  it.each([["if I keep going like this how much will I have saved in 3 years", /\$60,480/], ["if I keep going like this how much will I have saved in 4 years", /\$80,640/]])("%s", async (said, sum) => expect(await words(said)).toMatch(sum));
  it.each(["save $3600 in three years", "I want to save 3600 dollars for a laptop in three years", "save 3600 dollars in 3 years", "I want to save $3600 within three years"])("%s is a goal, not a transfer: $100 a month", async (said) => expect(await words(said)).toMatch(/\$100\b[^.]*a month/));
  it.each(["how long to pay off my debts at 12 percent interest, paying 500 dollars a month?", "if I pay $500 a month at 12% interest when are my debts gone"])("%s says how long, not what the interest is", async (said) => expect(await words(said)).toMatch(/\b1 year and \d+ months?\b|\b1[2-9] months\b/));
});

describe("what if", () => {
  it.each(["what if i save 50 a week more", "if i put another 50 a week aside", "what if we saved an extra 50 a week", "if i set aside 50 more each week", "what does saving an additional 50 a week do"])("%s", async (said) => expect(await words(said)).toMatch(/\*\*\$2,600\*\* more a year, or about \$217 a month[\s\S]*\$1,680/));
  it("adds up something extra for some years", async () => {
    for (const said of ["what if we put 2k extra a month in investments for 10 years", "if i invest another 2000 a month for 10 years"]) expect(await words(said)).toMatch(/\*\*\$240,000\*\* put in[\s\S]*\$320 a month more than that/);
  });
  // 500,000 × 1.12 × 1.12 × 1.12 × 1.12 × 1.12 = 881,170.84
  it.each(["if i invest 5 lakh in india at 12% for 5 years what do i get", "5 lakh at 12% for 5 years", "if i put 5 lakh in an fd at 12 percent for 5 years"])("%s", async (said) => expect(await words(said)).toMatch(/₹5,00,000[\s\S]*₹8,81,171/));
  it.each(["500 quid a month for 3 years how much is that", "what does 500 pounds a month for 3 years add up to in total", "£500 a month for 3 years, what is that altogether"])("%s", async (said) => expect(await words(said)).toMatch(/£18,000\*\*[\s\S]*\$24,000/));
  // 17,200 held is 7,800 short of 25,000, which 1,680 a month reaches in 15 months.
  it.each(["can we afford a 25k car", "could we afford a car for 25,000", "can i afford a 25000 dollar car", "can we afford to buy a 25k car"])("%s", async (said) => expect(await words(said)).toMatch(/\$25,000[\s\S]*\$17,200[\s\S]*\$7,800 short[\s\S]*1 year and 3 months/));
  it.each(["if i drop spotify and netflix how much do we save a year", "what do we save without netflix and spotify", "if we cancel netflix & spotify", "how much would i save if i got rid of netflix and spotify", "what if i stop paying for netflix plus spotify"])("%s", async (said) => expect(await words(said)).toMatch(/\*\*\$180\.00\*\* a year, or \$15\.00 a month/));
  it("counts only the one that was named", async () => expect(await words("if i cancel netflix how much do i save")).toMatch(/\$120\.00\*\* a year, or \$10\.00 a month/));
  // 8% of the 1,200 paid this year is 96.
  it.each(["what if school fees rise 8 percent next year", "if school fees go up 8% next year", "what if the school fees increase by 8%", "suppose school fees jump 8 percent"])("%s", async (said) => expect(await words(said)).toMatch(/\*\*\$96\.00\*\* more a year: \$1,200\.00/));
  // 1,000 dirhams is 272.29 dollars, and 12 of them 3,267.53.
  it.each(["if i send 1000 dirhams a month to my mum what does that do to our savings", "what if i give my brother 1000 dirhams a month", "if we sent 1000 aed every month to my dad"])("%s", async (said) => expect(await words(said)).toMatch(/\$272\.29\*\* a month[\s\S]*\$3,268\*\* a year[\s\S]*\*\*\$1,408\*\* would be left/));
  it.each(["what if we moved back to india and only had india costs", "if we lived only in india", "what would it cost if we moved to india"])("%s", async (said) => expect(await words(said)).toMatch(/\*\*\$20\*\* instead of \$2,320: \*\*\$2,300\*\* a month less/));
  it("says what one income is, and sees nobody else's", async () => {
    expect(await words("if mina stops freelancing how much worse off are we per month")).toMatch(/only see your own Daily[\s\S]*Mina/);
    expect(await words("what if our income drops by 500 a month")).toMatch(/\*\*\$1,180\*\* a month would still be left/);
  });
  it.each(["what would happen if i add 500 to groceries budget", "what if i raise the groceries budget by 500", "what if i change my groceries budget to 1000", "if we put 500 more in the groceries budget what happens"])("%s", async (said) => {
    const got = await ask(said);
    expect(got.draft).toBeUndefined();
    expect(got.answer).toMatch(/\$500\.00 to \*\*\$1,000\.00\*\* a month\. You spent \$550\.00 this month, so \*\*\$450\.00\*\* would be left/);
  });
  it.each(["how do i cut 300 a month", "where can i trim 300 a month", "find me 300 a month to cut", "help me reduce my spending by 300 a month", "how can we shave 300 a month off"])("%s", async (said) => {
    const got = await words(said);
    expect(got).toMatch(/come to \*\*\$300\*\* a month/);
    expect([...got.matchAll(/\*\*\$(\d+)\*\* less/g)].reduce((a, m) => a + Number(m[1]), 0)).toBe(300);
  });
});

describe("years ahead", () => {
  // 29,700 now, and 1,680 × 60 = 100,800 more.
  it.each(["if things carry on like this where will we be in 5 years", "where will we be in 5 years", "what will my net worth be in 5 years", "how much will we have in five years", "at this rate what will i be worth in 5 yrs"])("%s", async (said) => expect(await words(said)).toMatch(/\*\*\$130,500\*\*[\s\S]*\$29,700 today/));
  // 29,700 × 1.06^10 + 20,160 × (1.06^10 - 1) / 0.06 = 53,188 + 265,725
  it.each(["net worth in 10 yrs at 6%", "what will our net worth be in 10 years at 6 percent"])("%s", async (said) => expect(await words(said)).toContain("**$318,913**"));
  it("looks ahead at one category, and says when there is none", async () => {
    for (const said of ["how much will groceries be in 2027", "what will groceries cost next year"]) expect(await words(said)).toMatch(/\$6,300\*\* on Groceries in 2027/);
  });
  // 2,320 × 12 × 25 = 696,000
  it.each(["retire at 60 i am 38 how much should i have", "i am 38 and want to retire at 60, how much do i need", "how much do i need to retire at 60, i'm 38"])("%s", async (said) => expect(await words(said)).toMatch(/\*\*\$696,000\*\*[\s\S]*\*\*\$20,000\*\* now[\s\S]*22 years/));
  it.each(["what share of our wealth is in stocks", "what percentage of my net worth is in stocks", "how much of my net worth is in funds, as a percent"])("%s", async (said) => expect(await words(said)).toMatch(/67\.3%[\s\S]*\$20,000 of \$29,700/));
  it.each(["are my investments halal", "is my index fund halal", "are the funds i hold sharia compliant", "is it permissible to hold these stocks", "is my portfolio haram"])("%s: judged by nobody here", async (said) => expect(await words(said)).toMatch(/^I can't judge[\s\S]*How to check/));
});

describe("a country in a question", () => {
  it.each(["top 5 categories for spending in 2026 usa", "my top 5 categories in 2026 in the usa", "top 5 categories 2026 america"])("%s", async (said) => {
    const got = await words(said);
    // Six months of 500, and 550 in December, with nothing from India in it.
    expect(got).toContain("**Groceries:** $3,550.00");
    expect(got).toContain("**Rent:** $9,000.00");
  });
  it.each(["how much did i spend on groceries november", "what did i spend on groceries november", "groceries spending november 2026"])("%s: a month with no “in”", async (said) => expect(await words(said)).toMatch(/\$520(?:\.00)?\b/));
});
