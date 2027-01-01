import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { LEDGER } from "../e2e/household.js";
import { GET, PUT } from "../api/daily.js";
import { createSession } from "../lib/auth.js";
import { readDailyBook, writeDailyBook } from "../lib/dailyBook.js";
import { keepBarakahCurrent } from "../lib/dailySync.js";
import { sql } from "../lib/db.js";
import { sealed } from "../lib/vault.js";
import { readLedgerRow, writeLedger } from "../lib/ledgerStore.js";
import { barakahAsks, dailySums, freshBook, investingGuess, keepSending, sendAsks } from "../src/daily/book.js";
import { importInto, readImport } from "../src/daily/table.js";
import { applyDailySend, planDailySends, waitingSends } from "../src/daily/send.js";
import { normalizeState } from "../src/model.js";

const YEAR = new Date().getUTCFullYear();
const day = `${YEAR}-01-01`;
const wallet = (id, currency = "USD", more = {}) => ({ id, name: id, kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency, opening: 0, inNetWorth: true, archived: false, ...more });
const entry = (id, type, amount, category, more = {}) => ({ id, type, amount, wallet: "bank", category, note: "Private words", date: day, ...more });
function daily(more = []) {
  const book = freshBook();
  book.wallets = [wallet("bank"), wallet("rupees", "INR"), wallet("ira", "USD", { kind: "savings", invest: "ira" }), wallet("coin", "USD", { invest: "crypto" })];
  book.entries = [
    entry("a", "income", 5000, "salary"), entry("b", "expense", 80.25, "groceries"), entry("c", "expense", 900, "groceries", { wallet: "rupees" }),
    entry("d", "transfer", 600, "savings", { to: "ira" }), entry("e", "transfer", 100, "savings", { wallet: "ira", to: "bank" }), entry("f", "transfer", 50, "savings", { wallet: "ira", to: "coin" }),
    entry("g", "expense", 10, "groceries", { date: `${YEAR + 1}-06-01` }), ...more,
  ];
  return book;
}
const sums = (book) => dailySums(book, { INR: 85 }, `${YEAR}-12-31`);
const ledger = () => {
  const state = normalizeState(structuredClone(LEDGER));
  const year = state.years["2026"];
  state.years = { [YEAR]: { ...year, id: String(YEAR), label: String(YEAR), items: [], income: [], usaItems: [], usaIncome: [], usaInvestItems: [], indiaInvestItems: [], usaFixed: [], indiaFixed: [] } };
  state.activeYear = String(YEAR);
  return state;
};
const own = (asks) => asks.map((ask) => ({ ...ask, member: "m1", owner: true }));

