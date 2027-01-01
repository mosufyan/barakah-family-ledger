import { describe, expect, it } from "vitest";
import { checkDailyBook } from "../lib/dailyBook.js";
import { cashSplit, dailySums, freshBook, TRANSFER, transfersAsTransfers, upgradeDaily, usualCategory } from "../src/daily/book.js";
import { importInto, readImport } from "../src/daily/table.js";

/** A made-up book whose transfers carry the labels another app gave them. */
function messy() {
  const book = freshBook();
  book.wallets = [
    { id: "chk", name: "Checking", kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: "USD", opening: 1000, inNetWorth: true, archived: false },
    { id: "sav", name: "Savings", kind: "savings", icon: "banknote.fill", color: "#3D7A9A", currency: "USD", opening: 0, inNetWorth: true, archived: false },
    { id: "chk2", name: "Second checking", kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: "USD", opening: 0, inNetWorth: true, archived: false },
  ];
  book.settings.transferCategory = "savings";
  book.entries = [
    { id: "pay", type: "income", amount: 2000, wallet: "chk", category: "salary", note: "", date: "2026-12-01" },
    { id: "t1", type: "transfer", amount: 500, wallet: "chk", to: "sav", category: "savings", note: "", date: "2026-12-02" },
    { id: "t2", type: "transfer", amount: 300, wallet: "chk", to: "chk2", category: "dividends", note: "", date: "2026-12-03" },
    { id: "t3", type: "transfer", amount: 40, wallet: "sav", to: "chk", category: "shopping", note: "", date: "2026-12-04" },
  ];
  book.bills = [{ id: "b1", type: "transfer", amount: 100, wallet: "chk", to: "sav", category: "dividends", note: "", repeats: "month", start: "2026-12-05", next: "2027-01-05" }];
  return book;
}

describe("transfers", () => {
  it("are all filed under Transfer, with the setting to match, and running it twice changes nothing more", () => {
    const book = transfersAsTransfers(messy());
    expect(book.entries.filter((e) => e.type === "transfer").map((e) => e.category)).toEqual([TRANSFER, TRANSFER, TRANSFER]);
    expect(book.bills[0].category).toBe(TRANSFER);
    expect(book.settings.transferCategory).toBe(TRANSFER);
    expect(book.entries.find((e) => e.id === "pay").category).toBe("salary");
    const again = JSON.stringify(transfersAsTransfers(structuredClone(book)));
    expect(again).toBe(JSON.stringify(book));
  });

  it("are never income or spending, whatever category they had", () => {
    const sums = dailySums(messy(), { INR: 85 }, "2026-12-31");
    const month = sums.entriesIn({ start: "2026-12-01", end: "2026-12-31" });
    expect(sums.totals(month)).toMatchObject({ income: 2000, expenses: 0 });
    expect(sums.sendLines("income", "US", 2026).reduce((s, x) => s + x.amount, 0)).toBe(2000);
    expect(sums.year(2026, "income").total).toBe(2000);
  });

  it("count as moved to savings only when money goes between a spending and a savings wallet", () => {
    const now = dailySums(messy(), { INR: 85 }, "2026-12-31").progress({ start: "2026-12-01", end: "2026-12-31" });
    expect([now.toSavings, now.fromSavings]).toEqual([500, 40]);
  });

  it("are saved under Transfer by the server, even when sent with another category", () => {
    const checked = checkDailyBook(messy());
    expect(checked.book.entries.filter((e) => e.type === "transfer").every((e) => e.category === TRANSFER)).toBe(true);
    expect(checked.book.categories.find((c) => c.id === TRANSFER)).toMatchObject({ name: "Transfer" });
  });

  it("make a Transfer category for a book that has none, in a savings group", () => {
    const book = messy();
    book.categories = book.categories.filter((c) => c.id !== TRANSFER);
    book.groups = book.groups.filter((g) => g.type !== "savings");
    transfersAsTransfers(book);
    const made = book.categories.find((c) => c.id === TRANSFER);
    expect(book.groups.find((g) => g.id === made.group).type).toBe("savings");
  });

  it("start as Transfer in a new entry, and an import ignores the other app's label", () => {
    const book = messy();
    expect(usualCategory(book, "transfer")).toBe(TRANSFER);
    const file = readImport("Date;Head category;Category;Note;Amount;Currency;Type;Wallet;To wallet\n2026-12-10;Income;Dividends;;250;USD;Transfer;Checking;Savings\n");
    const result = importInto({ ...file, name: "buddy.csv" }, book, "2026-12-31");
    const imported = result.book.entries.filter((e) => e.type === "transfer" && e.date === "2026-12-10");
    expect(imported).toHaveLength(1);
    expect(imported[0].category).toBe(TRANSFER);
  });
});

describe("the budget", () => {
  it("never adds money taken out of savings to what is left to spend", () => {
    const book = messy();
    book.entries = book.entries.filter((e) => e.id !== "t1");
    book.entries.push({ id: "back", type: "transfer", amount: 900, wallet: "sav", to: "chk", category: TRANSFER, note: "", date: "2026-12-06" });
    const now = dailySums(book, { INR: 85 }, "2026-12-20").progress({ start: "2026-12-01", end: "2026-12-31" });
    expect(now.savings).toBe(0);
    expect(now.left).toBe(2000);
  });
});

