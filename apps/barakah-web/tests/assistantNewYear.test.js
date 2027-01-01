/**
 * From 1 January this year has nothing in it yet. A question that names no time then gets the latest year that has what was asked,
 * with that year's name. A time that was said is kept to, and a card keeps its own day. The figures are made up.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { answerMember } from "../lib/assistant/oneAnswer.js";
import { hasNothing, saysWhen } from "../lib/assistant/emptyYear.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { writeDailyBook } from "../lib/dailyBook.js";
import { sql } from "../lib/db.js";
import { freshBook } from "../src/daily/book.js";
import { normalizeState } from "../src/model.js";

vi.mock("../lib/rates.js", async (original) => ({ ...(await original()), liveRates: async () => ({ USD: 1, INR: 85 }), monthRates: async () => ({}) }));

const usa = (...rows) => rows.map(([label, category, amount, at], i) => ({ id: `u${i}`, label, category, amount, date: `${at}-05` }));
const ledger = () => normalizeState({ activeYear: 2026, years: {
  2025: { usaItems: usa(["Passport", "travel", 130, "2025-05"], ["Costco", "groceries", 300, "2025-06"]) },
  2026: { usaItems: usa(["Costco", "groceries", 321, "2026-03"], ["Dentist", "health", 90, "2026-04"]), usaIncome: usa(["Salary", "salary", 5000, "2026-03"]) },
  2027: {} } });
const wallet = (id, name, kind, opening) => ({ id, name, kind, currency: "USD", country: "US", icon: "creditcard.fill", color: "#3D7A9A", opening, inNetWorth: true, archived: false });
const people = { daily: `ny-${randomBytes(4).toString("hex")}`, none: `nz-${randomBytes(4).toString("hex")}` };
// A day sent by the app is only taken when it is near the server's own, so the clock is set as well.
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"] }); });
afterAll(() => { vi.useRealTimers(); });
let ready = false;
beforeEach(async () => {
  if (ready) return;
  ready = true;
  for (const id of Object.values(people)) await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, 'Zed Test', 'x', 'editor', now())`, [id, `${id}@test.local`]);
  const b = freshBook();
  b.wallets = [wallet("bank", "City checking", "spending", 9000)];
  const e = (date, amount, category, note, type = "expense") => b.entries.push({ id: `e${b.entries.length}`, date, amount, category, note, type, wallet: "bank" });
  e("2025-07-02", 130, "travel", "Passport"); e("2026-11-02", 30, "restaurant", "Flibberts"); e("2026-11-04", 80, "groceries", "Costco"); e("2026-12-04", 70, "groceries", "Costco"); e("2026-12-01", 4000, "salary", "Salary", "income");
  await writeDailyBook({ memberId: people.daily, book: b, baseUpdatedAt: null });
});
const ask = (message, who, today, more = {}) => { vi.setSystemTime(new Date(`${today}T18:00:00Z`)); const member = { id: people[who], name: "Zed Test", role: "editor" }; return answerMember({ message, ledger: ledger(), member, members: [member], policy: DEFAULT_ASSISTANT_POLICY, today, ...more }); };
const payload = (r) => r.draft?.intent?.payload;

describe.each(["2027-01-01", "2027-01-31"])("on %s, with nothing in 2027 yet", (today) => {
  it.each([
    ["how much did we spend", /^No expenses in \*\*2027\*\* yet\. The latest is from \*\*2026\*\*:[\s\S]*\$411/],
    ["how much did we spend on groceries", /^Nothing for Groceries in \*\*2027\*\* yet\. The latest is from \*\*2026\*\*:[\s\S]*\$321/],
    ["how much did we spend on passport", /^Nothing for “passport” in \*\*2027\*\* yet\. The latest is from \*\*2025\*\*:[\s\S]*\$130/],
    ["what are our top spending categories", /\*\*2026\*\*:[\s\S]*Groceries[\s\S]*\$321[\s\S]*```mermaid/],
    ["how much did we earn", /^No income in \*\*2027\*\* yet[\s\S]*\*\*2026\*\*[\s\S]*\$5,000/],
  ])("Family: %s", async (q, wanted) => {
    const { answer, suggestions } = await ask(q, "none", today);
    expect(answer).toMatch(wanted);
    // Two years are never added together: 2025 has 430 and 2026 has 411.
    expect(answer).not.toMatch(/\$841|\$621/);
    expect(suggestions.filter((x) => /this year/i.test(x))).toEqual([]);
  });
  it.each([
    ["how much did i spend on groceries", /^Nothing for Groceries in \*\*2027\*\* yet\. The latest is from \*\*2026\*\*:\n\nYou spent \*\*\$150\.00\*\*[^\n]*in 2026/],
    ["how much did i spend at flibberts", /\*\*2026\*\*:\n\n[^\n]*\$30\.00/],
    ["what did i spend on passport", /\*\*2025\*\*:\n\n[^\n]*\$130\.00/],
    ["how much did i spend", /\*\*2026\*\*:\n\nYou spent \*\*\$180\.00\*\* in Daily in 2026/],
    ["my top categories", /\*\*2026\*\*:\n\n[\s\S]*Groceries[\s\S]*```mermaid/],
  ])("own Daily: %s", async (q, wanted) => { const r = await ask(q, "daily", today); expect(r.answer).toMatch(wanted); expect(r.kind).toBe("daily"); });
  it("keeps to a time that was said, and offers the year before", async () => {
    for (const q of ["how much did we spend this year", "how much did we spend in january", "how much did we spend in 2027"]) expect((await ask(q, "none", today)).answer, q).not.toMatch(/411|latest is from/);
    expect((await ask("how much did we spend this year", "none", today)).suggestions[0]).toBe("how much did we spend in 2026");
  });
  it("says it was not found when no year has it", async () => { expect((await ask("how much did we spend on zeppelins", "none", today)).answer).not.toMatch(/latest is from|\$[1-9]/); });
  it("leaves a card on its own day", async () => {
    expect(payload(await ask("spent 20 on groceries", "daily", today))).toMatchObject({ amount: 20, date: today });
    expect(payload(await ask("spent 20 on groceries yesterday", "daily", "2027-01-01"))).toMatchObject({ amount: 20, date: "2026-12-31" });
  });
  it("says it aloud with the year", async () => { const r = await ask("how much did i spend on groceries", "daily", today); expect(r.speak || r.answer).toMatch(/2026/); });
});

describe("when this year has figures", () => {
  it("answers for it alone on 31 December", async () => {
    const { answer } = await ask("how much did we spend", "none", "2026-12-31");
    expect(answer).toMatch(/2026[\s\S]*\$411/);
    expect(answer).not.toMatch(/latest is from|2025/);
  });
  it("says what this year lacks, and where it was last", async () => { expect((await ask("how much did we spend on passport", "none", "2026-12-31")).answer).toMatch(/^Nothing for “passport” in \*\*2026\*\* yet\. The latest is from \*\*2025\*\*/); });
});

describe("which questions say when", () => {
  it.each(["what did we spend this year", "groceries in may", "fuel last month", "food since ramadan", "what did I spend yesterday", "spending in 2025", "on 3rd", "is mahine ka kharcha", "مصاريف الشهر"])("%s", (q) => { expect(saysWhen(q)).toBe(true); });
  it.each(["how much did we spend on groceries", "which month did we spend the most", "average monthly spending", "may I see our spending", "our top categories"])("none: %s", (q) => { expect(saysWhen(q)).toBe(false); });
  it("knows an answer that has nothing from one that has", () => {
    expect(hasNothing("Expenses in **2027**: **$0**\n- **USA:** $0")).toBe(true);
    expect(hasNothing("There is nothing for Groceries in your Daily in 2027 so far.\n\nThe last one was on 4 December 2026: **$70**.")).toBe(true);
    expect(hasNothing("Expenses in **2026**: **$411**\n- **India:** ₹0")).toBe(false);
    expect(hasNothing("Holiday pot has **$0** in it.")).toBe(false);
  });
});