describe("what goes from Daily into Barakah", () => {
  it("counts investments as what was moved in, less what came out", () => {
    const [income, expense, invest] = sendAsks(sums(daily()), "US", YEAR);
    expect(income.lines.map((x) => x.amount)).toEqual([5000]);
    expect(expense.lines.map((x) => x.amount)).toEqual([80.25]);
    expect(invest.lines).toEqual([{ category: "invest-ira", name: "IRA", group: "", groupName: "Investments", groupColor: "#5B63A8", icon: "chart.line.uptrend.xyaxis", amount: 500 }]);
    expect(sendAsks(sums(daily()), "IN", YEAR)[1].lines[0].amount).toBe(900);
  });

  it("adds all three lists as one change, with only totals in it", () => {
    const state = ledger();
    const asks = own(sendAsks(sums(daily()), "US", YEAR));
    expect(planDailySends(state, asks)).toMatchObject({ ok: true, changes: true, plans: [{ title: "Income" }, { title: "Expenses" }, { title: "Investments", sum: "$500" }] });
    const audits = state.audit.length;
    expect(applyDailySend(state, { asks }).ok).toBe(true);
    expect(state.audit).toHaveLength(audits + 1);
    const year = state.years[YEAR];
    expect(year.usaInvestItems.map((x) => [x.category, x.amount])).toEqual([["ira", 500]]);
    expect(year.usaItems.map((x) => x.amount)).toEqual([80.25]);
    expect(JSON.stringify(state)).not.toContain("Private words");
    expect(planDailySends(state, asks).changes).toBe(false);
  });

  it("leaves fixed expenses alone, because they are in no total", () => {
    const state = ledger();
    state.years[YEAR].usaFixed = [{ id: "rent", label: "Rent", amount: 1000, category: "fixed" }];
    const asks = own(sendAsks(sums(daily([entry("r", "expense", 1000, "rent")])), "US", YEAR));
    expect(planDailySends(state, asks).plans[1]).toMatchObject({ typed: [], after: "$1,080.25" });
    applyDailySend(state, { asks: asks.map((x) => ({ ...x, replace: ["rent"] })) });
    expect(state.years[YEAR].usaFixed).toHaveLength(1);
  });

  it("takes the place of lines typed by hand, since Daily holds the year", () => {
    const state = ledger();
    state.years[YEAR].usaIncome = [{ id: "typed", label: "Pay", amount: 5000, category: "salary" }];
    state.years[YEAR].items = [{ id: "typed-in", label: "Old", amount: 7, category: "other" }];
    const book = daily();
    const asks = own(barakahAsks(book, sums(book)));
    expect(waitingSends(state, asks)).toEqual([]);
    applyDailySend(state, { asks, auto: true });
    expect(state.years[YEAR].usaIncome.map((x) => [x.amount, x.id.startsWith("daily-")])).toEqual([[5000, true]]);
    expect(state.years[YEAR].items.map((x) => x.amount)).toEqual([900]);
    // Kept out of sight, not lost, and in no total.
    const kept = normalizeState(structuredClone(state)).years[YEAR].typedBefore;
    expect(kept["US:income"].map((x) => x.id)).toEqual(["typed"]);
    expect(kept["IN:expense"].map((x) => x.id)).toEqual(["typed-in"]);
  });

  it("files a Daily category under the Barakah one with the same id, and never drops a month over a name", () => {
    const state = ledger();
    const book = daily([entry("t", "expense", 40, "travel"), entry("u", "expense", 5, "odd", { date: `${YEAR}-02-03` })]);
    book.categories.push({ id: "odd", name: "Travel", group: "fun", icon: "airplane" });
    applyDailySend(state, { asks: own(barakahAsks(book, sums(book))), auto: true });
    const items = state.years[YEAR].usaItems;
    expect(items.reduce((t, x) => t + x.amount, 0)).toBeCloseTo(125.25);
    expect(items.find((x) => x.amount === 5)?.category).toBeTruthy();
  });

  it("counts wallets kept for investing, retirement or children by their kind", () => {
    const book = daily([entry("k", "transfer", 300, "savings", { to: "brok" })]);
    book.wallets.push(wallet("brok", "USD", { kind: "investing", name: "Made-up brokerage" }));
    const invest = barakahAsks(book, sums(book)).find((x) => x.country === "US" && x.type === "invest");
    expect(invest.period).toBe(String(YEAR));
    expect(invest.lines.reduce((t, x) => t + x.amount, 0)).toBe(800);
  });

  it("offers everything typed the first time, the likely ones first", () => {
    const state = ledger();
    state.years[YEAR].usaItems = [{ id: "trip", label: "Trip", amount: 9, category: "travel" }, { id: "shop", label: "groceries", amount: 80, category: "housing" }];
    const asks = own(sendAsks(sums(daily()), "US", YEAR));
    expect(planDailySends(state, asks).plans[1].typed.map((x) => [x.id, x.likely])).toEqual([["shop", true], ["trip", false]]);
    applyDailySend(state, { asks });
    expect(planDailySends(state, asks).plans[1].typed.map((x) => x.id)).toEqual(["shop"]);
  });

  it("follows every home with a wallet, month by month, without being turned on", () => {
    const book = daily();
    const asks = barakahAsks(book, sums(book));
    expect([...new Set(asks.map((x) => x.country))]).toEqual(["IN", "US"]);
    expect(asks.filter((x) => x.country === "US" && x.type === "income")).toHaveLength(12);
    expect(asks.filter((x) => x.type === "invest").map((x) => x.period)).toEqual([String(YEAR), String(YEAR)]);
  });

  it("reads a wallet's investment from a file", () => {
    const file = readImport("Date,Type,Amount,Currency,Category,Wallet,Investment\n,Wallet,10,USD,,Mine,Roth IRA\n,Wallet,10,USD,,Other,\n");
    expect(importInto(file, freshBook()).book.wallets.filter((w) => ["Mine", "Other"].includes(w.name)).map((w) => w.invest)).toEqual(["roth-ira", undefined]);
  });
});

