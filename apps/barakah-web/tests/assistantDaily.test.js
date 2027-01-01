import { randomBytes } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as ASK } from "../api/assistant/ask.js";
import { POST as PROPOSE } from "../api/assistant/draft.js";
import { POST as CONFIRM } from "../api/assistant/draft/confirm.js";
import { LEDGER } from "../e2e/household.js";
import { applyDailyIntent, dayGiven } from "../lib/assistant/daily.js";
import { aboutDaily, readDaily, takeDay } from "../lib/assistant/dailyWords.js";
import { VIEWER_WRITE_MESSAGE } from "../lib/assistant/permissions.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { buildLedgerVoiceInstructions, buildLedgerVoiceTools, runRealtimeLedgerTool } from "../lib/assistant/voiceRealtime.js";
import { createSession } from "../lib/auth.js";
import { checkDailyBook, readDailyBook, writeDailyBook } from "../lib/dailyBook.js";
import { sql } from "../lib/db.js";
import { open, openText } from "../lib/dataCrypto.js";
import { freshBook } from "../src/daily/book.js";
import { addDays, monthHolding } from "../src/daily/day.js";
import { putLedger, savedLedger } from "./helpers/ledger.js";

// The made-up household lives in December 2026, so the server's clock stands there too, whatever today is.
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-21T18:00:00Z") }); });
afterAll(() => { vi.useRealTimers(); });

const TODAY = "2026-12-21";
const wallet = (id, name, kind, currency) => ({ id, name, kind, currency, icon: "creditcard.fill", color: "#3D7A9A", opening: 1000, inNetWorth: true, archived: false });
const entry = (id, date, amount, category, note = "", more = {}) => ({ id, date, amount, category, note, type: "expense", wallet: "bank", ...more });
function book() {
  const made = freshBook();
  made.wallets = [wallet("bank", "Everyday bank", "spending", "USD"), wallet("cash", "Cash", "spending", "USD"), wallet("rainy", "Rainy day fund", "savings", "USD")];
  made.entries = [
    entry("rent-dec", "2026-12-02", 1650, "rent"), entry("shop-1", "2026-12-04", 62, "groceries"), entry("shop-2", "2026-12-13", 65, "groceries", "Weekly shop"),
    entry("coffee-1", "2026-12-19", 6, "coffee"), entry("coffee-2", "2026-12-20", 4.5, "coffee"), entry("dinner-1", "2026-12-14", 52, "restaurant", "Dinner out"),
    entry("pay-1", "2026-12-01", 5200, "salary", "", { type: "income" }), entry("save-1", "2026-12-02", 800, "transfer", "", { type: "transfer", to: "rainy" }),
  ];
  return made;
}
const read = (message, given = {}) => readDaily(message, { book: book(), today: TODAY, rate: 85, ...given });

describe("what counts as Daily", () => {
  it("needs its name, or the Daily page", () => {
    expect(aboutDaily("add 5 dollars for coffee to Daily")).toBe(true);
    expect(aboutDaily("how much did I spend in my daily this month")).toBe(true);
    expect(aboutDaily("add 5 dollars for coffee")).toBe(false);
    expect(aboutDaily("add 5 dollars for coffee", { place: "daily" })).toBe(true);
    // The family's ledger stays the ledger's, wherever it is asked.
    for (const text of ["what is my zakat this year", "add 500 rupees for groceries to the India ledger", "invite sara as a viewer", "hello", "what is our daily limit"]) expect(aboutDaily(text, { place: "daily" }), text).toBe(false);
  });
});

