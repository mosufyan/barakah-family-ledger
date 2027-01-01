import { describe, expect, it } from "vitest";
import { checkDailyBook } from "../lib/dailyBook.js";
import { freshBook, walletOf } from "../src/daily/book.js";
import { fileText, importInto, importsOf, plainDigits, readAmount, readDay, readImport, removeImport, writeTable } from "../src/daily/table.js";

/** Made-up files, as a bank, a spreadsheet or another app would write them. */
const file = (text, name = "made-up.csv") => Object.assign(readImport(text), { name });
const bring = (text, book = freshBook(), name) => importInto(file(text, name), book);
const added = (made) => made.book.entries.filter((e) => e.imp);
const cents = (n) => Math.round(n * 100);

describe("an amount is read only when it is plainly one amount", () => {
  it("reads the ways money is written", () => {
    for (const [text, value] of [
      ["42.50", 42.5], ["$1,234.50", 1234.5], ["-1.234,50", -1234.5], ["(12.00)", -12], ["₹1,20,000", 120000], ["1,20,000.50", 120000.5],
      ["12,34,567", 1234567], ["1.234.567", 1234567], ["1 234,50 kr", 1234.5], ["1'234.50", 1234.5], ["USD 5", 5], ["5 USD", 5], ["Rs.500", 500],
      ["12-", -12], ["−7", -7], [".5", 0.5], ["5.", 5], ["1,2", 1.2], ["1,234", 1234], ["+5", 5], ["0", 0], ["50%", 50],
    ]) expect(readAmount(text), text).toBe(value);
  });

  it("refuses what is not an amount, instead of guessing a wrong one", () => {
    // Each of these used to become money: 1e12 was 112, 1.2.3 was 123 and a date was minus twenty million.
    for (const text of ["1e12", "1E5", "1e400", "1.2.3", "12abc34", "0x10", "1/2", "2026-01-05", "1,234,56", "1.234.56", "1,2,3", "..", "", "abc", "Infinity", "NaN", "-", "1.2,3.4"]) {
      expect(readAmount(text), text).toBeNull();
    }
  });

  it("reads digits of other scripts as the same numbers", () => {
    expect(plainDigits("١٢٣٫٤٥ ३ ３")).toBe("123.45 3 3");
    expect(readAmount("١٬٢٣٤٫٥٠")).toBe(1234.5);
    expect(readAmount("१२३.५०")).toBe(123.5);
    expect(readAmount("１２３")).toBe(123);
    expect(readDay("२०२६-०३-१५", false)).toBe("2026-03-15");
  });

  it("leaves out a row whose amount is too large, not a number, or missing, and says which line", () => {
    const made = bring("Date,Amount,Note\n2026-01-05,1e12,a\n2026-01-06,1.2.3,b\n2026-01-07,9999999999999,c\n2026-01-08,,d\n2026-01-09,-7.25,e\n2026-01-10,1000000000000,f\n");
    expect(made.added).toBe(2);
    expect(made.skipped).toEqual([2, 3, 4, 5].map((row, i) => ({ row, reason: `${["Amount: \"1e12\" is not an amount", "Amount: \"1.2.3\" is not an amount", "Amount: \"9999999999999\" is not an amount", "Amount is empty"][i]}. Write a plain number, like 42.50.` })));
    expect(added(made).map((e) => [e.type, e.amount])).toEqual([["expense", 7.25], ["income", 1e12]]);
    expect(checkDailyBook(made.book).problem).toBeUndefined();
  });
});

