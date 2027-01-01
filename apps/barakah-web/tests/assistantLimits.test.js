/**
 * Words that limit a figure: after a month, at weekends, which day, into a wallet, tips. The answer shows the limit or says
 * it could not be worked out. Made-up figures, added up by hand. Also what an empty Daily says.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as ASK } from "../api/assistant/ask.js";
import { limitMissed } from "../lib/assistant/limits.js";
import { asksWhereItGoes } from "../lib/assistant/whereItGoes.js";
import { createSession } from "../lib/auth.js";
import { writeDailyBook } from "../lib/dailyBook.js";
import { sql, withHousehold } from "../lib/db.js";
import { freshBook } from "../src/daily/book.js";
import { normalizeState } from "../src/model.js";
import { putLedger } from "./helpers/ledger.js";

vi.mock("../lib/rates.js", async (original) => ({ ...(await original()), liveRates: async () => ({ USD: 1 }), monthRates: async () => ({}) }));

const TODAY = "2026-12-16", cookies = {}; // a Wednesday
const wallet = (id, name, kind, opening) => ({ id, name, kind, currency: "USD", country: "US", icon: "creditcard.fill", color: "#3D7A9A", opening, inNetWorth: true, archived: false });
function madeUp() {
  const b = freshBook();
  b.wallets = [wallet("bank", "Thistle", "spending", 1000), { ...wallet("pot", "Rainy day fund", "savings", 700), goal: 1000 }];
  let n = 0;
  const e = (date, amount, category, note, more = {}) => b.entries.push({ id: `e${(n += 1)}`, date, amount, category, note, type: "expense", wallet: "bank", ...more });
  for (let i = 1; i <= 12; i += 1) {
    const day = (d) => `2026-${String(i).padStart(2, "0")}-${d}`;
    e(day("01"), 2000, "salary", "Salary", { type: "income" });
    e(day("06"), 100 + i, "groceries", "Corner shop");
    e(day("12"), 40, "restaurant", "Supper");
  }
  // Tips are written as their own lines, two of them at restaurants: 6 + 4.
  e("2026-05-12", 6, "restaurant", "Tip at Supper"); e("2026-10-12", 4, "restaurant", "Tip for the waiter");
  e("2026-11-20", 75, "transfer", "", { type: "transfer", to: "pot" });
  return b;
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T18:00:00Z`) });
  vi.stubGlobal("fetch", async () => { throw new Error("no network in tests"); });
  await withHousehold("home-1", async () => {
    await putLedger(normalizeState({ activeYear: "2026", onboardingDone: true, homes: ["US"], years: { 2026: { id: "2026", label: "2026" } } }));
    for (const [id, role, book] of [["limit-full", "owner", madeUp()], ["limit-empty", "contributor", freshBook()], ["limit-wallet", "viewer", { ...freshBook(), wallets: madeUp().wallets }]]) {
      await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, $3, 'x', $4, now())`, [id, `${id}@example.test`, id, role]);
      cookies[id] = (await createSession(id)).cookie.split(";")[0];
      await writeDailyBook({ memberId: id, book, baseUpdatedAt: null });
    }
  });
});
afterAll(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
beforeEach(() => withHousehold("home-1", async () => { for (const table of ["rate_limit_buckets", "assistant_drafts"]) await sql(`delete from ${table}`); }));
const full = async (message, who = "limit-full") => (await ASK(new Request("http://localhost/api/assistant/ask", { method: "POST", headers: { cookie: cookies[who], origin: "http://localhost", host: "localhost", "content-type": "application/json" }, body: JSON.stringify({ message, today: TODAY }) }))).json();
const ask = async (message, who) => (await full(message, who)).answer;

describe("an empty Daily", () => {
  it("says that nothing was added, and where it looked", async () => {
    const got = await ask("How much did I spend this year in Daily?", "limit-wallet");
    expect(got).toContain("There is no spending in your Daily this year. It may just not have been added yet.");
    // The wording that e2e/assistant-write.spec.js waits for.
    expect(got).toMatch(/in (your )?Daily this year/);
    expect(got).not.toMatch(/\$0|\*\*0/);
  });
  it("asks for a wallet first when there is none", async () => { expect(await ask("How much did I spend this year in Daily?", "limit-empty")).toMatch(/^Your Daily has no wallet yet\./); });
});

describe("a limit is kept to", () => {
  it.each([
    ["how much did I spend on groceries after September", ["$333"]], // 110 + 111 + 112
    ["how much did I spend on groceries before March", ["$203"]], // 101 + 102
    ["how much did I spend on groceries in the last 3 months", ["$330", "September to November 2026", "December 2026 is still running, so it is left out"]], // 109 + 110 + 111
    ["how much did I spend on groceries in the last quarter of 2026", ["$333"]],
    ["how much did I spend on groceries since the summer", ["$442"]], // 109 to 112
    ["which day in October did I spend the most", ["$110", "6 October"]],
    ["how much did I spend on groceries at weekends this year", ["$327", "weekend"]], // the 6th is a Saturday or Sunday in June, September and December: 106 + 109 + 112
    ["what did I put into the rainy day fund in November", ["$75"]],
    ["how much did I spend on tips at restaurants this year", ["$10"]],
    ["how much did I leave in tips this year", ["$10"]], ["how much did I tip this year", ["$10"]],
    ["average restaurant bill this year", ["each time"]],
  ])("%s", async (q, parts) => { const got = await ask(q); for (const part of parts) expect(got, got).toContain(part); });

  it("knows an answer that passed over the limit", () => {
    expect(limitMissed("restaurants after September", "You spent **$40** on Restaurants in September 2026.")).toBeTruthy();
    expect(limitMissed("restaurants after September", "Restaurants, you, October to December 2026\n\n**$120**")).toBe("");
    expect(limitMissed("how much did I put into investments last year", "You invested **$4,800** in Daily last year.")).toBe("");
    expect(limitMissed("all our money in the banks together", "You have **$900** in cash, bank accounts and savings.")).toBe("");
    expect(limitMissed("tips at restaurants", "You spent **$480** on Restaurants this year.")).toBeTruthy();
  });
  it.each([
    ["how much of my money went into investing in Aug 2026?", "You invested **$400.00** in Daily in August 2026."],
    ["last year, how much of our money went on fuel?", "Your family's spending in 2025:\n- **Fuel:** $900"],
    ["was I up or down in April 2026, and by how much?", "You saved **$1,979.88** in Daily in April 2026: earned $4,591.42, spent $2,611.54."],
    ["what was our average monthly spending in Sep 2024?", "Your family's spending in September 2024:\n- **Total:** $2,703.71"],
    ["tips to bring my own spending down", "You spent **$2,551.27** a month from October 2026 to December 2026."],
    ["how much money have I put into zakat in June as an expense", "There is nothing for Zakat in your Daily in June 2026."],
    ["review my expenses over the last 5 monhts", "You spent **$2,855.18** a month from August 2026 to December 2026."],
  ])("takes the right answer to: %s", (asked, said) => expect(limitMissed(asked, said)).toBe(""));
});

describe("money that came in, and where it should go", () => {
  // The fund holds 700 + 75 of its goal of 1,000, so 225 is to go.
  it.each(["We got a 5000 bonus, which goal should get it", "I got a bonus of 5000, where should it go?", "received a 5000 refund, what should I do with it", "just got paid 5000, should I save or invest it",
    "my dad gave me 5000, which pot should I put it in", "we received 5000 from a tax refund. where should we put it?", "got 5000 as a gift, where would it help most", "What should I do with my 5000 bonus?"])("%s", async (said) => {
    const res = await full(said);
    expect(res.draft ?? null).toBeNull(); expect(res.drafts || []).toEqual([]); expect(res.pending || "").toBe("");
    expect(res.answer).toContain("**Rainy day fund** is the goal closest to done, with $225 to go"); expect(res.answer).toContain("$5,000 would finish it"); expect(res.answer).toContain("Nothing was added");
  });
  it.each(["received 2000 refund", "got a 5000 bonus today"])("still makes a card of: %s", async (said) => { const res = await full(said); expect(res.draft || res.drafts?.length, JSON.stringify(res).slice(0, 300)).toBeTruthy(); });
  it("does not take other questions for it", () => { for (const said of ["which goal should get money first", "how much did I get as a bonus last year", "got a 200 bill, what should I do", "should I add the 500 bonus I got", "where did my refund go"]) expect(asksWhereItGoes(said), said).toBe(false); });
});
