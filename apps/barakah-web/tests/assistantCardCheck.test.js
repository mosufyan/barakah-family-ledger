/**
 * A card is made only when every word of the message was used or is known to be harmless. Each group here is one way a card
 * once came out wrong without a word about it. The book is made up.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { answerFromLedger, asksInvestAdvice } from "../lib/assistant/ledgerAnswers.js";
import { limitMissed } from "../lib/assistant/limits.js";
import { answerMember } from "../lib/assistant/oneAnswer.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { writeDailyBook } from "../lib/dailyBook.js";
import { sql } from "../lib/db.js";
import { freshBook } from "../src/daily/book.js";
import { normalizeState } from "../src/model.js";
import { resolveZakatSheet } from "../src/zakat.js";

vi.mock("../lib/rates.js", async (original) => ({ ...(await original()), liveRates: async () => ({ USD: 1, INR: 85 }), monthRates: async () => ({}) }));

const TODAY = "2026-12-31", id = `cards-${randomBytes(4).toString("hex")}`, member = { id, name: "Zed Test", email: `${id}@test.local`, role: "owner" };
let ready = false;
const ledger = normalizeState({ activeYear: 2026, years: { 2026: {} } });
const wallet = (id, name, kind, opening) => ({ id, name, kind, currency: "USD", country: "US", icon: "creditcard.fill", color: "#3D7A9A", opening, inNetWorth: true, archived: false });
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T18:00:00Z`) }); });
afterAll(() => { vi.useRealTimers(); });
beforeEach(async () => {
  if (ready) return;
  ready = true;
  const b = freshBook();
  b.wallets = [wallet("bank", "City checking", "spending", 9000), wallet("visa", "Blue Visa", "debt", -200), wallet("nest", "Nest egg", "savings", 4000), wallet("cash", "Cash", "cash", 100), wallet("index", "Index fund", "investing", 20000)];
  const e = (id, date, amount, category, note) => b.entries.push({ id, date, amount, category, note, type: "expense", wallet: "bank" });
  e("e1", "2026-11-02", 30, "restaurant", "Flibberts"); e("e2", "2026-11-09", 35, "restaurant", "Flibberts"); e("e3", "2026-11-04", 80, "groceries", "Costco");
  await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, 'Zed Test', 'x', 'owner', now())`, [id, member.email]);
  await writeDailyBook({ memberId: id, book: b, baseUpdatedAt: null });
});

const ask = (message, more = {}) => answerMember({ message, ledger, member, members: [member], policy: DEFAULT_ASSISTANT_POLICY, today: TODAY, ...more });
const card = async (message) => (await ask(message)).draft?.intent?.payload || null;

describe("everyday payments still give a card straight away", () => {
  it.each([
    ["spent 20 on groceries yesterday", { amount: 20, category: "groceries", date: "2026-12-30", wallet: "bank" }],
    ["coffee 4.50", { amount: 4.5 }],
    ["paid 60 for petrol with my blue visa", { amount: 60, wallet: "visa" }],
    ["got paid 4150", { type: "income", amount: 4150 }],
    ["moved 200 from city checking to nest egg", { type: "transfer", amount: 200, wallet: "bank", to: "nest" }],
  ])("%s", async (message, wanted) => { expect(await card(message)).toMatchObject(wanted); });
});

describe("what was not understood is asked about", () => {
  it("files a name the way this person filed it before", async () => { expect(await card("flibberts 22")).toMatchObject({ amount: 22, category: "restaurant" }); });
  it("keeps an unknown name for what was bought in the note, and says that it does not know the category", async () => {
    const r = await ask("spent 22 on blorbix");
    expect(r.draft.intent.payload).toMatchObject({ amount: 22, category: "other", note: "Blorbix" });
    expect(r.answer).toMatch(/I don't know which category that belongs to, so it is under \*\*Other\*\*/);
  });
  it("uses a wallet said by its kind, or asks", async () => {
    expect(await card("lunch 18 on the credit card")).toMatchObject({ wallet: "visa" });
    expect(await card("lunch 18 in cash")).toMatchObject({ wallet: "cash" });
    expect(await card("lunch 18 from my prepaid card")).toBeNull();
  });
  it.each(["3 x 12 for cinema tickets", "paid 15 each for 4 tickets", "20 twice for parking"])("never drops a word that multiplies: %s", async (message) => { expect((await card(message))?.amount).not.toBe(Number(message.match(/\b(?:12|15|20)\b/)[0])); });
  it.each([["spent 20 on groceries yesterdy", "2026-12-30"], ["spent 20 on groceries tuesdy", "2026-12-29"]])("reads a day that is spelt wrongly: %s", async (message, date) => { expect(await card(message)).toMatchObject({ date }); });
  it("asks when a month is left over", async () => { expect(await card("add 200 groceries to family's november")).toBeNull(); });
  it.each(["bunged 150 from city checking into nest egg", "chucked 150 into nest egg from city checking"])("never saves money moved between own wallets as spending: %s", async (message) => { const c = await card(message); if (c) expect(c).toMatchObject({ type: "transfer", to: "nest" }); });
  it.each(["my index fund is now worth 21000", "nest egg should say 3900", "blue visa balance is actually 250"])("never saves a value or a balance as a payment: %s", async (message) => { expect(await card(message)).toBeNull(); });
  it("does not add what is only planned", async () => { expect(await card("i will pay 300 for rent tomorrow")).toBeNull(); });
});