describe("a date is read only when it is a real day", () => {
  it("reads the three ways the page names, and a few more", () => {
    expect(readDay("2026-03-15", false)).toBe("2026-03-15");
    expect(readDay("15/03/2026", true)).toBe("2026-03-15");
    expect(readDay("3/15/2026", false)).toBe("2026-03-15");
    expect(readDay("15.03.26", true)).toBe("2026-03-15");
    expect(readDay("2026-03-15T10:22:00Z", false)).toBe("2026-03-15");
    expect(readDay("March 15, 2026", false)).toBe("2026-03-15");
    expect(readDay("15 Mar 2026", false)).toBe("2026-03-15");
  });

  it("refuses days that do not exist and years no one means", () => {
    for (const text of ["2026-02-30", "2025-02-29", "31/04/2026", "13/13/2026", "2026-13-01", "0000-00-00", "1899-12-31", "2201-01-01", "20260315", "Mar 2026", "yesterday", ""]) {
      expect(readDay(text, false), text).toBeNull();
      expect(readDay(text, true), text).toBeNull();
    }
    expect(readDay("2024-02-29", false)).toBe("2024-02-29");
  });

  it("knows day-first from the file, asks when it cannot tell, and leaves out bad days", () => {
    expect(file("Date,Amount\n25/03/2026,1\n02/03/2026,2\n")).toMatchObject({ dayFirst: true, dayUnsure: false });
    expect(file("Date,Amount\n03/04/2026,1\n")).toMatchObject({ dayFirst: false, dayUnsure: true });
    const made = bring("Date,Amount\n25/03/2026,-1\n31/02/2026,-2\nsoon,-3\n");
    expect(added(made).map((e) => e.date)).toEqual(["2026-03-25"]);
    expect(made.skipped).toEqual(["31/02/2026", "soon"].map((day, i) => ({ row: i + 3, reason: `Date: "${day}" is not a day Barakah can read. Write it like 2026-03-15.` })));
  });
});

describe("the file itself", () => {
  it("takes the sample the page offers, and every column name the page lists", () => {
    const sample = "Date,Type,Amount,Currency,Category,Wallet,To wallet,Note\n2026-03-01,Income,5000,USD,Salary,Checking,,March pay\n2026-03-02,Expense,42.50,USD,Groceries,Checking,,Weekly shop\n2026-03-05,Transfer,500,USD,Transfer,Checking,Savings,To savings\n";
    const made = bring(sample);
    expect(made).toMatchObject({ added: 3, skipped: [] });
    expect(added(made).map((e) => [e.type, e.amount, e.note])).toEqual([["income", 5000, "March pay"], ["expense", 42.5, "Weekly shop"], ["transfer", 500, "To savings"]]);
    const names = (e) => [walletOf(made.book, e.wallet).name, walletOf(made.book, e.to)?.name];
    expect(names(added(made)[2])).toEqual(["Checking", "Savings"]);
    expect(checkDailyBook(made.book).problem).toBeUndefined();
  });

  it("matches other apps' column names, in any order, case or with underscores", () => {
    for (const head of ["Transaction Date,Value,Kind,Subcategory,Account,Description", "DAY;SUM;TYPE;CATEGORY NAME;FROM ACCOUNT;MEMO", "date\tprice\ttransaction_type\tcategory\twallet_name\tcomment"]) {
      const mark = [",", ";", "\t"].find((c) => head.includes(c));
      const made = bring(`${head}\n${["2026-03-02", "42.50", "Expense", "Books", "Card", "Atlas"].join(mark)}\n`);
      expect(added(made), head).toHaveLength(1);
      expect(added(made)[0]).toMatchObject({ type: "expense", amount: 42.5, note: "Atlas", date: "2026-03-02" });
      expect(made.newWallets).toEqual(["Card"]);
      expect(made.newCategories).toEqual(["Books"]);
    }
  });

  it("adds nothing from names it does not know until the columns are chosen by hand", () => {
    const wrong = file("Quando,Quanto,Cosa\n2026-03-02,-42.50,Libri\n");
    expect(wrong.columns).toEqual({});
    expect(importInto(wrong, freshBook())).toMatchObject({ added: 0, skipped: [{ row: 2, reason: "No Date column is chosen. Choose it under Columns." }] });
    Object.assign(wrong.columns, { date: 0, amount: 1, note: 2 });
    expect(added(importInto(wrong, freshBook()))[0]).toMatchObject({ amount: 42.5, note: "Libri" });
  });

  it("says so for a file with no table: empty, one column, names only, or not text at all", () => {
    const png = String.fromCharCode(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82);
    for (const text of ["", "\n\n", "just words", "Date,Amount\n", "one\ntwo\nthree\n", png, "%PDF-1.7 made up"]) {
      expect(() => readImport(text), JSON.stringify(text)).toThrow(/no table of transactions/);
    }
  });

  it("keeps quotes, commas and line breaks that are inside a field", () => {
    const made = bring('Date,Amount,Note,Wallet\n2026-01-05,-7,"Paint, brushes","Joint ""A"" card"\n2026-01-06,-8,"two\nlines",Plain\r\n2026-01-07,-9,say "hi",Plain\n');
    expect(added(made).map((e) => [e.note, walletOf(made.book, e.wallet).name])).toEqual([["Paint, brushes", 'Joint "A" card'], ["two\nlines", "Plain"], ['say "hi"', "Plain"]]);
    expect(checkDailyBook(made.book).problem).toBeUndefined();
  });

  it("reads UTF-8 with its mark, UTF-16 with or without one, and old Windows letters", () => {
    const text = "Date,Amount,Note\n2026-01-05,-7,Café ₹\n";
    const wide = (littleEnd, mark) => {
      const bytes = [];
      for (const c of (mark ? "\uFEFF" : "") + text) {
        const code = c.charCodeAt(0);
        bytes.push(...(littleEnd ? [code & 255, code >> 8] : [code >> 8, code & 255]));
      }
      return Uint8Array.from(bytes);
    };
    const utf8 = new TextEncoder().encode(`\uFEFF${text}`);
    for (const bytes of [utf8, wide(true, true), wide(false, true), wide(true, false), wide(false, false)]) {
      expect(added(bring(fileText(bytes)))[0]).toMatchObject({ amount: 7, note: "Café ₹" });
    }
    const windows = Uint8Array.from([...new TextEncoder().encode("Date,Amount,Note\n2026-01-05,-7,Caf"), 0xe9, 0x0a]);
    expect(added(bring(fileText(windows)))[0].note).toBe("Café");
  });
});