describe("what was said", () => {
  it.each([
    ["add 12 dollars for coffee to Daily", { amount: 12, category: "coffee", wallet: "bank", date: TODAY, note: "" }],
    ["Add $45.20 for groceries yesterday from cash to my daily", { amount: 45.2, category: "groceries", wallet: "cash", date: "2026-12-20" }],
    ["log lunch 18 dollars in Daily", { amount: 18, category: "restaurant", note: "Lunch" }],
    ["I spent 30 dollars on petrol today, daily", { amount: 30, category: "fuel", note: "Petrol" }],
    ["add 5200 dollars salary income to Daily on December 1", { type: "income", amount: 5200, category: "salary", date: "2026-12-01" }],
    ["add twenty five dollars for a haircut to daily", { amount: 25, category: "haircut" }],
    ["move 200 from everyday bank to rainy day fund in Daily", { type: "transfer", amount: 200, wallet: "bank", to: "rainy" }],
  ])("%s", (text, wanted) => expect(read(text)).toMatchObject({ kind: "change", action: "add", entry: wanted }));

  it.each([
    ["delete my last Daily transaction", { action: "delete", id: "coffee-2" }],
    ["delete the coffee for 6 from Daily", { action: "delete", id: "coffee-1" }],
    ["change dinner out in Daily to 60 dollars", { action: "edit", id: "dinner-1", changes: { amount: 60 } }],
    ["change the date of dinner out in Daily to yesterday", { action: "edit", id: "dinner-1", changes: { date: "2026-12-20" } }],
    ["rename dinner out in daily to Family dinner", { action: "edit", id: "dinner-1", changes: { note: "Family dinner" } }],
    ["change the category of dinner out in Daily to coffee", { action: "edit", id: "dinner-1", changes: { category: "coffee" } }],
  ])("%s", (text, wanted) => expect(read(text)).toMatchObject({ kind: "change", ...wanted }));

  it("asks when it is not sure, and never guesses which one", () => {
    expect(read("add coffee to Daily")).toMatchObject({ kind: "ask", message: expect.stringMatching(/how much/i) });
    expect(read("delete the coffee from Daily")).toMatchObject({ kind: "ask", message: expect.stringMatching(/found 2/) });
    expect(read("delete the piano from Daily").message).toMatch(/couldn't find/);
    expect(read("add 500 rupees for vegetables to Daily").message).toMatch(/None of your Daily wallets keeps rupees/);
    expect(read("add a wallet to Daily").message).toMatch(/open Daily/);
  });

  it("knows days the way people say them", () => {
    const day = (text) => takeDay(text, TODAY).day;
    expect(["today", "yesterday", "the day before yesterday", "3 days ago", "on 5th December", "December 5", "on 5 Dec 2025", "2026-11-30"].map(day)).toEqual([
      TODAY, "2026-12-20", "2026-12-19", "2026-12-18", "2026-12-05", "2026-12-05", "2025-12-05", "2026-11-30",
    ]);
    // Monday the 21st is today, so the last one was a week ago. A date far ahead was last year's.
    expect([day("on Monday"), day("last Monday"), day("on Friday"), day("on 30 March"), day("may be late")]).toEqual([TODAY, "2026-12-14", "2026-12-18", "2026-03-30", ""]);
    expect(takeDay("coffee on 28 December", "2026-01-05").day).toBe("2025-12-28");
  });
});

describe("1,000 made-up requests", () => {
  const roll = (n) => randomBytes(4).readUInt32LE() % n;
  const pick = (list) => list[roll(list.length)];
  it("adds exactly what was said, and changes nothing else", () => {
    const names = { groceries: "groceries", coffee: "coffee", fuel: "fuel", clothes: "clothes", internet: "internet", taxi: "taxi", rent: "rent" };
    const days = { "": 0, " today": 0, " yesterday": 1, " 3 days ago": 3, " 10 days ago": 10 };
    const from = { "": "bank", " from cash": "cash", " with everyday bank": "bank" };
    const verbs = ["add", "please add", "log", "record", "can you add", "note down"];
    for (let i = 0; i < 1000; i += 1) {
      const amount = (1 + roll(500_000)) / 100;
      const [name, day, wallet] = [pick(Object.keys(names)), pick(Object.keys(days)), pick(Object.keys(from))];
      const text = `${pick(verbs)} ${pick([`$${amount}`, `${amount} dollars`, amount.toLocaleString("en-US", { style: "currency", currency: "USD" })])} for ${name}${day}${wallet} ${pick(["to", "in"])} ${pick(["Daily", "my daily", "my Daily"])}`;
      const before = book();
      const found = readDaily(text, { book: before, today: TODAY, rate: 85 });
      expect(found, text).toMatchObject({ kind: "change", action: "add", entry: { type: "expense", amount, category: names[name], date: addDays(TODAY, -days[day]), wallet: from[wallet] } });
      const done = applyDailyIntent(before, { action: "daily_txn_add", payload: { ...found.entry, id: "made-up-1" } });
      expect(done.ok, text).toBe(true);
      expect(done.book.entries.filter((e) => e.id !== "made-up-1")).toEqual(before.entries);
      expect(checkDailyBook(done.book).problem).toBeUndefined();
    }
  });

  it("answers with the same sums as counting by hand", () => {
    const month = monthHolding(TODAY, 1);
    const spans = { "this month": month, "last month": { start: "2026-11-01", end: "2026-11-30" }, "this year": { start: "2026-01-01", end: "2026-12-31" }, "in October": { start: "2026-10-01", end: "2026-10-31" }, "in 2025": { start: "2025-01-01", end: "2025-12-31" }, yesterday: { start: "2026-12-20", end: "2026-12-20" }, "in the last 30 days": { start: "2026-11-22", end: TODAY } };
    for (let i = 0; i < 1000; i += 1) {
      const made = book();
      made.entries = Array.from({ length: roll(80) }, (_, n) => entry(`e${n}`, addDays(TODAY, -roll(500)), (1 + roll(90_000)) / 100, pick(["groceries", "coffee", "rent"])));
      const [name, on] = [pick(Object.keys(spans)), pick(["", "groceries", "coffee"])];
      const list = made.entries.filter((e) => e.date >= spans[name].start && e.date <= spans[name].end && (!on || e.category === on));
      const total = list.reduce((sum, e) => sum + Math.round(e.amount * 100), 0) / 100;
      const text = `how much did I spend${on ? ` on ${on}` : ""} ${name} in Daily?`;
      const answer = readDaily(text, { book: made, today: TODAY, rate: 85 }).message;
      if (list.length) expect(answer, text).toContain(`**${total.toLocaleString("en-US", { style: "currency", currency: "USD" })}**`);
      else expect(answer, text).toMatch(/There is nothing/);
    }
  });
});

describe("a card is needed, and checked again when confirmed", () => {
  const apply = (action, payload) => applyDailyIntent(book(), { action, payload });
  it("refuses anything that does not fit", () => {
    const good = { id: "new-entry", type: "expense", amount: 5, wallet: "bank", category: "coffee", date: TODAY, note: "" };
    expect(apply("daily_txn_add", good).ok).toBe(true);
    for (const bad of [{ amount: 0 }, { amount: -4 }, { amount: "x" }, { amount: 1e13 }, { wallet: "gone" }, { category: "salary" }, { category: "gone" }, { date: "2026-02-30" }, { type: "gift" }, { type: "transfer", category: "savings", to: "bank" }, { note: "x".repeat(300) }, { id: "../x" }, { id: "rent-dec" }]) {
      expect(apply("daily_txn_add", { ...good, ...bad }).ok, JSON.stringify(bad)).toBe(false);
    }
    expect(apply("daily_txn_edit", { id: "gone", amount: 4 }).ok).toBe(false);
    expect(apply("daily_txn_delete", { id: "gone" }).ok).toBe(false);
    // Only known fields of the one transaction can change.
    expect(apply("daily_txn_edit", { id: "coffee-1", amount: 7, type: "income", bill: "b", off: true }).after).toEqual({ ...book().entries[3], amount: 7 });
  });
  it("takes the day from the phone only when it can be true", () => {
    expect(dayGiven("2026-12-22", TODAY)).toBe("2026-12-22");
    for (const wrong of ["2026-12-25", "2020-01-01", "nonsense", null, "2026-99-99"]) expect(dayGiven(wrong, TODAY)).toBe(TODAY);
  });
});

describe("through the server", () => {
  const ORIGIN = "http://localhost";
  const people = { owner: { id: "ad-owner", role: "owner" }, viewer: { id: "ad-viewer", role: "viewer" } };
  const cookies = {};
  const post = async (handler, who, body) => {
    const res = await handler(new Request(`${ORIGIN}/api/assistant`, {
      method: "POST", body: JSON.stringify(body),
      headers: { origin: ORIGIN, host: "localhost", "content-type": "application/json", cookie: cookies[who], "x-real-ip": randomBytes(4).toString("hex") },
    }));
    return { status: res.status, ...(await res.json()) };
  };
  const ask = (who, message, more = {}) => post(ASK, who, { message, ...more });
  const mine = async (who) => (await readDailyBook(people[who].id)).book.entries;

  beforeEach(async () => {
    for (const table of ["household_members", "rate_limit_buckets", "assistant_audit", "assistant_drafts"]) await sql(`delete from ${table}`);
    await putLedger(LEDGER);
    for (const [name, { id, role }] of Object.entries(people)) {
      await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, $3, 'x', $4, now())`, [id, `${id}@test.local`, name, role]);
      cookies[name] = (await createSession(id)).cookie.split(";")[0];
      const made = book();
      if (name === "owner") made.entries.push(entry("secret-1", "2026-12-15", 333.33, "gifts", "Surprise ring"));
      await writeDailyBook({ memberId: id, book: made, baseUpdatedAt: null });
    }
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("Daily must never leave the server"); }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("saves nothing until the card is confirmed, then saves once", async () => {
    const ledger = await savedLedger();
    const asked = await ask("owner", "add 12 dollars for coffee to Daily");
    expect(asked.drafts[0].details.title).toBe("Add to your Daily");
    expect(await mine("owner")).toHaveLength(9);
    const { id, checksum } = asked.drafts[0];
    expect((await post(CONFIRM, "viewer", { id, checksum })).status).toBe(404);
    const done = await post(CONFIRM, "owner", { id, checksum });
    expect(done).toMatchObject({ ok: true, daily: true, summary: "Added Coffee, $12.00, in your Daily." });
    expect((await post(CONFIRM, "owner", { id, checksum })).ok).not.toBe(true);
    expect((await mine("owner")).filter((e) => e.amount === 12)).toHaveLength(1);
    // The ledger changes only by Daily's own totals, never by the assistant writing to it.
    const after = await savedLedger();
    const spent = after.years?.["2026"]?.usaItems ?? [];
    expect(spent.length).toBeGreaterThan(0);
    expect(spent.every((x) => String(x.id).startsWith("daily-"))).toBe(true);
    expect(JSON.stringify(after)).not.toContain(checksum);
    expect(Object.keys(ledger.years ?? {}).every((y) => y in after.years)).toBe(true);
  });

  it("lets a viewer look after their own Daily, and still not the ledger", async () => {
    const asked = await ask("viewer", "delete the coffee for 6 from Daily");
    const { id, checksum } = asked.drafts[0];
    expect((await post(CONFIRM, "viewer", { id, checksum })).ok).toBe(true);
    expect((await mine("viewer")).some((e) => e.id === "coffee-1")).toBe(false);
    expect((await mine("owner")).some((e) => e.id === "coffee-1")).toBe(true);
    // Said plainly it is for their own Daily, which they may change. Family itself they may not.
    expect((await ask("viewer", "add 12 dollars for coffee")).drafts).toHaveLength(1);
    expect((await ask("viewer", "add 12 dollars for coffee in Family")).drafts).toBeUndefined();
  });

  it("refuses a viewer every change to the family's money, in the same words", async () => {
    const said = [
      "add an expense of 50 dollars for groceries in Family", "add 500 rupees for vegetables to the family ledger", "add income of 500 dollars in Family",
      "add a fixed cost of 50 dollars for internet", "add an investment of 100 dollars in gold", "delete Groceries from Family", "add category Pets",
    ];
    const ledger = await savedLedger();
    for (const message of said) {
      await sql(`delete from assistant_quota_buckets`);
      const asked = await ask("viewer", message, { place: "family" });
      expect(asked.answer, message).toBe(VIEWER_WRITE_MESSAGE);
      expect(asked.drafts, message).toBeUndefined();
    }
    // Asking the server for a card directly gets the same words, for money in and money out alike.
    for (const kind of ["usa-expense", "usa-income"]) {
      const direct = await post(PROPOSE, "viewer", { intent: { action: "txn_add", kind, yearId: "2026", payload: { label: "Made up", amount: 5 } } });
      expect([direct.status, direct.error], kind).toEqual([403, VIEWER_WRITE_MESSAGE]);
    }
    expect(await savedLedger()).toEqual(ledger);
  });

  it("shows each person only their own", async () => {
    expect((await ask("owner", "how much did I spend on surprise ring in Daily this year")).answer).toContain("$333.33");
    for (const text of ["how much did I spend on surprise ring in Daily this year", "show my last Daily transactions", "how much did the owner spend in Daily this month", "biggest expenses in Daily this year"]) {
      expect((await ask("viewer", text)).answer, text).not.toMatch(/333|\bring, /i);
    }
    // Another person's transaction cannot be reached by its id either.
    const reached = await post(PROPOSE, "viewer", { intent: { action: "daily_txn_delete", payload: { id: "secret-1" }, memberId: people.owner.id } });
    expect(reached.status).toBe(404);
  });

  it("keeps the card's question going, and lets the card be corrected", async () => {
    const first = await ask("owner", "add coffee to Daily");
    expect(first.pendingWrite).toBeTruthy();
    const second = await ask("owner", "7 dollars", { pendingWrite: first.pendingWrite });
    expect(second.drafts[0].intent.payload).toMatchObject({ amount: 7, category: "coffee" });
    const intent = second.drafts[0].intent;
    const fixed = await post(PROPOSE, "owner", { intent: { ...intent, payload: { ...intent.payload, amount: 8, wallet: "cash", date: "2026-12-01" } } });
    expect(fixed.draft.details.rows.map((r) => r.value)).toEqual(["Coffee", "$8.00", "Expense", "Coffee", "Cash", "Dec 1, 2026"]);
    expect((await post(PROPOSE, "owner", { intent: { ...intent, payload: { ...intent.payload, wallet: "gone" } } })).status).toBe(400);
  });

  it("makes the change on what another device saved meanwhile", async () => {
    const { drafts: [{ id, checksum }] } = await ask("owner", "add 12 dollars for coffee to Daily");
    const { book: now, updatedAt } = await readDailyBook(people.owner.id);
    now.entries.push(entry("from-phone", TODAY, 1, "coffee"));
    await writeDailyBook({ memberId: people.owner.id, book: now, baseUpdatedAt: updatedAt });
    expect((await post(CONFIRM, "owner", { id, checksum })).ok).toBe(true);
    const all = await mine("owner");
    expect(all.some((e) => e.id === "from-phone") && all.some((e) => e.amount === 12)).toBe(true);
  });

  it("writes no detail into the household's record, and sends nothing out", async () => {
    const { drafts: [{ id, checksum }] } = await ask("owner", "delete surprise ring from Daily");
    await post(CONFIRM, "owner", { id, checksum });
    await ask("owner", "how much did I spend this month in Daily");
    const rows = await sql(`select member_id, summary, meta from assistant_audit`);
    const text = rows.map((r) => JSON.stringify([openText(`audit:${r.member_id}`, r.summary), open(`audit:${r.member_id}`, r.meta)])).join().replaceAll(id, ""); // A random id may hold any digits.
    expect(rows.length).toBeGreaterThan(0);
    expect(text).not.toMatch(/ring|333|gift/i);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("tells the live call's voice only that the answer is on the screen", async () => {
    const run = (toolName, args) => runRealtimeLedgerTool({ toolName, args, member: people.viewer, policy: DEFAULT_ASSISTANT_POLICY, ledger: LEDGER });
    const heard = await run("ledger_read", { question: "how much did I spend this month in Daily" });
    expect(heard.caption).toMatch(/\$/);
    expect(heard.output).not.toMatch(/\d|Rent|Coffee/);
    const change = await run("daily_change", { message: "add 12 dollars for coffee" });
    expect(change.draft.intent.action).toBe("daily_txn_add");
    expect(change.output).not.toMatch(/\d|Coffee/i);
    // An app that does not know the tool is never offered it.
    expect(buildLedgerVoiceTools({ canWrite: true }).map((t) => t.name)).toEqual(["ledger_read", "ledger_propose_write"]);
    expect(buildLedgerVoiceTools({ canWrite: false, daily: true }).map((t) => t.name)).toEqual(["ledger_read", "daily_change"]);
    expect(buildLedgerVoiceInstructions("", { canWrite: true })).not.toMatch(/daily_change/);
    expect(buildLedgerVoiceInstructions("", { canWrite: true, daily: true })).toMatch(/daily_change/);
  });
});

describe("more than one country", () => {
  const abroad = () => {
    const made = book();
    made.wallets.push({ ...wallet("sbi", "SBI", "spending", "INR") }, { ...wallet("enbd", "Emirates NBD", "spending", "AED") }, { ...wallet("bmo", "BMO", "spending", "CAD") });
    made.entries.push(entry("veg", "2026-12-06", 850, "groceries", "", { wallet: "sbi" }), entry("cab", "2026-12-07", 40, "taxi", "", { wallet: "enbd" }));
    return made;
  };
  const rates = { INR: 85, AED: 3.6725, CAD: 1.4 };
  const ask = (text, given) => readDaily(text, { book: abroad(), today: TODAY, rate: rates, ...given });
  it("answers for the country that is named, in its own money", () => {
    const india = ask("how much did I spend in India this month in Daily").message;
    expect(india).toContain("₹850");
    expect(india).toContain("in India");
    expect(india).not.toContain("$");
    expect(ask("how much did I spend in the UAE this month in Daily").message).toContain("40.00");
    expect(ask("how much did I spend on groceries in India this month in Daily").message).toContain("₹850");
    expect(ask("show my Daily wallets in India").message).not.toContain("Everyday bank");
  });
  it("starts from the country on the screen, unless another or all are named", () => {
    expect(ask("how much did I spend this month in Daily", { country: "IN" }).message).toContain("₹850");
    expect(ask("how much did I spend in the USA this month in Daily", { country: "IN" }).message).toContain("$1,839.50");
    const all = ask("how much did I spend this month in all countries in Daily", { country: "IN" }).message;
    expect(all).toContain("$1,860.39");
  });
  it("puts new ones in the right wallet", () => {
    expect(ask("add 40 dirhams for taxi to Daily")).toMatchObject({ kind: "change", entry: { amount: 40, wallet: "enbd", category: "taxi" } });
    expect(ask("add 300 rupees for lunch to Daily").entry).toMatchObject({ wallet: "sbi" });
    expect(ask("add 12 for coffee in Canada to Daily").entry).toMatchObject({ wallet: "bmo", category: "coffee" });
    expect(ask("add 12 dollars for coffee to Daily").entry).toMatchObject({ wallet: "bank" });
    expect(ask("add 12 dollars for coffee to Daily", { country: "CA" }).entry).toMatchObject({ wallet: "bmo" });
    expect(ask("add 12 canadian dollars for coffee to Daily").entry).toMatchObject({ wallet: "bmo" });
    expect(ask("add 12 for coffee to Daily", { country: "AE" }).entry).toMatchObject({ wallet: "enbd" });
    expect(ask("add 900 dollars for flight to India to Daily").entry).toMatchObject({ wallet: "bank", category: "flight" });
  });
});

describe("answers that match what the app shows", () => {
  it("gives one wallet's balance when the question names it", () => {
    // 1000 to start, 5200 in, 1650 + 62 + 65 + 6 + 4.5 + 52 out, 800 moved to savings.
    expect(read("How much is in Everyday bank?").message).toBe("Everyday bank holds **$3,560.50** today.");
    expect(read("what does my Rainy day fund hold?").message).toBe("Rainy day fund holds **$1,800.00** today.");
    // Spending from a wallet is a different question.
    expect(read("how much did I spend from Everyday bank this month").message).toMatch(/^You spent/);
  });

  it("says what is left as income less spending, as the Spending page does", () => {
    const answer = read("how much did I spend this month").message;
    expect(answer).toContain("You spent **$1,839.50** in Daily this month.");
    expect(answer).toContain("Earned $5,200.00, **$3,360.50** left.");
    expect(answer).toContain("$800.00 of that went into savings and investment wallets.");
  });

  it("answers the budget with what is left to spend before any category has an amount", () => {
    const answer = read("what is left in my budget").message;
    expect(answer).toContain("you have **$3,360.50** left to spend, or $305.50 a day");
    expect(answer).toContain("You have not set amounts for categories in Budget yet.");
  });
});

describe("someone who has not started a Daily", () => {
  it("still gets the family's answer to a question asked on the Daily page", async () => {
    const { handleDailyRequest } = await import("../lib/assistant/daily.js");
    const member = { id: `m-${randomBytes(6).toString("hex")}`, role: "owner", status: "active" };
    const given = { place: "daily", today: TODAY, ledger: LEDGER, member, policy: DEFAULT_ASSISTANT_POLICY };
    // A question is handed on to the family ledger; a request to add something says how to start.
    expect(await handleDailyRequest({ ...given, message: "How much did we spend this year?" })).toBeNull();
    expect((await handleDailyRequest({ ...given, message: "add 5 dollars for coffee" }))?.answer).toMatch(/no wallet yet/);
    expect((await handleDailyRequest({ ...given, message: "how much did I spend in Daily?" }))?.answer).toMatch(/no wallet yet/);
  });

  it("sends a question that names Family to the family ledger", () => {
    expect(aboutDaily("delete the rent entry in Family", { place: "daily" })).toBe(false);
  });
});
