import { describe, expect, it } from "vitest";
import { checkDailyBook } from "../lib/dailyBook.js";
import { countWords, freshBook, NOTE_MOST } from "../src/daily/book.js";
import { BEFORE, importInto, importsOf, readImport, removeImport, tableRows, wasImported, writeTable } from "../src/daily/table.js";

const full = () => readImport(`Date,Type,Amount,Currency,Wallet,To wallet,Note,Wallet kind,In net worth,Archived
,Wallet,100,USD,Bank,,,spending,yes,no
,Wallet,,USD,Nest,,,savings,no,yes
2026-01-05,Expense,-7,USD,Bank,,Old,,,
2026-01-06,Transfer,-20,USD,Bank,Nest,Lost,,,
`);
const before = () => {
  const { book } = importInto(readImport("Date,Amount,Note\n2026-01-05,-7,Old\n2026-01-06,0,Lost\n"), freshBook());
  book.entries.push({ ...book.entries[0], id: "typed", amount: 3 });
  return book;
};

describe("a file that describes its wallets", () => {
  it("sets each wallet's balance, kind, net worth and archive", () => {
    const made = importInto(full(), freshBook());
    const wallet = (name) => made.book.wallets.find((w) => w.name === name);
    expect(wallet("Bank")).toMatchObject({ opening: 100, kind: "spending", inNetWorth: true, archived: false });
    expect(wallet("Nest")).toMatchObject({ opening: 0, kind: "savings", inNetWorth: false, archived: true });
    expect(made).toMatchObject({ added: 2, setUp: ["Bank", "Nest"], skipped: [] });
    expect(checkDailyBook(made.book).problem).toBeUndefined();
  });

  it("keeps each wallet's colour, icon and place in the list, and ignores ones it does not know", () => {
    const made = importInto(readImport(`Type,Amount,Wallet,Colour,Icon
Wallet,0,Zeta,#ff7178,gift.fill
Wallet,0,Alpha,#3CCDDF,building.columns.fill
Wallet,0,Odd,red,rocket.fill
`), freshBook());
    const [zeta, alpha, odd] = ["Zeta", "Alpha", "Odd"].map((name) => made.book.wallets.find((w) => w.name === name));
    expect(made.book.wallets.map((w) => w.name).slice(-3)).toEqual(["Zeta", "Alpha", "Odd"]);
    expect([zeta.color, zeta.icon, alpha.color, alpha.icon]).toEqual(["#FF7178", "gift.fill", "#3CCDDF", "building.columns.fill"]);
    expect([odd.color, odd.icon]).toEqual(["#3D7A9A", "creditcard.fill"]);
    expect(checkDailyBook(made.book).problem).toBeUndefined();
  });

  it("takes the place of an earlier import only when asked, and keeps typed entries", () => {
    const start = before();
    expect(importInto(full(), start).book.entries).toHaveLength(5);
    const file = Object.assign(full(), { replace: true });
    const made = importInto(file, start);
    expect(made).toMatchObject({ added: 2, removed: 2 });
    expect(made.book.entries.filter((e) => !wasImported(e)).map((e) => e.id)).toEqual(["typed"]);
    const again = importInto(file, made.book);
    expect(again).toMatchObject({ added: 0, removed: 0 });
    expect(again.book).toEqual(made.book);
  });
});

describe("earlier imports", () => {
  const file = (name, text) => Object.assign(readImport(text), { name });
  it("lists each import and takes one out without touching the rest", () => {
    let book = freshBook();
    book = importInto(file("bank.csv", "Date,Amount,Wallet,Category,Note\n2026-01-05,-7,Card A,Snacks,one\n2026-01-06,-8,Card A,Snacks,two\n"), book).book;
    book = importInto(file("other.csv", "Date,Amount,Wallet,Note\n2026-02-01,-3,Card B,three\n"), book).book;
    book.entries.push({ ...book.entries[0], id: "typed", note: "typed", imp: undefined });
    const list = importsOf(book);
    expect(list.map((x) => [x.name, x.left])).toEqual([["other.csv", 1], ["bank.csv", 2]]);
    const out = removeImport(book, list[1].id);
    expect(out.removed).toBe(2);
    expect(out.book.entries.map((x) => x.note).sort()).toEqual(["three", "typed"]);
    expect(out.book.wallets.some((w) => w.name === "Card A"), "still used by the typed one").toBe(true);
    expect(out.book.categories.some((c) => c.name === "Snacks")).toBe(true);
    expect(importsOf(out.book).map((x) => x.name)).toEqual(["other.csv"]);
    const both = removeImport(removeImport(out.book, importsOf(out.book)[0].id).book, "x").book;
    expect(both.wallets.some((w) => w.name === "Card B"), "a wallet only that import used goes").toBe(false);
    expect(checkDailyBook(out.book).problem).toBeUndefined();
  });

  it("keeps imports from before the list together, and a re-import does not add them twice", () => {
    const old = importInto(file("old.csv", "Date,Amount,Note\n2026-01-05,-7,Old\n"), freshBook()).book;
    old.entries.forEach((x) => delete x.imp);
    delete old.imports;
    expect(importsOf(old).map((x) => [x.id, x.left])).toEqual([[BEFORE, 1]]);
    expect(removeImport(old, BEFORE).book.entries).toHaveLength(0);
    const again = importInto(file("old.csv", "Date,Amount,Note\n2026-01-05,-7,Old\n"), old);
    expect(again.added).toBe(0);
    expect(again.book.imports ?? []).toHaveLength(0);
  });
});