describe("budget as income less spending", () => {
  const month = { start: "2026-12-01", end: "2026-12-31" };
  it("is income less spending, whatever moved between wallets", () => {
    const book = upgradeDaily(messy());
    book.entries.push({ id: "milk", type: "expense", amount: 300, wallet: "chk", category: "groceries", note: "", date: "2026-12-07" });
    const now = dailySums(book, { INR: 85 }, "2026-12-20").progress(month);
    expect(now.left).toBe(1700);
    expect(now.toSavings).toBe(500);
    expect(now.fromSavings).toBe(40);
  });
  it("switches an older book's take-offs off once, and keeps them on if turned on again", () => {
    const book = messy();
    Object.assign(book.budget, { savings: true, debt: true });
    delete book.budget.plain;
    upgradeDaily(book);
    expect(book.budget).toMatchObject({ savings: false, debt: false, plain: true });
    book.budget.savings = true;
    upgradeDaily(book);
    expect(book.budget.savings).toBe(true);
    expect(checkDailyBook(book).book.budget).toMatchObject({ savings: true, plain: true });
  });
  it("starts new books as income less spending", () => {
    expect(freshBook().budget).toMatchObject({ savings: false, debt: false, plain: true });
  });
});

describe("retirement and children wallets", () => {
  it("are saved, count in net worth, and money moved into them counts as moved to savings", () => {
    const book = upgradeDaily(messy());
    book.wallets.push(
      { id: "ira", name: "IRA", kind: "retirement", icon: "leaf.fill", color: "#6B8E3D", currency: "USD", opening: 1000, inNetWorth: true, archived: false },
      { id: "kid", name: "529", kind: "children", icon: "graduationcap.fill", color: "#C75F93", currency: "USD", opening: 500, inNetWorth: true, archived: false },
    );
    book.entries.push({ id: "to-ira", type: "transfer", amount: 200, wallet: "chk", to: "ira", category: TRANSFER, note: "", date: "2026-12-08" });
    book.entries.push({ id: "to-kid", type: "transfer", amount: 100, wallet: "chk", to: "kid", category: TRANSFER, note: "", date: "2026-12-09" });
    expect(checkDailyBook(book).book.wallets.map((w) => w.kind)).toContain("children");
    const sums = dailySums(book, { INR: 85 }, "2026-12-20");
    expect(sums.netWorth("retirement")).toBe(1200);
    expect(sums.netWorth("children")).toBe(600);
    const now = sums.progress({ start: "2026-12-01", end: "2026-12-31" });
    expect(now.toSavings).toBe(800);
    expect(now.left).toBe(2000);
  });

  it("Show everything adds retirement and children kept out of net worth, never Other wallets", () => {
    const book = upgradeDaily(messy());
    book.wallets.push(
      { id: "ira", name: "IRA", kind: "retirement", icon: "leaf.fill", color: "#6B8E3D", currency: "USD", opening: 1000, inNetWorth: false, archived: false },
      { id: "gone", name: "Sent to India", kind: "other", icon: "paperplane.fill", color: "#6B7FA8", currency: "USD", opening: 5000, inNetWorth: false, archived: false },
    );
    const sums = dailySums(book, { INR: 85 }, "2026-12-20");
    expect(sums.netWorth(undefined, true) - sums.netWorth()).toBe(1000);
  });
});

describe("Saved", () => {
  it("is income less spending, month by month, and transfers never count", () => {
    const book = upgradeDaily(messy());
    book.entries.push({ id: "milk", type: "expense", amount: 300, wallet: "chk", category: "groceries", note: "", date: "2026-12-07" });
    const sum = dailySums(book, { INR: 85 }, "2026-12-20").year(2026, "savings");
    expect(sum.months[11]).toBe(1700);
    expect(sum.total).toBe(1700);
  });
});

describe("cash in a brokerage wallet", () => {
  const brokerage = (cash) => ({ id: "ba", name: "Brokerage", kind: "investing", icon: "chart.bar.fill", color: "#1F9E7A", currency: "USD", opening: 6000, inNetWorth: true, archived: false, ...(cash === undefined ? {} : { cash }) });
  it("splits the balance into cash and investments", () => {
    expect(cashSplit(brokerage(2000), 6000)).toEqual({ cash: 2000, inside: 4000 });
    expect(cashSplit(brokerage(9000), 6000)).toEqual({ cash: 6000, inside: 0 });
    expect(cashSplit(brokerage(), 6000)).toBeNull();
    expect(cashSplit({ ...brokerage(100), kind: "spending" }, 6000)).toBeNull();
  });
  it("is saved by the server, and a negative amount is refused", () => {
    const book = upgradeDaily(messy());
    book.wallets.push(brokerage(2000));
    expect(checkDailyBook(book).book.wallets.find((w) => w.id === "ba").cash).toBe(2000);
    book.wallets.at(-1).cash = -5;
    expect(checkDailyBook(book).problem).toBeTruthy();
  });
});

describe("wallet kind totals", () => {
  it("count every wallet of a kind, and say how much is outside net worth", () => {
    const book = upgradeDaily(messy());
    book.wallets.push(
      { id: "ira", name: "IRA", kind: "retirement", icon: "leaf.fill", color: "#6B8E3D", currency: "USD", opening: 1000, inNetWorth: false, archived: false },
      { id: "roth", name: "Roth", kind: "retirement", icon: "leaf.fill", color: "#6B8E3D", currency: "USD", opening: 300, inNetWorth: true, archived: false },
      { id: "cash", name: "Cash", kind: "cash", icon: "banknote.fill", color: "#5F9A46", currency: "USD", opening: 50, inNetWorth: true, archived: false },
    );
    const sums = dailySums(book, { INR: 85 }, "2026-12-20");
    expect(sums.kindTotal("retirement")).toEqual({ all: 1300, outside: 1000, waiting: 0 });
    expect(sums.netWorth("retirement")).toBe(300);
    expect(checkDailyBook(book).problem).toBeUndefined();
  });
});
