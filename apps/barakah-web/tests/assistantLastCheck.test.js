/**
 * The last step before any card. Many messages are built from parts whose meaning is known here, and the rule itself is
 * checked: every word is on the card, is known to say nothing, or is the name of what was bought. A wallet, a day, an
 * amount or a "not" is never left in a note, and the usual wallet never stands in for one that was described. Made up.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { handleDailyRequest } from "../lib/assistant/daily.js";
import { lastCheck } from "../lib/assistant/cardCheck.js";
import { asksInvestAdvice } from "../lib/assistant/ledgerAnswers.js";
import { limitMissed } from "../lib/assistant/limits.js";
import { answerMember } from "../lib/assistant/oneAnswer.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { runRealtimeLedgerTool } from "../lib/assistant/voiceRealtime.js";
import { readDailyBook, writeDailyBook } from "../lib/dailyBook.js";
import { sql } from "../lib/db.js";
import { freshBook } from "../src/daily/book.js";
import { normalizeState } from "../src/model.js";

vi.mock("../lib/rates.js", async (original) => ({ ...(await original()), liveRates: async () => ({ USD: 1, INR: 85, GBP: 0.8, NGN: 1500, TRY: 40, EUR: 0.9 }), monthRates: async () => ({}) }));

const TODAY = "2026-12-31", run = randomBytes(4).toString("hex"), ledger = normalizeState({ activeYear: 2026, years: { 2026: {} } });
const wallet = (id, name, kind, currency, country, opening = 900) => ({ id, name, kind, currency, country, icon: "creditcard.fill", color: "#3D7A9A", opening, inNetWorth: true, archived: false });
/** Each person: their wallets, and what a phrase that describes one means. `null` is no wallet of theirs, or several. */
const PEOPLE = [
  { role: "owner", main: "high", money: "pounds", wallets: [wallet("high", "High Street", "spending", "GBP", "GB"), wallet("eko", "Eko Pocket", "spending", "NGN", "NG", 90000), wallet("blue", "Blue card", "debt", "GBP", "GB", 0), wallet("van", "Van loan", "debt", "GBP", "GB", -5000), wallet("cash", "Coins", "cash", "GBP", "GB", 50)],
    phrases: [["from high street", "high"], ["from my nigerian account", "eko"], ["out of the nigeria bank", "eko"], ["with the blue card", "blue"], ["from my german account", null], ["with my joint account", null], ["using revolut", null], ["from my dollar account", null], ["via zorbo", null], ["out of my savings", null], ["with my british card", null], ["dari rekening jerman", null], ["akbank kartiyla", null]] },
  { role: "editor", main: "kiyi", money: "lira", wallets: [wallet("kiyi", "Kiyi", "spending", "TRY", "TR"), wallet("rhein", "Rhein", "spending", "EUR", "DE"), wallet("home", "Home loan", "debt", "TRY", "TR", -90000)],
    phrases: [["from kiyi", "kiyi"], ["from my german account", "rhein"], ["with the turkish card", "kiyi"], ["from my saudi account", null], ["on my mastercard", null], ["from my company account", null], ["hsbc kartiyla", null], ["from the overdraft", null]] },
  { role: "viewer", main: "cape", money: "", wallets: [wallet("cape", "Cape One", "spending", "ZAR", "ZA")],
    phrases: [["from cape one", "cape"], ["from my south african account", "cape"], ["from my fnb account", null], ["on my visa", null], ["with my wife's card", null], ["from my indian account", null], ["out of my pension", null]] },
];
const DAYS = [["", TODAY], ["yesterday", "2026-12-30"], ["on 28 december", "2026-12-28"], ["on christmas day", "2026-12-25"], ["on eid al fitr", "2026-03-20"], ["on mothers day", null], ["on good friday", null], ["on eid", null], ["on republic day", null], ["on my birthday", null]];
const VERBS = ["spent", "paid", "add", ""], AMOUNTS = ["12", "37.50", "1,250"];
const THINGS = [["groceries", "groceries"], ["lunch", "restaurant"], ["a wibbleton", ""], ["blorbix", ""], ["picnic fadecbg", ""]];
/** No note may hold any of these. */
const NEVER = /\b(?:account|card|bank|wallet|rekening|kartiyla|revolut|hsbc|fnb|visa|mastercard|zorbo|savings|overdraft|pension|nigerian?|german|british|turkish|saudi|indian|african|dollar|joint|day|eid|christmas|friday|birthday|yesterday|december|not|twice|half|\d+)\b/i;