describe("a Daily export with its wallets", () => {
  it("comes back the same: wallets in order with their looks, and transfers between currencies", () => {
    const made = importInto(readImport(`Type,Amount,Currency,Wallet,Wallet kind,In net worth,Colour,Icon,Country
Wallet,100,USD,Zeta,spending,yes,#FF7178,gift.fill,US
Wallet,5000,INR,Alpha,savings,no,#3CCDDF,building.columns.fill,IN
`), freshBook()).book;
    const [zeta, alpha] = ["Zeta", "Alpha"].map((n) => made.wallets.find((w) => w.name === n));
    made.entries.push({ id: "t1", type: "transfer", amount: 10, toAmount: 850, wallet: zeta.id, to: alpha.id, category: made.settings.transferCategory, note: "=send home", date: "2026-03-01" });
    made.entries.push({ id: "t2", type: "expense", amount: 4.5, wallet: zeta.id, category: made.settings.expenseCategory, note: "-tea", date: "2026-03-02" });
    const text = writeTable(made, made.entries, { wallets: made.wallets });
    expect(text).toContain("'=send home");
    expect(text).toContain("'-tea");
    const back = importInto(readImport(text), freshBook()).book;
    const names = (b) => b.wallets.filter((w) => ["Zeta", "Alpha"].includes(w.name)).map((w) => [w.name, w.kind, w.inNetWorth, w.color, w.icon, w.country, w.opening, w.currency]);
    expect(names(back)).toEqual(names(made));
    const transfer = back.entries.find((x) => x.type === "transfer");
    expect([transfer.amount, transfer.toAmount]).toEqual([10, 850]);
    expect(back.entries.find((x) => x.type === "expense").amount).toBe(4.5);
    expect(tableRows(made, [], { wallets: made.wallets }).slice(1).map((r) => r[6])).toEqual(made.wallets.map((w) => w.name));
  });
});

describe("a note too long to keep", () => {
  it("is shortened to 200 characters, and counted so the person is told before importing", () => {
    const long = "n".repeat(260);
    const made = importInto(readImport(`Date,Amount,Note\n2026-01-05,-7,${long}\n2026-01-06,-3,Short\n2026-01-07,-4,${"m".repeat(200)}\n`), freshBook());
    expect(made.added).toBe(3);
    expect(made.shortened).toBe(1);
    expect(made.book.entries.map((x) => x.note.length).sort((a, b) => a - b)).toEqual([5, 200, 200]);
    expect(checkDailyBook(made.book).problem).toBeUndefined();
    expect(importInto(full(), freshBook()).shortened).toBe(0);
  });
});

describe("the words beside a note as it fills up", () => {
  it("say nothing until the last 20 characters, then count down, then say it is full", () => {
    expect(NOTE_MOST).toBe(200);
    expect([0, 100, 179].map((n) => countWords(n))).toEqual(["", "", ""]);
    expect(countWords(180)).toBe("20 characters left");
    expect(countWords(199)).toBe("1 character left");
    expect(countWords(200)).toBe("200 of 200 characters. A note can't be longer.");
    expect(countWords(200, 200, true)).toBe("Only the first 200 characters fit. The rest was left out.");
  });

  it("keeps to the server's own limit: one character more is refused there", () => {
    const made = importInto(readImport(`Date,Amount,Note\n2026-01-05,-7,${"n".repeat(NOTE_MOST)}\n`), freshBook());
    expect(checkDailyBook(made.book).problem).toBeUndefined();
    made.book.entries[0].note += "x";
    expect(checkDailyBook(made.book).problem).toBeTruthy();
  });
});
