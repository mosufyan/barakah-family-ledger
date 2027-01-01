/** Every file Barakah exports from Daily must come back with nothing lost or changed. Made-up figures only. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkDailyBook } from "../lib/dailyBook.js";
import { bringYears, dataPage, readData, wholeData } from "../src/barakahData.js";
import { categoryOf, dailySums, freshBook, groupOf } from "../src/daily/book.js";
import { COLUMNS, DAILY_MOST, fileText, guard, iconFor, IMPORT_COLUMNS, importInto, importsOf, nameKey, readAmount, readDay, readImport, readTable, removeImport, SAMPLE, tableRows, unguard, writeTable, wrongFile } from "../src/daily/table.js";
import { reportFigures, reportSheets } from "../src/daily/report.js";
import { normalizeState } from "../src/model.js";
import { pageAsCsv, readWorkbook } from "../src/readWorkbook.js";
import { addToDaily } from "../src/recovery/everything.js";
import { makeWorkbook } from "../src/workbook.js";

const TODAY = "2026-12-21";
const RATES = { INR: 85, KWD: 0.3, JPY: 150 };
const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
/** The made-up book, with any category that books have come to start with since it was written down. */
const mine = () => {
  const book = JSON.parse(fixture("daily-book.json"));
  book.categories.push(...freshBook().categories.filter((c) => !categoryOf(book, c.id)));
  return book;
};
const bring = (text, book = freshBook(), more = {}) => importInto(Object.assign(readImport(text), { name: "made-up.csv" }, more), book, TODAY, { rates: RATES });
const write = (book, from = "2026-01-05", entries = book.entries) => writeTable(book, entries.filter((e) => e.date >= from), { wallets: book.wallets, now: TODAY, from, rates: RATES });
const wallet = (id, name, currency = "USD", opening = 0, more = {}) => ({ id, name, kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency, opening, inNetWorth: true, archived: false, ...more });
const spent = (id, amount, date, more = {}) => ({ id, type: "expense", amount, wallet: "a", category: "groceries", note: "", date, ...more });
/** In the wallets' own order, each named with its currency; the made-up book's second Cash is told apart by its place. */
const balances = (book) => {
  const sums = dailySums(book, RATES, TODAY).balances();
  return Object.fromEntries(book.wallets.map((w, i) => [`${w.name} ${w.currency}${w.name.startsWith("Cash") ? ` ${i}` : ""}`, Math.round((sums.get(w.id) || 0) * 1000) / 1000]));
};

/** A book without its ids: what a person would see. The second of two wallets with one name is numbered. */
const seen = (book) => {
  const names = new Map(book.wallets.map((w) => [w.id, w.id === "us3" ? "Cash (2) USD" : `${w.name} ${w.currency}`]));
  const category = (id) => `${categoryOf(book, id)?.name} in ${groupOf(book, id)?.name}`;
  return {
    wallets: book.wallets.map(({ id, name: _name, ...w }) => ({ ...w, name: names.get(id) })),
    groups: book.groups.map((g) => `${g.name} ${g.type} ${g.color}`).sort(),
    categories: book.categories.map((c) => `${category(c.id)} ${c.icon} ${c.removed === true}`).sort(),
    entries: book.entries.map((e) => [e.date, e.type, e.amount, names.get(e.wallet), names.get(e.to), e.toAmount, category(e.category), e.note, e.off === true, e.now === true]),
  };
};