const member = (p) => ({ id: `last-${p.role}-${run}`, name: "Zed Test", email: `${p.role}-${run}@test.local`, role: p.role });
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T18:00:00Z`) }); });
afterAll(() => { vi.useRealTimers(); });
let ready = false;
beforeEach(async () => {
  if (ready) return;
  ready = true;
  for (const p of PEOPLE) {
    const b = freshBook(), m = member(p);
    b.wallets = p.wallets; b.settings.wallet = p.main; b.settings.currency = p.wallets[0].currency; b.settings.countries = [...new Set(p.wallets.map((w) => w.country))];
    b.entries.push({ id: "e1", date: "2026-12-02", amount: 30, category: "groceries", note: "Flibberts", type: "expense", wallet: p.main });
    b.bills = [{ id: "b1", type: "expense", amount: 12.99, category: "subscriptions", note: "Netflix", wallet: p.main, repeats: "month", start: "2026-01-15", next: "2027-01-15" }];
    await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, 'Zed Test', 'x', $3, now())`, [m.id, m.email, p.role]);
    await writeDailyBook({ memberId: m.id, book: b, baseUpdatedAt: null });
  }
});
const ask = (p, message, more = {}) => answerMember({ message, ledger, member: member(p), members: [member(p)], policy: DEFAULT_ASSISTANT_POLICY, today: TODAY, ...more });
const paid = async (p, message, more) => { const r = await ask(p, message, more); return { ...r, entry: r.draft?.intent?.payload || null }; };
const [OWNER, EDITOR] = PEOPLE;

