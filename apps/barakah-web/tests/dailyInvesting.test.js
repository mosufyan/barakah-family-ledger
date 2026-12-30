import { describe, expect, it } from "vitest";
import { checkDailyBook } from "../lib/dailyBook.js";
import { dailySums, freshBook, KINDS } from "../src/daily/book.js";
import { importInto, readImport } from "../src/daily/table.js";

// An Investments wallet: its own kind next to Spending, Savings and Debt.
const TODAY = "2026-12-21";
const wallet = (id, kind, opening = 0) => ({ id, name: id, kind, icon: "creditcard.fill", color: "#3D7A9A", currency: "USD", country: "US", opening, inNetWorth: true, archived: false });
const book = () => {
  const made = freshBook();
  made.wallets.push(wallet("bank", "spending", 1000), wallet("nest", "savings"), wallet("fund", "investing"));
  const move = (id, from, to, amount) => made.entries.push({ id, type: "transfer", amount, wallet: from, to, category: "invest", note: id, date: "2026-12-10" });
  move("invested", "bank", "fund", 300);
  move("saved", "bank", "nest", 100);
  move("moved-over", "nest", "fund", 50);
  return made;
};

describe("an Investments wallet", () => {
  it("reads Investments, and is stored under the same word as before", () => {
    expect(KINDS.investing).toBe("Investments");
  });

  it("is a kind of its own, listed after Savings", () => {
    expect(Object.keys(KINDS)).toEqual(["spending", "cash", "savings", "investing", "retirement", "children", "debt", "other"]);
    expect(checkDailyBook(book()).problem).toBeUndefined();
  });

  it("has its own total, and counts in net worth", () => {
    const sums = dailySums(book(), {}, TODAY);
    expect([sums.netWorth("spending"), sums.netWorth("savings"), sums.netWorth("investing"), sums.netWorth()]).toEqual([600, 50, 350, 1000]);
  });

  it("counts money put into it as savings; moving savings into it changes nothing", () => {
    const sums = dailySums(book(), {}, TODAY);
    const by = (id) => sums.saved(book().entries.find((e) => e.id === id));
    expect([by("invested"), by("saved"), by("moved-over")]).toEqual([300, 100, 0]);
  });

  it("comes in from a file that says so", () => {
    const made = importInto(readImport("Type,Amount,Wallet,Wallet kind\nWallet,500,Brokerage,investing\n"), freshBook(), TODAY).book;
    expect(made.wallets.find((w) => w.name === "Brokerage").kind).toBe("investing");
  });
});
