/**
 * What people get while the assistant makes no changes (src/assistant/changes.js). Whatever is asked, by whom, typed or in a
 * live call: no card, no question that leads to one, and nothing waiting in the database. Questions are answered as before.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildAssistantStatusPayload } from "../lib/assistant/ask.js";
import { answerMember } from "../lib/assistant/oneAnswer.js";
import { VIEWER_WRITE_MESSAGE } from "../lib/assistant/permissions.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { buildLedgerVoiceInstructions, buildLedgerVoiceTools, runRealtimeLedgerTool } from "../lib/assistant/voiceRealtime.js";
import { readDailyBook, writeDailyBook } from "../lib/dailyBook.js";
import { sql } from "../lib/db.js";
import { CHANGES_OFF, changesOn } from "../src/assistant/changes.js";
import { freshBook } from "../src/daily/book.js";
import { guidesFor } from "../src/guides.js";
import { normalizeState } from "../src/model.js";

vi.mock("../lib/rates.js", async (original) => ({ ...(await original()), liveRates: async () => ({ USD: 1, INR: 85 }), monthRates: async () => ({}) }));

const TODAY = "2026-12-31", run = randomBytes(4).toString("hex");
const ledger = normalizeState({ activeYear: 2026, years: { 2026: { items: [{ id: "i1", label: "Flibberts", category: "groceries", amount: 300 }], usaIncome: [{ id: "u1", label: "Salary", category: "salary", amount: 4000 }] } } });
const ROLES = ["owner", "editor", "contributor", "viewer"], member = (role) => ({ id: `off-${role}-${run}`, name: "Zed Test", email: `off-${role}-${run}@test.local`, role });
const wallet = (id, name, kind, opening) => ({ id, name, kind, currency: "USD", country: "US", icon: "creditcard.fill", color: "#3D7A9A", opening, inNetWorth: true, archived: false });
const CHANGE = [
  "add 12 dollars for lunch", "spent 40 on groceries yesterday", "I got paid 900 today", "transfer 50 from Main to Savings", "put 100 in savings", "delete my last transaction", "change groceries to 55",
  "delete Flibberts", "set a grocery budget of 400", "add an investment of 48 dollars in gold", "add a fixed cost of 48 dollars for gym", "invite someone@example.com as a viewer", "set the exchange rate to 90", "add a category called Pets", "paid 200 towards my card", "add 7 eleven 20", "could you insert 45 dollars for lunch?", "if we put 500 more in the groceries budget what happens", "create a budget of 400 for groceries", "2 times 50 dollars",
  "add 500 rupees for milk", "groceries 40", "record income of 300 from tutoring", "move the coffee to restaurants", "remove the year 2026", "restore the backup", "lower my food budget to 200", "add 5 for tea and 6 for cake", "agrega 20 dolares de comida", "20 डॉलर किराना जोड़ो",
];
const QUESTIONS = ["How much did I spend this month?", "What is in my savings?", "How much did we spend this year?", "Show my last transactions", "How much zakat is due?", "How am I doing with my money?"];

beforeAll(() => { vi.stubEnv("ASSISTANT_CHANGES", "off"); vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T18:00:00Z`) }); });
afterAll(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });
let ready = false;
beforeEach(async () => {
  if (ready) return;
  ready = true;
  for (const role of ROLES) {
    const m = member(role), b = freshBook();
    b.wallets = [wallet("main", "Main", "spending", 900), wallet("save", "Savings", "savings", 2000), wallet("card", "Blue card", "debt", -400)];
    Object.assign(b.settings, { wallet: "main", currency: "USD", countries: ["US"] });
    b.entries.push({ id: "e1", date: "2026-12-02", amount: 30, category: "groceries", note: "Flibberts", type: "expense", wallet: "main" }, { id: "e2", date: "2026-12-30", amount: 4, category: "restaurant", note: "Coffee", type: "expense", wallet: "main" });
    await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, 'Zed Test', 'x', $3, now())`, [m.id, m.email, role]);
    await writeDailyBook({ memberId: m.id, book: b, baseUpdatedAt: null });
  }
});
const ask = (role, message, more = {}) => answerMember({ message, ledger, member: member(role), members: ROLES.map(member), policy: DEFAULT_ASSISTANT_POLICY, today: TODAY, ...more });
const waiting = async () => Number((await sql("select count(*)::int as n from assistant_drafts")).rows?.[0]?.n ?? 0);

describe.each(ROLES)("with changes off, a %s", (role) => {
  it("gets no card and no question that leads to one, whatever they ask for", async () => {
    const before = (await readDailyBook(member(role).id)).book;
    for (const message of CHANGE) {
      const found = await ask(role, message);
      expect(found.draft, message).toBeNull();
      expect(found.pending, message).toBe("");
      expect(found.answer, message).not.toMatch(/tap Confirm|check the card|you confirm|made a card/i);
      expect(found.suggestions.filter((x) => /^(?:add|delete|change)\b/i.test(x)), message).toEqual([]);
    }
    expect((await readDailyBook(member(role).id)).book).toEqual(before);
    expect(await waiting()).toBe(0);
  });
  it("is told plainly, and where to do it", async () => {
    expect((await ask(role, "add 12 dollars for lunch")).answer).toBe(CHANGES_OFF);
    if (role === "viewer") expect((await ask(role, "add an investment of 48 dollars in gold")).answer).toMatch(new RegExp(`${VIEWER_WRITE_MESSAGE.slice(0, 20)}|can't add`));
  });
  it("cannot finish a change that an older page was still asking about", async () => {
    const found = await ask(role, "from Main", { pending: "add 12 dollars for lunch" });
    expect([found.draft, found.pending]).toEqual([null, ""]);
  });
  it("still gets a budget worked out, asked for one country when there are two, and nothing to confirm", async () => {
    const m = { ...member(role), id: `two-${role}-${run}`, email: `two-${role}-${run}@test.local` }, b = freshBook();
    b.wallets = [wallet("main", "Main", "spending", 900), { ...wallet("taj", "Taj Bank", "spending", 90000), currency: "INR", country: "IN" }];
    Object.assign(b.settings, { wallet: "main", currency: "USD", countries: ["US", "IN"] });
    for (let n = 7; n <= 12; n += 1) for (const [w, amount] of [["main", 300], ["taj", 9000]]) b.entries.push({ id: `${w}${n}`, date: `2026-${String(n).padStart(2, "0")}-05`, amount, category: "groceries", note: "Flibberts", type: "expense", wallet: w });
    await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, 'Zed Test', 'x', $3, now())`, [m.id, m.email, role === "owner" ? "editor" : role]); // A household has one owner.
    await writeDailyBook({ memberId: m.id, book: b, baseUpdatedAt: null });
    const said = (message, more) => answerMember({ message, ledger, member: m, members: [m], policy: DEFAULT_ASSISTANT_POLICY, today: TODAY, ...more });
    const first = await said("Create a budget from my last 6 months");
    const plan = first.pending ? await said("In the USA", { pending: first.pending }) : first;
    expect(plan.draft).toBeNull();
    expect(plan.answer).toMatch(/\$\d/);
    expect(plan.answer).toMatch(/open \*\*Budget\*\* in Daily/);
    expect(plan.answer).not.toMatch(/confirm/i);
  });
  it("is not told to add something by asking, in answers about the app", async () => {
    for (const message of ["can i scan a receipt", "why can't i add an expense?", "can i add expenses", "is my data safe?", "what can you do?", "how do I change the language?"]) {
      const { answer } = await ask(role, message);
      expect(answer, message).not.toMatch(/or tell me|just say it|until you confirm|card first/i);
      expect(answer.length, message).toBeGreaterThan(30);
    }
    expect((await ask(role, "how do I change the language?")).answer).toMatch(/globe/);
  });
  it("gets the same answers to questions as before", async () => {
    for (const message of QUESTIONS) {
      const off = await ask(role, message);
      vi.stubEnv("ASSISTANT_CHANGES", "on");
      const on = await ask(role, message);
      vi.stubEnv("ASSISTANT_CHANGES", "off");
      expect(off.answer, message).toBe(on.answer);
    }
  });
  it("gets no card in a live call, even if the voice service calls a tool it was not given", async () => {
    for (const name of ["daily_change", "ledger_propose_write"]) {
      const found = await runRealtimeLedgerTool({ name, arguments: { message: "add 12 dollars for lunch", action: "add", amount: 12, description: "lunch" }, ledger, member: member(role), members: ROLES.map(member), policy: DEFAULT_ASSISTANT_POLICY, today: TODAY });
      expect(found.draft, name).toBeUndefined();
      expect(found.pending, name).toBeUndefined();
    }
    expect(await waiting()).toBe(0);
  });
});

it("gives the voice service only the tool that reads", () => {
  expect(buildLedgerVoiceTools({ canWrite: true, daily: true }).map((t) => t.name)).toEqual(["ledger_read"]);
  for (const aloud of [true, false]) expect(buildLedgerVoiceInstructions("", { canWrite: true, daily: true, aloud })).not.toMatch(/daily_change|ledger_propose_write|tap Confirm/);
});
it("tells the apps, so neither offers it", () => {
  expect(buildAssistantStatusPayload({ member: member("owner"), policy: DEFAULT_ASSISTANT_POLICY }).changes).toBe(false);
  for (const app of ["web", "ios"]) expect(JSON.stringify(guidesFor(app, "owner").filter((g) => g.group === "Assistant"))).not.toMatch(/Confirm|assistant-ledger|assistant-daily/);
});
it("is off unless it was turned on", () => {
  vi.stubEnv("ASSISTANT_CHANGES", "");
  expect(changesOn()).toBe(false);
  vi.stubEnv("ASSISTANT_CHANGES", "off");
});