describe("Daily's own export, back into Barakah", () => {
  it("is the file both apps know", () => {
    expect(`\uFEFF${write(mine())}`).toBe(fixture("daily-export.csv"));
    expect(readTable(fixture("daily-export.csv"))[0]).toEqual(COLUMNS);
    expect(IMPORT_COLUMNS.map(([name]) => name).sort()).toEqual([...COLUMNS].sort());
  });

  it("comes back whole into an empty book: wallets, looks, groups, hidden categories, notes and both amounts", () => {
    const made = bring(fixture("daily-export.csv"));
    expect(made).toMatchObject({ added: mine().entries.length, known: 0, skipped: [], shortened: 0, full: "" });
    expect(seen(made.book)).toEqual(seen(mine()));
    expect(checkDailyBook(made.book).problem).toBeUndefined();
    const was = balances(mine());
    expect(Object.values(balances(made.book))).toEqual(Object.values(was));
    const again = bring(fixture("daily-export.csv"), made.book);
    expect(again).toMatchObject({ added: 0, known: mine().entries.length, setUp: [], newCategories: [], newWallets: [] });
    expect(again.book).toEqual(made.book);
    // Out once more, it is the same file, letter for letter.
    expect(`\uFEFF${write(made.book)}`).toBe(fixture("daily-export.csv"));
  });

  it("adds nothing to the book it came from, typed twins included", () => {
    const made = bring(fixture("daily-export.csv"), mine());
    expect(made).toMatchObject({ added: 0, known: mine().entries.length, setUp: [], newWallets: [], newCategories: [] });
    expect(made.book).toEqual(mine());
  });

  it("comes back the same through an Excel file", () => {
    const rows = tableRows(mine(), mine().entries, { wallets: mine().wallets, now: TODAY, from: "2026-01-05" });
    const pages = readWorkbook(makeWorkbook([["Summary", [["a", "b"]]], ["For import", rows]]));
    const made = bring(pageAsCsv(pages.find(([name]) => name === "For import")[1]));
    expect(seen(made.book)).toEqual(seen(mine()));
  });

  it("comes back the same after a spreadsheet saved it again", () => {
    const rows = readTable(fixture("daily-export.csv"));
    const quote = (text) => (/[;"\n\t]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);
    const save = (mark, change) => rows.map((row, i) => row.map((c, at) => quote(i ? change(c, at) : c)).join(mark)).join("\r\n");
    const euro = (c, at) => ([0, 24].includes(at) ? c.replace(/^(\d+)-(\d+)-(\d+)$/, "$3.$2.$1") : [2, 8, 19, 20, 23].includes(at) ? c.replace(/\.?0+$/, "").replace(".", ",") : c);
    const us = (c, at) => ([0, 24].includes(at) ? c.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, "$2/$3/$1") : [2, 8, 19, 20, 23].includes(at) ? c.replace(/\.00$/, "") : c);
    const text = save(";", euro);
    expect(seen(bring(text).book)).toEqual(seen(mine()));
    expect(seen(bring(`sep=;\r\n${text}`).book)).toEqual(seen(mine()));
    expect(seen(bring(save("\t", us)).book)).toEqual(seen(mine()));
    const wide = Uint8Array.from([0xff, 0xfe, ...[...text].flatMap((c) => [...c].flatMap((x) => Array.from({ length: x.length }, (_, i) => x.charCodeAt(i))).flatMap((n) => [n & 255, n >> 8]))]);
    expect(seen(bring(fileText(wide)).book)).toEqual(seen(mine()));
    // Columns in another order, and in other letters.
    const turned = rows.map((row) => row.toReversed().map((c) => `"${c.replaceAll('"', '""')}"`).join(",")).join("\n").replace(/^.*\n/, (heads) => heads.toUpperCase());
    expect(seen(bring(turned).book)).toEqual(seen(mine()));
  });

  it("holds for thousands of rows, quickly", () => {
    const book = Object.assign(mine(), { entries: Array.from({ length: 6000 }, (_, i) => spent(`x${i}`, (i % 997) / 100 + 0.01, `2026-0${1 + (i % 9)}-0${1 + (i % 9)}`, { wallet: i % 2 ? "us1" : "us2", note: i % 5 ? `n${i % 50}` : "" })) });
    const text = write(book, "2026-01-01");
    const began = performance.now();
    const made = bring(text);
    expect(made).toMatchObject({ added: 6000, skipped: [] });
    expect(Object.values(balances(made.book))).toEqual(Object.values(balances(book)));
    expect(bring(text, book)).toMatchObject({ added: 0, known: 6000 });
    expect(performance.now() - began).toBeLessThan(8000);
  });

  it("keeps an Other of one's own apart from the usual Other, in use or not", () => {
    for (const used of ["other", "mine"]) {
      const book = Object.assign(freshBook(), { wallets: [wallet("a", "Bank")], entries: [spent("x", 1, "2026-02-01", { category: used })] });
      book.groups.push({ id: "g", name: "Pets", color: "#C27A2C", type: "expense" });
      book.categories.push({ id: "mine", name: "Other", group: "g", icon: "leaf.fill" });
      const made = bring(write(book));
      expect(seen(made.book)).toEqual(seen(book));
    }
  });

  it("gives an older book a newer starter category with its own icon", () => {
    const [newer, older] = [Object.assign(freshBook(), { wallets: [wallet("a", "Bank")], entries: [spent("x", 1, "2026-02-01", { category: "carcare" })] }), freshBook()];
    newer.categories.push({ id: "carcare", name: "Hobbies", group: "fun", icon: "paintpalette.fill" });
    newer.categories = newer.categories.filter((c) => c.id !== "hobby");
    older.categories = older.categories.filter((c) => c.id !== "hobby");
    const made = bring(writeTable(newer, newer.entries, { now: TODAY }), older).book;
    expect(made.categories.at(-1)).toMatchObject({ name: "Hobbies", group: "fun", icon: "paintpalette.fill" });
  });

  it("an empty book makes a file with its columns alone, and Import says there is nothing in it", () => {
    expect(readTable(writeTable(freshBook(), []))).toEqual([COLUMNS]);
    expect(() => readImport(writeTable(freshBook(), []))).toThrow(/no table of transactions/);
  });
});

describe("a file of one month", () => {
  const book = () => Object.assign(freshBook(), { wallets: [wallet("a", "Bank", "USD", 1000)], entries: [spent("x", 900, "2026-11-01"), spent("y", 10, "2026-12-05")] });

  it("brings the balance there is, and a longer file later still does", () => {
    const month = bring(write(book(), "2026-12-01"));
    expect(balances(month.book)).toEqual({ "Bank USD": 90 });
    const all = bring(write(book(), "2026-11-01"), month.book);
    expect(all).toMatchObject({ added: 1, known: 1 });
    expect(balances(all.book)).toEqual({ "Bank USD": 90 });
    expect(all.book.wallets[0].opening).toBe(1000);
    expect(checkDailyBook(all.book).book.imports).toEqual(all.book.imports);
    // Taking the older one out puts the start back.
    expect(balances(removeImport(all.book, importsOf(all.book)[0].id).book)).toEqual({ "Bank USD": 90 });
  });

  it("in the other order too, and into the book it came from", () => {
    const early = bring(write({ ...book(), entries: book().entries.slice(0, 1) }, "2026-11-01"));
    expect(balances(bring(write(book(), "2026-12-01"), early.book).book)).toEqual({ "Bank USD": 90 });
    expect(bring(write(book(), "2026-12-01"), book()).book).toEqual(book());
  });

  it("in place of an earlier import, starts wallets where the new file says", () => {
    const month = bring(write(book(), "2026-12-01"));
    const all = bring(write(book(), "2026-11-01"), month.book, { replace: true });
    expect(all).toMatchObject({ added: 1, removed: 0 });
    expect(balances(all.book)).toEqual({ "Bank USD": 90 });
    expect(bring(write(book(), "2026-11-01"), all.book, { replace: true }).book).toEqual(all.book);
  });
});

describe("transfers and wallets", () => {
  it("works out what arrived when the file does not say, and never reads dollars as rupees", () => {
    const start = Object.assign(freshBook(), { wallets: [wallet("a", "Bank", "USD", 1000), wallet("i", "India", "INR")] });
    const made = bring("Date,Type,Amount,Currency,Wallet,To wallet\n2026-12-01,Transfer,100,USD,Bank,India\n", start);
    expect(made.book.entries[0]).toMatchObject({ to: "i", toAmount: 8500 });
    const past = importInto(readImport("Date,Type,Amount,Currency,Wallet,To wallet\n2025-03-01,Transfer,100,USD,Bank,India\n"), start, TODAY, { rates: { INR: 85, months: { "2025-03": { INR: 80 } } } });
    expect(past.book.entries[0].toAmount).toBe(8000);
  });

  it("tells two wallets of one name apart by currency, with or without To currency", () => {
    const start = Object.assign(freshBook(), { wallets: [wallet("u", "Cash"), wallet("r", "Cash", "INR"), wallet("b", "Bank")] });
    const head = "Date,Type,Amount,Currency,Wallet,To wallet,To amount,To currency\n";
    const where = (line) => bring(head + line, start).book.entries.map((e) => [e.wallet, e.to, e.toAmount])[0];
    expect(where("2026-12-01,Transfer,10,USD,Bank,Cash,850,INR\n")).toEqual(["b", "r", 850]);
    expect(where("2026-12-01,Transfer,10,USD,Bank,Cash,850,\n")).toEqual(["b", "r", 850]);
    expect(where("2026-12-01,Transfer,10,USD,Bank,Cash,,\n")).toEqual(["b", "u", undefined]);
    expect(where("2026-12-01,Transfer,10,USD,Cash,Cash,850,INR\n")).toEqual(["u", "r", 850]);
    expect(where("2026-12-01,Transfer,10,USD,Cash,Cash,850,\n")).toEqual(["u", "r", 850]);
  });

  it("never changes a wallet already here, and taking the import out leaves all as it was", () => {
    const start = Object.assign(freshBook(), { wallets: [wallet("a", "Bank", "USD", 500, { kind: "savings", inNetWorth: false, color: "#C75F93" })] });
    const made = bring("Date,Type,Amount,Currency,Wallet,Category,Category group,Wallet kind,In net worth\n,Wallet,5,USD,Bank,,,spending,yes\n2026-12-01,Expense,-2,USD,Bank,Bowling,Odd things,,\n", start);
    expect(made.book.wallets).toEqual(start.wallets);
    expect(made.setUp).toEqual([]);
    expect(checkDailyBook(made.book).problem).toBeUndefined();
    const { imports, ...out } = removeImport(made.book, importsOf(made.book)[0].id).book;
    expect([out, imports]).toEqual([start, []]);
  });
});

describe("the whole-Barakah file's own Daily", () => {
  const theirs = () => Object.assign(freshBook(), { wallets: [wallet("a", "Checking", "USD", 100)], entries: [spent("iaaa-1", 10, "2026-12-01", { note: "Rent" }), spent("ibbb-1", 4, "2026-12-01", { note: "Milk" }), spent("typed1", 3, "2026-12-02", { note: "Bread", off: true })] });

  it("adds what is new, and taking out earlier imports leaves all the file has", () => {
    const here = Object.assign(theirs(), { wallets: [wallet("a", "Checking", "USD", 500, { kind: "savings" })] });
    here.entries = [...here.entries.slice(0, 2), spent("iccc-1", 9, "2026-12-01", { note: "Old import" })];
    const made = addToDaily(theirs(), here, { name: "all.xlsx", replace: true, rates: RATES });
    expect(made.book.entries.map((e) => e.note)).toEqual(["Rent", "Milk", "Bread"]);
    expect(made.book.entries[2].off).toBe(true);
    expect(made.book.wallets).toEqual(here.wallets);
    expect(addToDaily(theirs(), theirs(), { name: "all.xlsx" })).toMatchObject({ added: 0, removed: 0 });
  });

  it("keeps a true twin whose first is already here", () => {
    const file = theirs();
    file.entries.push(spent("typed2", 3, "2026-12-02", { note: "Bread", off: true }));
    expect(addToDaily(file, theirs(), { name: "all.xlsx" })).toMatchObject({ added: 1 });
  });

  it("gives back the countries' order, investments kept in Family, and an emoji at a page's edge", () => {
    const state = normalizeState({ homes: ["IN", "US", "AE"], investChosen: ["AE"] });
    const back = bringYears(normalizeState({}), readData([wholeData(state, null)]), { years: Object.keys(state.years), replace: true }).state;
    expect([back.homes, back.investChosen]).toEqual([["IN", "US", "AE"], ["AE"]]);
    for (let pad = 0; pad < 2; pad += 1) {
      const [, rows] = dataPage({ kind: "whole", ledger: { years: { 2026: { label: "x".repeat(pad) + "🌙".repeat(40_000) } } } });
      for (const [cell] of rows) expect(cell).toBe(cell.toWellFormed());
      expect(JSON.parse(rows.slice(1).map(([x]) => x).join("")).ledger.years[2026].label.length).toBe(pad + 80_000);
    }
  });
});

describe("words and figures", () => {
  it("stay safe in a spreadsheet and come back exactly", () => {
    for (const text of ["=1+1", "+ tip", "-tea", "@x", "'=x", "''-x", "＝wide", "\tx"]) {
      expect(guard(text)).toBe(`'${text}`);
      expect(unguard(guard(text))).toBe(text);
    }
    for (const text of ["-5", "-5.25", "'quote", "tea", ""]) expect([guard(text), unguard(text)]).toEqual([text, text]);
  });

  it("an entry an older Barakah file brought in with its ' is known", () => {
    const start = Object.assign(freshBook(), { wallets: [wallet("a", "Bank")], entries: [spent("iold-1", 3, "2026-12-01", { note: "'+ tip" })] });
    expect(bring("Date,Type,Amount,Currency,Category,Wallet,Note\n2026-12-01,Expense,-3.00,USD,Groceries,Bank,'+ tip\n", start)).toMatchObject({ added: 0, known: 1 });
  });

  it("reads decimals the way the rest of the file writes them", () => {
    expect([readAmount("12,500"), readAmount("12,500", ","), readAmount("1.234", ","), readAmount("1.234")]).toEqual([12500, 12.5, 1234, 1.234]);
    const dinars = (rows) => bring(`Date;Type;Amount;Currency;Wallet\n${rows}`).book.entries.map((e) => e.amount);
    expect(dinars("2026-01-01;Expense;-12,500;KWD;Dinars\n")).toEqual([12.5]);
    expect(dinars("2026-01-01;Expense;-12.500;KWD;Dinars\n")).toEqual([12.5]);
    expect(bring('Date,Amount\n2026-01-01,"-1,234"\n2026-01-01,"-1,234.50"\n').book.entries.map((e) => e.amount)).toEqual([1234, 1234.5]);
  });

  it("reads Excel's own dates, and 15-Mar-26", () => {
    expect([readDay("46096", false), readDay("46096.5", false), readDay("15-Mar-26", false), readDay("15-Mar-2026", false), readDay("123", false)]).toEqual(["2026-03-15", "2026-03-15", "2026-03-15", "2026-03-15", null]);
  });

  it("keeps three decimals in the Excel report", () => {
    const book = Object.assign(freshBook(), { wallets: [wallet("a", "Dinars", "KWD", 1.235)], entries: [spent("x", 1.235, "2026-12-01")] });
    book.settings.currency = "KWD";
    const sheets = Object.fromEntries(reportSheets(reportFigures(book, RATES, TODAY, { start: "2026-12-01", end: "2026-12-31" }), { wallets: true }));
    expect(sheets.Wallets[1].at(-1)).toBe(0);
    expect(sheets.Summary[2][1]).toBe(1.235);
    expect(sheets.Transactions[1].at(-2)).toBe(-1.235);
  });

  it("puts an expense in an expense category, whatever its name", () => {
    const { book } = bring("Date,Type,Amount,Category\n2026-12-01,Expense,3,Cashback\n2026-12-01,Expense,4,Refund\n2026-12-01,Income,5,Other\n2026-12-01,Income,6,Refund\n");
    expect(book.entries.map((e) => groupOf(book, e.category).type)).toEqual(["expense", "expense", "income", "income"]);
    expect(book.entries[3].category).toBe("refund");
  });

  it("gives icons by whole words, and knows one from many", () => {
    expect(["Business", "Cable TV", "Shared expenses", "Workout", "Rental car", "Party", "Bus", "Buses", "Movies", "Haircuts", "Rent"].map(iconFor))
      .toEqual(["briefcase.fill", "tv.fill", "tag.fill", "dumbbell.fill", "car.fill", "tag.fill", "tram.fill", "tram.fill", "popcorn.fill", "scissors", "house.fill"]);
    for (const [one, many] of [["Movie", "Movies"], ["Tax", "Taxes"], ["Bus", "Buses"], ["Utility", "Utilities"], ["Dish", "Dishes"]]) expect(nameKey(many)).toBe(nameKey(one));
  });
});

describe("what goes wrong is said, with the row, the column and how to fix it", () => {
  const reasons = (text) => bring(text).skipped;
  it("for a day, an amount, a currency, a transfer and a wallet", () => {
    expect(reasons("Date,Type,Amount,Currency,Wallet,To wallet,To amount\n31/31/2026,Expense,1,USD,A,,\n\n2026-01-01,Expense,1e5,USD,A,,\n2026-01-01,Expense,,USD,A,,\n2026-01-01,Expense,1,XYZ,A,,\n2026-01-01,Transfer,1,USD,A,,\n2026-01-01,Transfer,1,USD,A,B,abc\n,Wallet,1,USD,,,\n2026-01-01,Expense,1,USD,A,,\n")).toEqual([
      { row: 2, reason: 'Date: "31/31/2026" is not a day Barakah can read. Write it like 2026-03-15.' },
      { row: 4, reason: 'Amount: "1e5" is not an amount. Write a plain number, like 42.50.' },
      { row: 5, reason: "Amount is empty. Write a plain number, like 42.50." },
      { row: 6, reason: 'Currency: "XYZ" is not one Barakah knows. Use three letters, like USD or INR.' },
      { row: 7, reason: "To wallet is empty, and no other row shows where this transfer arrived. Name the wallet it went to." },
      { row: 8, reason: 'To amount: "abc" is not an amount. Write a plain number, like 42.50, or leave it empty.' },
      { row: 9, reason: "Wallet is empty. Give this wallet a name." },
    ]);
  });

  it("for a PDF, a photo, an old Excel file, a backup and a year's CSV", () => {
    const bytes = (...list) => Uint8Array.from(list);
    expect(wrongFile(new TextEncoder().encode("%PDF-1.7"))).toMatch(/reading and printing only/);
    expect(wrongFile(bytes(0x89, 0x50, 0x4e, 0x47))).toMatch(/photo/);
    expect(wrongFile(bytes(0xd0, 0xcf, 0x11, 0xe0))).toMatch(/locked or very old Excel/);
    expect(wrongFile(new TextEncoder().encode("Date,Amount"))).toBe("");
    expect(() => readImport('{"ledger":{},"daily":1}')).toThrow(/backup/);
    expect(() => readImport("\uFEFF# Summary\nMetric,Value\nIncome,5\n")).toThrow(/whole year/);
  });

  it("for more than Daily can hold", () => {
    const start = Object.assign(freshBook(), { wallets: [wallet("a", "Bank")], entries: Array.from({ length: DAILY_MOST.entries }, (_, i) => spent(`e${i}`, 1, "2026-01-01")) });
    expect(bring("Date,Amount,Note\n2026-12-01,-1,one more\n", start).full).toBe("Daily holds up to 20,000 transactions, and this would make 20,001. Export a shorter time, or take rows out of the file.");
    expect(checkDailyBook({ ...start, entries: [...start.entries, spent("z", 1, "2026-01-01")] }).problem).toBeTruthy();
  });
});

describe("the sample file", () => {
  it("imports as it is, with every row and the balances it says", () => {
    const made = bring(SAMPLE);
    expect(made).toMatchObject({ added: 6, skipped: [], setUp: ["Sample checking", "Sample savings", "Sample India"], newCategories: [] });
    expect(balances(made.book)).toEqual({ "Sample checking USD": 3309.5, "Sample savings USD": 750, "Sample India INR": 8300 });
    expect(checkDailyBook(made.book).problem).toBeUndefined();
    expect(readTable(SAMPLE).filter((row) => row.length > 1).every((row) => row.length === COLUMNS.length)).toBe(true);
  });
});