describe.each(PEOPLE)("messages built from parts, as $role", (p) => {
  it("use every word, or ask", async () => {
    const wrong = [];
    let made = 0, n = 0;
    for (const [phrase, from] of [["", p.main], ...p.phrases]) for (const [day, date] of DAYS) for (const [thing, category] of THINGS) {
      const verb = VERBS[n % VERBS.length], amount = AMOUNTS[(n += 1) % AMOUNTS.length], of = `${amount} ${verb || "for"} ${thing}`;
      const message = [verb ? `${verb} ${amount} ${verb === "spent" ? "on" : "for"} ${thing}` : of.replace(" for for", " for"), phrase, day].filter(Boolean).join(" "), r = await paid(p, message), e = r.entry;
      const bad = (why) => wrong.push(`${message}: ${why} ${JSON.stringify(e || r.answer.slice(0, 160))}`);
      if (!e) {
        // Everything in it is known, or is only the name of what was bought: it has to give a card at once.
        if (from && date && (!phrase || phrase.startsWith("from "))) bad("no card");
        continue;
      }
      made += 1;
      if (!from) bad("a wallet that is not theirs was passed over");
      else if (e.wallet !== from) bad("another wallet");
      if (e.date !== date) bad("another day");
      if (e.amount !== Number(amount.replace(",", "")) || e.type !== "expense") bad("another amount or kind");
      if (NEVER.test(e.note)) bad("a word that means something in the note");
      if (!category && !new RegExp(thing.replace(/^a /, ""), "i").test(e.note)) bad("its name is lost");
      if (category && e.category !== category) bad("another category");
      if (e.category === "other" && !/I don't know which category/.test(r.answer)) bad("Other, and nothing said");
    }
    expect(wrong).toEqual([]);
    expect(made).toBeGreaterThan(40);
  }, 120_000);
});

describe("money towards a debt", () => {
  it.each(["put 300 towards the van loan", "paid 300 off the van loan", "loan repayment 300", "paid 300 off the loan", "300 van finance", "300 instalment on the van loan"])("is a move to it: %s", async (message) => { expect((await paid(OWNER, message)).entry).toMatchObject({ type: "transfer", amount: 300, wallet: "high", to: "van" }); });
  it.each(["paid 300 towards my debt", "paid 300 of what i owe", "paid 300 off my student loan", "mortgage 300"])("asks which when it is not certain: %s", async (message) => {
    const r = await paid(OWNER, message);
    expect(r.entry).toBeNull();
    expect(r.answer).toMatch(/Van loan/);
    expect((await paid(OWNER, r.suggestions.find((x) => /Van loan/.test(x)))).entry).toMatchObject({ type: "transfer", to: "van" });
  });
  it("knows a mortgage as the home loan", async () => { expect((await paid(EDITOR, "paid 9000 towards the mortgage")).entry).toMatchObject({ type: "transfer", to: "home" }); });
  it.each(["van insurance 40", "fuel for the van 40", "lunch 12 on my day off"])("leaves other payments as they are: %s", async (message) => { const { entry } = await paid(OWNER, message); if (entry) expect(entry.type).toBe("expense"); });
});

describe("a payment already made for something that repeats", () => {
  it.each(["paid the netflix bill 12.99 yesterday", "paid my monthly netflix bill 12.99 yesterday", "netflix bill paid 12.99 yesterday"])("is added: %s", async (message) => { expect((await paid(OWNER, message)).entry).toMatchObject({ type: "expense", amount: 12.99, category: "subscriptions", date: "2026-12-30" }); });
  it("and a new price is still changed where bills are", async () => { const r = await paid(OWNER, "netflix is going up to 14.99 from february"); expect(r.entry).toBeNull(); expect(r.answer).toMatch(/Repeating/); });
});

describe("a percentage on top", () => {
  it.each([["lunch 40 plus 10% tip", "44"], ["add 12.5% service to the 60 for dinner", "67.5"], ["dinner 60 and 10 percent tip", "66"], ["paid 100 plus 20% vat for groceries", "120"], ["shoes 50 less 10%", "45"]])("is worked out and asked: %s", async (message, total) => {
    const r = await paid(OWNER, message);
    expect(r.entry).toBeNull();
    expect(r.answer).toContain(`Is it ${total} altogether?`);
    expect((await paid(OWNER, r.suggestions[0])).entry).toMatchObject({ amount: Number(total) });
  });
});

describe("the same check for every way in", () => {
  const book = () => { const b = freshBook(); b.wallets = OWNER.wallets; b.settings.wallet = "high"; b.entries = [{ id: "e1", date: "2026-12-02", amount: 30, category: "groceries", note: "Flibberts", type: "expense", wallet: "high" }]; return b; };
  const add = (payload) => ({ action: "daily_txn_add", payload: { type: "expense", amount: 12, wallet: "high", category: "groceries", date: TODAY, note: "", ...payload } });
  it.each([["12 groceries from my german account", {}], ["12 groceries on republic day", {}], ["groceries", { note: "Groceries german account" }], ["paid 12 towards my debts", { category: "other" }]])("holds a card, whoever read it: %s", (said, payload) => { expect(lastCheck(said, add(payload), { book: book(), today: TODAY }).ask).toBeTruthy(); });
  it("says so whenever a card is under Other", () => { expect(lastCheck("12 off", add({ category: "other", note: "Off" }), { book: book(), today: TODAY }).say).toMatch(/Other/); });
  it("holds a change too", () => {
    const edit = (changes) => ({ action: "daily_txn_edit", payload: { id: "e1", ...changes } });
    expect(lastCheck("change flibberts to 40", edit({ amount: 40 }), { book: book(), today: TODAY })).toEqual({ intent: edit({ amount: 40 }), say: "" });
    expect(lastCheck("change flibberts to my german account", edit({ note: "My german account" }), { book: book(), today: TODAY }).ask).toBeTruthy();
    expect(lastCheck("put flibberts somewhere else", edit({ category: "other" }), { book: book(), today: TODAY }).say).toMatch(/Other/);
  });
  it("holds what a live call picked out, and an answer to a question", async () => {
    const who = { member: member(OWNER), members: [member(OWNER)], ledger, policy: DEFAULT_ASSISTANT_POLICY, today: TODAY };
    expect((await handleDailyRequest({ ...who, message: "groceries from my german account", fields: { place: "daily", action: "add", amount: 12, description: "Groceries" } }))?.draft).toBeUndefined();
    const call = await runRealtimeLedgerTool({ ...who, name: "daily_change", args: { request: "add 12 for groceries from my german account" }, heard: "add 12 for groceries from my german account" });
    expect(JSON.stringify(call)).not.toMatch(/"draft":\{/);
    expect((await paid(OWNER, "12", { pending: "In Daily: add groceries from my german account" })).entry).toBeNull();
  });
});

describe("found with messages nobody had seen", () => {
  it.each(["groceries 50 from the emergency money", "fuel 40 with the garage card", "iftar 35 on the last friday of ramadan", "lunch 20 two days after eid"])("asks: %s", async (message) => { for (const p of PEOPLE) expect((await paid(p, message)).entry).toBeNull(); });
  it("gifts are bought, unless they were received", async () => { expect((await paid(OWNER, "gifts 60 on christmas")).entry).toMatchObject({ type: "expense", date: "2026-12-25" }); });
});

describe("words of a wallet's own name are always used", () => {
  const names = ["Capital One", "N26", "Sunday pot", "Christmas club", "Half and half", "Dollar stash", "Turkish trip", "Visa Gold", "Joint account", "Double purse", "Daily joint", "Santander 123", "Everyday extra", "Payday bank", "Holiday money", "Next card", "Loan star"];
  it.each(names)("%s", async (name) => {
    const m = { id: `name-${run}`, name: "Zed Test", email: `name-${run}@test.local`, role: "editor" }, b = freshBook();
    b.wallets = [wallet("high", "High Street", "spending", "GBP", "GB"), wallet("own", name, "spending", "GBP", "GB")]; b.settings.wallet = "high"; b.settings.currency = "GBP";
    await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, 'Zed Test', 'x', 'editor', now()) on conflict do nothing`, [m.id, m.email]);
    const { updatedAt } = await readDailyBook(m.id);
    await writeDailyBook({ memberId: m.id, book: b, baseUpdatedAt: updatedAt ?? null });
    for (const said of [name, name.toLowerCase()]) for (const message of [`lunch 12 from ${said}`, `spent 12 on lunch yesterday from ${said}`]) {
      const r = await answerMember({ message, ledger, member: m, members: [m], policy: DEFAULT_ASSISTANT_POLICY, today: TODAY });
      expect(r.draft?.intent?.payload, `${message}: ${r.answer}`).toMatchObject({ amount: 12, wallet: "own", category: "restaurant", date: /yesterday/.test(message) ? "2026-12-30" : TODAY });
    }
  });
});

describe("questions that stay answered", () => {
  it.each(["Hey, what does my Rainy day fund hold right now", "what does my Pension pot hold right now", "how much does my index fund hold"])("a balance is no advice: %s", (q) => { expect(asksInvestAdvice(q)).toBe(false); });
  it.each(["what fund should i hold", "should i hold my shares", "which fund is best to buy"])("advice still is: %s", (q) => { expect(asksInvestAdvice(q)).toBe(true); });
  it("minus takes a misspelt word for spending", () => {
    for (const w of ["expnses", "expences", "spendng"]) expect(limitMissed(`my income minus my ${w} in July 2026`, "You saved **£5.00** in Daily in July 2026: earned £9.00, spent £4.00.")).toBeFalsy();
    expect(limitMissed("our spending minus rent in July 2026", "You spent **£9.00** in July 2026.")).toBeTruthy();
  });
});