describe("text from a file can never run", () => {
  const nasty = ['=HYPERLINK("http://evil.test","x")', "+cmd|' /C calc'!A0", "@SUM(1+1)", "-2+3", "=1+1", "<script>alert(1)</script>", '<img src=x onerror="alert(1)">'];
  it("is kept as the words it is, and a later CSV export does not start any cell like a formula", () => {
    const quote = (text) => `"${text.replaceAll('"', '""')}"`;
    const made = bring(`Date,Amount,Note,Category,Wallet\n${nasty.map((text, i) => `2026-01-${String(i + 1).padStart(2, "0")},-5,${quote(text)},${quote(text)},${quote(text)}`).join("\n")}\n`);
    expect(added(made).map((e) => e.note)).toEqual(nasty);
    expect(checkDailyBook(made.book).problem).toBeUndefined();
    const out = writeTable(made.book, added(made), { wallets: made.book.wallets });
    const cells = file(out).rows.flat();
    // Only an amount Barakah wrote itself may start with a minus.
    for (const cell of cells) if (/^[=+@\t\r-]/.test(cell)) expect(cell).toMatch(/^-\d+(\.\d+)?$/);
    for (const text of nasty.slice(0, 5)) expect(cells).toContain(`'${text}`);
  });
});

describe("totals after an import are the file's own sums", () => {
  /** A made-up file of `count` rows over three wallets, with what each wallet must hold afterwards, in cents. */
  const makeFile = (count) => {
    const sums = { Checking: 0, Card: 0, Savings: 0 };
    const lines = ["Date,Type,Amount,Currency,Category,Wallet,To wallet,Note"];
    for (let i = 0; i < count; i++) {
      const amount = ((i * 7919) % 99_999) + 1;
      const day = `2026-${String(1 + (i % 12)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}`;
      const money = (amount / 100).toFixed(2);
      if (i % 10 === 0) {
        lines.push(`${day},Income,${money},USD,Salary,Checking,,pay ${i}`);
        sums.Checking += amount;
      } else if (i % 10 === 1) {
        lines.push(`${day},Transfer,${money},USD,,Checking,Savings,move ${i}`);
        sums.Checking -= amount;
        sums.Savings += amount;
      } else {
        const wallet = i % 2 ? "Card" : "Checking";
        lines.push(`${day},Expense,-${money},USD,Kind ${i % 40},${wallet},,shop ${i}`);
        sums[wallet] -= amount;
      }
    }
    return { text: `${lines.join("\n")}\n`, sums };
  };
  const balances = (book) => Object.fromEntries(book.wallets.map((w) => [w.name, cents(book.entries.reduce((sum, e) => sum + (e.type === "income" && e.wallet === w.id ? e.amount : 0) - (e.type !== "income" && e.wallet === w.id ? e.amount : 0) + (e.type === "transfer" && e.to === w.id ? e.toAmount ?? e.amount : 0), w.opening))]));

  it("for a small file, to the cent, and a second import of the same file adds nothing", () => {
    const { text, sums } = makeFile(60);
    const start = freshBook();
    const made = bring(text, start);
    expect(made).toMatchObject({ added: 60, known: 0, skipped: [] });
    expect(balances(made.book)).toMatchObject(sums);
    const again = bring(text, made.book);
    expect(again).toMatchObject({ added: 0, known: 60 });
    expect(again.book).toEqual(made.book);
  });

  it("counts two rows that are exactly the same as two transactions, once", () => {
    const text = "Date,Amount,Note\n2026-01-05,-7,Coffee\n2026-01-05,-7,Coffee\n2026-01-05,-7,Coffee\n";
    const made = bring(text);
    expect(made.added).toBe(3);
    expect(bring(text, made.book)).toMatchObject({ added: 0, known: 3 });
  });

  it.skipIf(process.env.COVERAGE)("for 5,000 rows, quickly, in a book the server accepts", () => {
    const { text, sums } = makeFile(5000);
    const began = performance.now();
    const made = bring(text);
    const took = performance.now() - began;
    expect(made).toMatchObject({ added: 5000, skipped: [] });
    expect(balances(made.book)).toMatchObject(sums);
    expect(checkDailyBook(made.book).problem).toBeUndefined();
    // Far under a second on a quiet machine; the page counts the file again on every choice.
    expect(took).toBeLessThan(5000);
  });

  it("removing the import takes out exactly its rows and leaves the book as it was", () => {
    const start = bring("Date,Amount,Wallet,Category,Note\n2026-01-02,-3,Card,Snacks,typed before\n", freshBook(), "first.csv").book;
    start.entries.push({ id: "typed", type: "expense", amount: 11, wallet: start.wallets.at(-1).id, category: start.categories.at(-1).id, note: "by hand", date: "2026-01-03" });
    const { text } = makeFile(300);
    const made = bring(text, start, "second.csv");
    expect(made.added).toBe(300);
    const record = importsOf(made.book)[0];
    expect(record).toMatchObject({ name: "second.csv", left: 300 });
    const out = removeImport(made.book, record.id);
    expect(out.removed).toBe(300);
    expect(out.book).toEqual(start);
    expect(balances(out.book)).toEqual(balances(start));
  });
});

