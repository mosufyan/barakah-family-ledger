/** What was put into an investments wallet, in files: out, back in, undone, and in the report. Made-up figures only. */
import { describe, expect, it } from "vitest";
import { checkDailyBook } from "../lib/dailyBook.js";
import { dailySums, freshBook } from "../src/daily/book.js";
import { reportFigures, reportSheets } from "../src/daily/report.js";
import { importInto, readImport, removeImport, writeTable } from "../src/daily/table.js";

const TODAY = "2026-12-31", RATES = { INR: 90 };
const wallet = (id, kind, opening, more = {}) => ({ id, name: id, kind, icon: "chart.line.uptrend.xyaxis", color: "#5B63A8", currency: "USD", country: "US", opening, inNetWorth: true, archived: false, ...more });
const move = (id, date, amount, from, to, more = {}) => ({ id, date, amount, type: "transfer", wallet: from, to, category: "transfer", note: id, ...more });
const made = () => ({ ...freshBook(), wallets: [wallet("bank", "spending", 20000), wallet("fund", "investing", 2500, { start: 2000, cash: 2000, valuedOn: "2026-12-12" }), wallet("plan", "children", 900)],
  entries: [move("a", "2025-06-01", 1500, "bank", "fund"), move("b", "2026-02-01", 4000, "bank", "fund"), move("c", "2026-05-01", 500, "fund", "bank")] });
const file = (b, from) => writeTable(b, b.entries.filter((e) => e.date >= from), { wallets: b.wallets, now: TODAY, from, rates: RATES });
const bring = (text, b = freshBook()) => importInto(Object.assign(readImport(text), { name: "made-up.csv" }), b, TODAY, { rates: RATES });
const figures = (b, name = "fund") => { const w = b.wallets.find((x) => x.name === name); return dailySums(b, RATES, TODAY).investing().each.get(w.id); };
const WANT = { worth: 7500, putIn: 7000, gain: 500, cash: 2000, inside: 5500, updated: "2026-12-12" };

describe("what was put in, in a file", () => {
  it("is the same after coming back, for all of it and for a part", () => {
    expect(figures(made())).toMatchObject(WANT);
    for (const from of ["2020-01-01", "2026-01-01", "2026-04-01"]) {
      const back = bring(file(made(), from));
      expect(figures(back.book), from).toMatchObject(WANT);
      expect(checkDailyBook(back.book).problem).toBeUndefined();
      expect(back.book.wallets.find((w) => w.name === "plan")).not.toHaveProperty("start");
    }
  });
  it("stays as it is when older transactions come later, and undoing each import puts it back", () => {
    const first = bring(file(made(), "2026-01-01")).book;
    const all = bring(file(made(), "2020-01-01"), first);
    expect(all.added).toBe(1);
    expect(figures(all.book)).toMatchObject(WANT);
    expect(checkDailyBook(all.book).problem).toBeUndefined();
    const undone = removeImport(all.book, all.book.imports.at(-1).id);
    const book = undone.book ?? undone;
    expect(figures(book)).toMatchObject(WANT);
    expect(book.wallets.find((w) => w.name === "fund")).toMatchObject({ start: first.wallets.find((w) => w.name === "fund").start });
  });
  it("is unknown, never nothing, from a file made before the columns", () => {
    const old = file(made(), "2020-01-01").split("\r\n").map((row) => row.split(",").slice(0, -2).join(",")).join("\r\n");
    expect(old).not.toContain("Put in");
    const back = bring(old).book;
    expect(figures(back)).toMatchObject({ worth: 7500, putIn: null, gain: null });
  });
});

describe("the report", () => {
  const sheets = (b, parts) => Object.fromEntries(reportSheets(reportFigures(b, RATES, TODAY, { start: "2026-01-01", end: TODAY }), parts));
  it("gives the figures only with the wallets and net worth parts", () => {
    const none = JSON.stringify(sheets(made(), {}));
    for (const word of ["You put in", "Gain", "Invested now"]) expect(none).not.toContain(word);
    const both = sheets(made(), { wallets: true, worth: true });
    const [head, ...rows] = both.Wallets;
    expect(head.slice(4)).toEqual(["You put in, cash included", "Cash, not invested", "Invested now", "You invested", "Gain, or loss with a minus", "Gain (%)", "Updated"]);
    expect(rows.find((r) => r[0] === "fund").slice(3)).toEqual([7500, 7000, 2000, 5500, 5000, 500, 10, "2026-12-12"]);
    expect(rows.find((r) => r[0] === "plan").slice(4)).toEqual(Array(7).fill(""));
    expect(both.Summary).toContainEqual(["Investments in it, worth now", 6400]);
    expect(both.Summary).toContainEqual(["Cash, not invested", 2000]);
    expect(both.Summary).toContainEqual(["You put in, cash included", 7000]);
  });
});
