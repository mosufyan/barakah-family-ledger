/**
 * A household with one year of records, asked something that looks back to the year before. It once asked itself the same
 * question without end: 42 seconds, then a crash, and nobody else was answered meanwhile.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { answerAssistantQuestion } from "../lib/assistant/ask.js";
import { ALL_READS } from "./assistantQuestions.js";
import { QUESTIONS as MANY } from "./assistantManyAsk.js";
import { QUESTIONS as THOUSAND } from "./assistantThousand.js";
import { answerMember } from "../lib/assistant/oneAnswer.js";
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

describe("a question that looks back to a year nobody kept", () => {
  for (const message of ["Has Netflix gone up in price?", "Has my rent gone up?", "Has the dollar gone up?", "Has dollar gone up?", "Did groceries get more expensive?", "Have our costs gone up since last year?", "Compare 2025 and 2026", "Is food dearer than in 2024 and 2025?"]) {
    it(`is answered at once: ${message}`, async () => {
      const started = performance.now();
      const found = await answerAssistantQuestion({ message, ledger, member, members: [member], policy: DEFAULT_ASSISTANT_POLICY, today: TODAY });
      expect(found.answer).toMatch(/\S/);
      const whole = await answerMember({ message, ledger, member, members: [member], policy: DEFAULT_ASSISTANT_POLICY, today: TODAY, place: "dashboard", llmQuotaAvailable: false });
      expect(whole.answer).toMatch(/\S/);
      expect(performance.now() - started).toBeLessThan(2000);
    }, 120000);
  }
});

it("no question of any kind runs without end for a household with one year", async () => {
  const all = [...new Set([...THOUSAND, ...MANY, ...ALL_READS].map((q) => q.ask || q.question || q.q || q.message).flat().filter((x) => typeof x === "string"))], failed = [];
  for (const message of all) try { await answerAssistantQuestion({ message, ledger, member, members: [member], policy: DEFAULT_ASSISTANT_POLICY, today: TODAY }); } catch (problem) { failed.push(`${message}: ${problem.message}`); }
  expect(all.length).toBeGreaterThan(20000);
  expect(failed).toEqual([]);
}, 300000);