describe("amounts the way banks write them", () => {
  it.each([
    ["500/-", 500], ["1,20,000/-", 120000], ["500,-", 500], ["12.50 (pending)", 12.5], ["(12.50)", -12.5], ["–12.50", -12.5], ["12.50-", -12.5],
    ["50,000.00 CR", 50000], ["1,200.00 DR", -1200], ["1,200.00Dr.", -1200], ["Rs. 1,200", 1200], ["Rs.500.50", 500.5],
    ["1 234,50 kr", 1234.5], ["12 345 678", 12345678], ["12 34 567", 1234567], ["12.50 2", null], ["1 2", null],
  ])("%s", (text, amount) => expect(readAmount(text)).toBe(amount));

  it("takes CR as money in and DR as money out when there is no Type column", () => {
    const made = bring("Date,Amount,Note\n2026-01-05,\"50,000.00 CR\",salary\n2026-01-06,\"1,200.00 DR\",power\n");
    expect(added(made).map((e) => [e.type, e.amount])).toEqual([["income", 50000], ["expense", 1200]]);
    const only = bring("Date,Amount,Note\n2026-01-05,\"50,000.00 CR\",salary\n");
    expect(added(only).map((e) => e.type)).toEqual(["income"]);
  });

  it("does not turn plain spending into income because one amount ends in /-", () => {
    const made = bring("Date,Amount,Note\n2026-01-05,500/-,a\n2026-01-06,700,b\n");
    expect(added(made).map((e) => e.type)).toEqual(["expense", "expense"]);
  });
});