describe("keeping Barakah up to date", () => {
  const cookies = {};
  const head = (who) => ({ origin: "http://localhost", host: "localhost", "content-type": "application/json", cookie: cookies[who], "x-real-ip": randomBytes(4).toString("hex") });
  const put = async (who, book, expectedUpdatedAt = null) => (await PUT(new Request("http://localhost/api/daily", { method: "PUT", headers: head(who), body: JSON.stringify({ book, expectedUpdatedAt }) }))).json();
  const get = async (who) => (await GET(new Request("http://localhost/api/daily", { headers: head(who) }))).json();
  const now = async () => (await readLedgerRow()).payload.years[YEAR];
  beforeEach(async () => {
    for (const table of ["household_members", "rate_limit_buckets", "daily_books"]) await sql(`delete from ${table}`);
    await sql(`insert into household_ledger (id, payload) values (1, '{}'::jsonb) on conflict (id) do nothing`);
    for (const role of ["owner", "editor", "viewer"]) {
      await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, $3, 'x', $3, now())`, [`s-${role}`, `${role}@test.local`, role]);
      cookies[role] = (await createSession(`s-${role}`)).cookie.split(";")[0];
    }
    await writeLedger({ ledger: ledger(), memberId: "s-owner" });
  });

  it("follows every change from the first save", async () => {
    const book = daily();
    const first = await put("owner", book);
    expect(first.barakah).toBe(true);
    expect((await now()).usaIncome.map((x) => x.amount)).toEqual([5000]);
    expect((await now()).items.map((x) => x.amount)).toEqual([900]);

    book.entries = book.entries.filter((x) => x.type !== "transfer").map((x) => (x.id === "a" ? { ...x, amount: 5100 } : x));
    const second = await put("owner", book, first.updatedAt);
    expect(second.barakah).toBe(true);
    expect((await now()).usaIncome.map((x) => x.amount)).toEqual([5100]);
    expect((await now()).usaInvestItems).toEqual([]);
    expect((await get("owner")).barakah).toBeUndefined();
    expect(JSON.stringify((await readLedgerRow()).payload)).not.toContain("Private words");
  });

  it("counts an entry written ahead once its day has come, without a save", async () => {
    const book = daily();
    keepSending(book, { country: "US", from: YEAR });
    await writeDailyBook({ memberId: "s-editor", book, baseUpdatedAt: null });
    expect((await get("editor")).barakah).toBe(true);
    expect((await now()).usaIncome).toHaveLength(1);
  });

  it("never lets someone who may only look change the ledger", async () => {
    const book = daily();
    keepSending(book, { country: "US", from: YEAR });
    expect(await put("viewer", book)).toMatchObject({ ok: true });
    expect((await get("viewer")).barakah).toBeUndefined();
    expect((await now()).usaIncome).toEqual([]);
    expect((await readDailyBook("s-viewer")).book.settings.sends).toHaveLength(1);
  });

  it("keeps two people's totals apart", async () => {
    const book = daily();
    keepSending(book, { country: "US", from: YEAR });
    await put("owner", book);
    await put("editor", book);
    const both = (await now()).usaIncome;
    expect(both.map((x) => x.amount)).toEqual([5000, 5000]);
    book.entries = [];
    // An emptied book takes its own totals away and leaves everyone else's alone.
    await put("editor", book, (await get("editor")).updatedAt);
    expect((await now()).usaIncome).toEqual([both.find((x) => x.id.startsWith("daily-sowner"))]);
  });

  it("never clears Family because Daily was missing, locked or empty when it was only opened", async () => {
    await put("owner", daily());
    const full = await now();
    expect(full.usaIncome).toHaveLength(1);
    const member = { id: "s-owner", role: "owner" };
    for (const book of [null, undefined, {}, { wallets: null, entries: null }, { wallets: [], entries: undefined }, { wallets: [] }, { entries: [] }]) {
      expect(await keepBarakahCurrent({ member, book })).toBe(false);
    }
    // Opened and found empty, without anyone having just saved it that way.
    await sql(`update daily_books set payload = $1::jsonb where member_id = 's-owner'`, [JSON.stringify(await sealed("daily:s-owner", { ...daily(), wallets: [], entries: [] }))]);
    expect((await get("owner")).barakah).toBeUndefined();
    await sql(`update daily_books set payload = '{"pq":1,"keys":[]}'::jsonb where member_id = 's-owner'`);
    expect((await get("owner")).ok).not.toBe(true);
    await sql(`delete from daily_books where member_id = 's-owner'`);
    expect((await get("owner")).book).toBeNull();
    expect(await now()).toEqual(full);
  });

  it("clears its person's totals when they themselves delete the last wallet", async () => {
    const first = await put("owner", daily());
    expect((await put("owner", { ...daily(), wallets: [], entries: [] }, first.updatedAt)).barakah).toBe(true);
    expect((await now()).usaIncome).toEqual([]);
    expect((await now()).items).toEqual([]);
  });
});

describe("choosing which wallets hold investments", () => {
  const book = () => {
    const b = daily([]);
    b.wallets = [
      { id: "chk", name: "Checking", kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: "USD", country: "US", opening: 0, inNetWorth: true, archived: false },
      ...["Roth IRA", "Crypto", "Savings"].map((name, i) => ({ id: `w${i}`, name, kind: "savings", icon: "banknote.fill", color: "#3D7A9A", currency: "USD", country: "US", opening: 0, inNetWorth: true, archived: false })),
    ];
    const move = (id, wallet, to, amount) => ({ id, type: "transfer", amount, date: `${YEAR}-01-05`, category: "transfer", note: "", wallet, to });
    b.entries = [move("a", "chk", "w0", 700), move("b", "chk", "w1", 300), move("c", "w1", "chk", 100), move("d", "w0", "w1", 50), move("e", "chk", "w2", 999)];
    return b;
  };
  const lines = (marked) => sendAsks(sums(book()), "US", YEAR, undefined, marked)[2].lines.map((x) => [x.category, x.amount]);

  it("counts what went in less what came out, and no moves between two of them", () => {
    expect(lines(new Map([["w0", "roth-ira"], ["w1", "crypto"]]))).toEqual([["invest-roth-ira", 700], ["invest-crypto", 200]]);
    expect(lines(new Map([["w1", "crypto"]]))).toEqual([["invest-crypto", 250]]);
    expect(lines(new Map())).toEqual([]);
    expect(lines(null)).toEqual([]);
  });

  it("shows what was moved into each wallet", () => {
    expect(Object.fromEntries(sums(book()).movedInto("US", YEAR))).toEqual({ chk: -1899, w0: 650, w1: 250, w2: 999 });
  });

  it("guesses the kind from the name", () => {
    expect(["US Vanguard Roth IRA", "US Schwab IRA", "US COINBASE CRYPTO", "Gold", "SBI PPF", "College 529", "US broker BA", "US Anybank BA"].map(investingGuess)).toEqual(["roth-ira", "ira", "crypto", "gold", "ppf", "529-plan", "stocks", "stocks"]);
  });
});
