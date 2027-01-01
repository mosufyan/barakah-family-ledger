import { describe, expect, it } from "vitest";
import { checkDailyBook } from "../lib/dailyBook.js";
import { countsBy, dailySums, freshBook } from "../src/daily/book.js";
import { importInto, readImport, tableRows, writeTable } from "../src/daily/table.js";

// "Add now" or "Schedule", as in Buddy: a later date can count at once or wait for its day.
const TODAY = "2026-12-21";
const book = () => {
  const made = freshBook();
  made.wallets.push({ id: "card", name: "Card", kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: "USD", country: "US", opening: 1000, inNetWorth: true, archived: false });
  const spend = (id, date, amount, extra = {}) => made.entries.push({ id, type: "expense", amount, wallet: "card", category: "groceries", note: id, date, ...extra });
  spend("past", "2026-12-01", 100);
  spend("now", "2027-01-05", 40, { now: true });
  spend("later", "2027-01-06", 7);
  return made;
};

describe("a later date added now", () => {
  it("is in the wallet and net worth today; a scheduled one waits", () => {
    const sums = dailySums(book(), {}, TODAY);
    expect(sums.balances().get("card")).toBe(1000 - 100 - 40);
    expect(sums.netWorth()).toBe(860);
    expect(dailySums(book(), {}, "2027-01-06").balances().get("card")).toBe(853);
  });

  it("is not listed as coming up, because it has already counted", () => {
    const coming = dailySums(book(), {}, TODAY).upcoming(30).map((x) => x.entry.id);
    expect(coming).toEqual(["later"]);
  });

  it("counts by the rule in one place", () => {
    expect([countsBy({ date: "2027-01-01" }, TODAY), countsBy({ date: "2027-01-01", now: true }, TODAY), countsBy({ date: TODAY }, TODAY)]).toEqual([false, true, true]);
  });

  it("is a yes or no the server keeps, and nothing else", () => {
    expect(checkDailyBook(book()).problem).toBeUndefined();
    expect(checkDailyBook(book()).book.entries.find((e) => e.id === "now").now).toBe(true);
    const odd = book();
    odd.entries[1].now = "yes";
    expect(checkDailyBook(odd).problem).toBeTruthy();
  });
});

describe("Buddy's Scheduled column", () => {
  const file = () => readImport(`Date;Type;Amount;Currency;Wallet;Note;Scheduled
2026-12-01;Expense;-10;USD;Card;old;
2027-01-05;Expense;-40;USD;Card;added now;
2027-01-06;Expense;-7;USD;Card;planned;yes
`);

  it("marks later rows added now, and leaves scheduled and past ones to their day", () => {
    const made = importInto(file(), freshBook(), TODAY).book;
    const by = (note) => made.entries.find((e) => e.note === note);
    expect([by("old").now, by("added now").now, by("planned").now]).toEqual([undefined, true, undefined]);
    expect(checkDailyBook(made).problem).toBeUndefined();
  });

  it("leaves files without the column as they were: later dates wait", () => {
    const made = importInto(readImport("Date,Amount,Wallet,Note\n2027-01-05,-40,Card,later\n"), freshBook(), TODAY).book;
    expect(made.entries[0].now).toBeUndefined();
  });

  it("survives an export and a new import", () => {
    const made = importInto(file(), freshBook(), TODAY).book;
    const rows = tableRows(made, made.entries, { now: TODAY });
    expect(rows[0]).toContain("Scheduled");
    const again = importInto(readImport(writeTable(made, made.entries, { now: TODAY })), freshBook(), TODAY).book;
    expect(again.entries.map((e) => [e.note, e.now === true]).sort()).toEqual([["added now", true], ["old", false], ["planned", false]]);
  });

  it("always has the column, so every Barakah file has the same ones", () => {
    const plain = freshBook();
    expect(tableRows(plain, [], {})[0].slice(-3)).toEqual(["Scheduled", "Put in", "Updated"]);
  });
});