describe("a question is not answered with something else", () => {
  it.each([
    ["what came in and what went out last month", "Income in **2026**: **$100**"],
    ["november next to december spending", "Spending in November 2026: $100"],
    ["what did i not spend on visa last month", "Blue Visa, November 2026: $100"],
    ["spending first six months vs last six months", "Your family's spending in July to December 2026: $100"],
    ["salary vs rent in november", "- **Salary:** £0\n- **Rent:** £1,320\n\n**£1,320 less** (100%) than Rent."],
    ["what did i save minus the isa", "Saved (income less spending), you, 2026\n\n**£100**"],
    ["bills in november", "November 2026:\n- **Rent:** $100\n- **Groceries:** $50"],
    ["quarter of my salary in november", "You earned **$100** from Salary"],
    ["half of my november spending", "Spending in November 2026: $100"],
    ["biggest expense except rent", "Expenses without Rent: $100"],
    ["which month did i keep the most", "June was the highest month for expenses: $100"],
  ])("%s", (question, answer) => { expect(limitMissed(question, answer)).toBeTruthy(); });
  it.each([
    ["what came in and what went out last month", "Income: $100. Expenses: $80."],
    ["did i not pay octopus in november", "Octopus, November 2026: $100"],
    ["what did i save last month", "You saved $100"],
  ])("lets a full answer through: %s", (question, answer) => { expect(limitMissed(question, answer)).toBeFalsy(); });
  it("says it gives no personal advice, and only where advice is asked", async () => {
    expect((await ask("should i put my money in bitcoin")).answer).toMatch(/^I can't give personal investment advice/);
    for (const q of ["which country invested more this year?", "predict what I will invest next month", "how much have i invested this year"]) expect(asksInvestAdvice(q), q).toBe(false);
  });
  it("never tells someone who is shut out to begin in Settings", async () => {
    const { answer } = await ask("i lost my phone and can't sign in");
    expect(answer).toMatch(/^\*\*To get back in/);
    expect(answer).toContain("backup codes");
  });
});

describe("zakat that is left, beside the Zakat page's own number", () => {
  const made = (paid) => normalizeState({ activeYear: 2026, years: { 2026: {
    zakatAssets: [{ id: "c", category: "cash", label: "Cash", amount: 10000, currency: "USD" }],
    usaItems: [{ id: "z", label: "Zakat to the masjid", category: "zakat", amount: paid }],
  } } });
  const said = (state) => answerFromLedger("how much zakat is left to pay this year", { ledger: state, members: [member], member, today: TODAY }).answer;
  const page = (state) => resolveZakatSheet({ year: state.years[2026], priorYears: [], displayCurrency: "USD" });
  it("says what is still to pay", () => { const s = made(100), { leftUsd, paidUsd } = page(s); expect(paidUsd).toBe(100); expect(leftUsd).toBe(150); expect(said(s)).toContain("**Still to pay:** $150"); });
  it("says nothing is left, and by how much too much was paid", () => { const s = made(400); expect(page(s).leftUsd).toBe(0); expect(said(s)).toContain("**Still to pay:** nothing. Your family paid **$150** more than is due for 2026"); });
  it("says nothing is left when exactly enough was paid", () => { const s = made(250); expect(said(s)).toContain("**Still to pay:** nothing, if"); });
});
