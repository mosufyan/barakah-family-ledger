import { describe, expect, it } from "vitest";
import { freshBook } from "../src/daily/book.js";
import { importInto, readImport } from "../src/daily/table.js";

const bring = (text) => {
  const made = importInto(readImport(text), freshBook());
  return { lines: made.book.entries.map((e) => [e.type, e.amount, e.note]), skipped: made.skipped.length };
};

describe("a bank's file with money out and money in in columns of their own", () => {
  it.each([
    ["Credit Amount", "Debit Amount", true], ["Debit Amount", "Credit Amount", false], ["Withdrawals", "Deposits", false],
    ["Paid out", "Paid in", false], ["Money In", "Money Out", true], ["Withdrawal Amt.", "Deposit Amt.", false],
  ])("reads %s and %s, whichever comes first", (a, b, inFirst) => {
    const row = (out, into) => (inFirst ? `${into},${out}` : `${out},${into}`);
    expect(bring(`Date,Description,${a},${b},Balance\n2026-03-01,Pay,${row("", "100.00")},900.00\n2026-03-02,Shop,${row("20.50", "0.00")},879.50\n`))
      .toEqual({ lines: [["income", 100, "Pay"], ["expense", 20.5, "Shop"]], skipped: 0 });
  });
  it("takes a minus, brackets, a sign and grouped numbers as the same amount", () => {
    expect(bring('Date,Note,Debit,Credit\n2026-03-01,a,-12.00,\n2026-03-02,b,(7.00),\n2026-03-03,c,$5.00,\n2026-03-04,d,,"1,20,000.00"\n').lines)
      .toEqual([["expense", 12, "a"], ["expense", 7, "b"], ["expense", 5, "c"], ["income", 120000, "d"]]);
  });
  it("leaves out a line with both or neither, and says so", () => {
    expect(bring("Date,Note,Debit,Credit\n2026-03-01,a,5,6\n2026-03-02,b,,\n2026-03-03,c,4,\n")).toEqual({ lines: [["expense", 4, "c"]], skipped: 2 });
  });
  it("never takes one side, or the balance, for the amount by itself", () => {
    expect(readImport("Date,Note,Credit Amount\n2026-03-01,a,5\n").columns.amount).toBeUndefined();
    expect(readImport("Date,Note,Total balance\n2026-03-01,a,5\n").columns.amount).toBeUndefined();
  });
  it("leaves other files as they are", () => {
    const file = readImport("Date,Amount,Debit,Credit\n2026-03-01,-5,5,\n");
    expect([file.heads, file.rows[0]]).toEqual([["Date", "Amount", "Debit", "Credit"], ["2026-03-01", "-5", "5", ""]]);
    expect(readImport("Date,Sum,Debit card,Credit card\n2026-03-01,-5,Visa Blue,\n").heads).toEqual(["Date", "Sum", "Debit card", "Credit card"]);
  });
});
