import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { freshBook } from "../src/daily/book.js";
import { addDays, addMonths, makeDay, monthLength } from "../src/daily/day.js";
import { reportFigures, reportPage, reportPicture, reportSheets, spanName } from "../src/daily/report.js";
import { readTable, writeTable } from "../src/daily/table.js";
import { makeWorkbook } from "../src/workbook.js";

/** The same numbers every run, so a failure can be looked at again. */
function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TODAY = "2026-12-21";
const NASTY = ['<img src=x onerror="alert(1)">', "=1+1", "Tom & Jerry's", '"quoted", with comma', "دبئی", "@SUM(A1)", "a\nb", ""];

function randomBook(seed) {
  const roll = dice(seed);
  const upTo = (n) => Math.floor(roll() * n);
  const pick = (list) => list[upTo(list.length)];
  const book = freshBook();
  book.settings.currency = pick(["USD", "INR"]);
  const rate = 70 + upTo(40);
  book.wallets = ["spending", "savings", "debt", "spending"].map((kind, i) => ({
    id: `w${i}`, name: i === 1 ? pick(NASTY) || "Savings" : `Wallet ${i}`, kind, currency: pick(["USD", "INR"]), icon: "creditcard.fill", color: "#3D7A9A", opening: upTo(1000), inNetWorth: roll() > 0.2, archived: false,
  }));
  const groupType = new Map(book.groups.map((g) => [g.id, g.type]));
  const of = (type) => book.categories.filter((c) => groupType.get(c.group) === type).map((c) => c.id);
  const ids = { expense: of("expense"), income: of("income"), transfer: of("savings") };
  book.entries = Array.from({ length: upTo(60) }, (_, i) => {
    const type = pick(["expense", "expense", "expense", "income", "transfer"]);
    const wallet = pick(book.wallets).id;
    const to = type === "transfer" ? pick(book.wallets.filter((w) => w.id !== wallet)).id : null;
    return { id: `e${i}`, type, amount: (1 + upTo(500_000)) / 100, wallet, ...(to && { to }), category: pick(ids[type]) ?? "gone", date: addDays(TODAY, -upTo(500) + 20), note: pick(NASTY) };
  });
  return { book, rate, roll, upTo, pick };
}

const cent = (x) => Math.round(x * 100) / 100;
/** Added up from scratch, without any of the app's own sums. */
function byHand(book, rate, { start, end }) {
  const wallet = Object.fromEntries(book.wallets.map((w) => [w.id, w]));
  const show = book.settings.currency;
  const sum = { income: 0, expense: 0, saved: 0, count: 0 };
  for (const e of book.entries) {
    if (e.date < start || e.date > end) continue;
    const from = wallet[e.wallet].currency;
    const worth = from === show ? e.amount : show === "INR" ? e.amount * rate : e.amount / rate;
    sum.count += 1;
    // One dated ahead is listed, and in no total until its day.
    if (e.date > TODAY) continue;
    if (e.type !== "transfer") sum[e.type] += worth;
    else sum.saved += ((wallet[e.to].kind === "savings") - (wallet[e.wallet].kind === "savings")) * worth;
  }
  return sum;
}

const randomSpan = ({ pick, upTo }) => {
  const [y, m] = [2025 + upTo(2), 1 + upTo(12)];
  const from = addDays(TODAY, -upTo(400));
  return pick([
    { start: makeDay(y, m, 1), end: makeDay(y, m, monthLength(y, m)) },
    { start: makeDay(y, 1, 1), end: makeDay(y, 12, 31) },
    { start: from, end: addDays(from, upTo(200)) },
  ]);
};

/** The files inside a workbook. */
function unzip(bytes) {
  const [data, files] = [Buffer.from(bytes), {}];
  let at = 0;
  while (data.readUInt32LE(at) === 0x04034b50) {
    const [how, size, nameSize, extra] = [data.readUInt16LE(at + 8), data.readUInt32LE(at + 18), data.readUInt16LE(at + 26), data.readUInt16LE(at + 28)];
    const from = at + 30 + nameSize + extra;
    const body = data.subarray(from, from + size);
    files[data.toString("utf8", at + 30, at + 30 + nameSize)] = (how ? inflateRawSync(body) : body).toString("utf8");
    at = from + size;
  }
  return files;
}

const plain = (text) => text.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&amp;", "&");

/** Reads strict XML: every tag closed in order, every sign escaped. Gives each element's name, attributes and text. */
function elements(text) {
  const [open, all] = [[], []];
  let at = 0;
  const words = (part) => {
    expect(part).not.toMatch(/[<>]|&(?!(amp|lt|gt|quot|#39);)/);
    if (open.length) open.at(-1).text += plain(part);
  };
  for (const tag of text.matchAll(/<\?[^>]*\?>|<(\/?)([\w:]+)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g)) {
    words(text.slice(at, tag.index));
    at = tag.index + tag[0].length;
    if (!tag[2]) continue;
    if (tag[1]) expect(open.pop()?.name).toBe(tag[2]);
    else {
      const made = { name: tag[2], given: Object.fromEntries([...tag[3].matchAll(/([\w:-]+)="([^"]*)"/g)].map((x) => [x[1], plain(x[2])])), text: "" };
      all.push(made);
      if (!tag[4]) open.push(made);
    }
  }
  words(text.slice(at));
  expect(open).toEqual([]);
  return all;
}

describe("Daily's report", () => {
  it("adds up the same as counting by hand, in 1,000 made-up books", () => {
    for (let seed = 1; seed <= 1000; seed += 1) {
      const made = randomBook(seed);
      const span = randomSpan(made);
      const f = reportFigures(made.book, made.rate, TODAY, span);
      const hand = byHand(made.book, made.rate, span);
      const say = `book ${seed}`;
      expect(f.entries.length, say).toBe(hand.count);
      expect(f.now.income, say).toBeCloseTo(hand.income, 4);
      expect(f.now.expenses, say).toBeCloseTo(hand.expense, 4);
      expect(f.now.saved, say).toBeCloseTo(hand.saved, 4);
      // Every chart is the same money cut another way.
      const add = (list, key) => list.reduce((sum, x) => sum + x[key], 0);
      expect(add(f.steps, "income"), say).toBeCloseTo(hand.income, 4);
      expect(add(f.steps, "expenses"), say).toBeCloseTo(hand.expense, 4);
      expect(Math.abs(add(f.spending, "amount") - hand.expense), say).toBeLessThan(0.05);
      expect(Math.abs(add(f.income, "amount") - hand.income), say).toBeLessThan(0.05);

      const sheets = Object.fromEntries(reportSheets(f));
      const summary = Object.fromEntries(sheets.Summary);
      expect([summary.Income, summary.Expenses, summary["Saved: income less spending"]], say).toEqual([cent(hand.income), cent(hand.expense), cent(hand.income - hand.expense)].map((x) => expect.closeTo(x, 1)));
      expect(sheets.Transactions.length - 1, say).toBe(hand.count);
      const worth = sheets.Transactions.slice(1).reduce((sum, row) => sum + (Number(row.at(-1)) || 0), 0);
      expect(Math.abs(worth - (hand.income - hand.expense)), say).toBeLessThan(0.01 * (hand.count + 1));
      expect(readTable(writeTable(made.book, f.entries)).filter((row) => row.some(Boolean)).length - 1, say).toBe(hand.count);
    }
  }, 60_000);

  it("compares with the time before", () => {
    const { book } = randomBook(5);
    const wallet = { ...book.wallets[0], currency: "USD" };
    const entry = (date, amount) => ({ id: date, type: "expense", amount, wallet: "w0", category: "other", date, note: "" });
    const plain = { ...book, wallets: [wallet], settings: { ...book.settings, currency: "USD" } };
    const month = { start: "2026-12-01", end: "2026-12-31" };
    // The 28th of November is left out, because today is only the 21st.
    const f = reportFigures({ ...plain, entries: [entry("2026-12-02", 150), entry("2026-11-21", 100), entry("2026-11-28", 900)] }, 85, TODAY, month);
    expect(f.change.expenses).toBeCloseTo(50);
    expect(f.change.income).toBeNull();
    const last = reportFigures({ ...plain, entries: [entry("2026-11-02", 50), entry("2026-10-31", 100)] }, 85, TODAY, { start: "2026-11-01", end: "2026-11-30" });
    expect(last.change.expenses).toBeCloseTo(-50);
    const year = reportFigures({ ...plain, entries: [entry("2025-03-02", 300), entry("2024-12-31", 100)] }, 85, TODAY, { start: "2025-01-01", end: "2025-12-31" });
    expect(year.change.expenses).toBeCloseTo(200);
  });

  it("draws clean pages and pictures from awkward names", () => {
    for (let seed = 1; seed <= 150; seed += 1) {
      const made = randomBook(seed);
      const f = reportFigures(made.book, made.rate, TODAY, randomSpan(made));
      for (const mode of ["short", "full"]) {
        const { svg, wide, high } = reportPicture(f, { mode, wallets: seed % 2 === 0 });
        expect(elements(svg).filter((x) => /^(script|img|image|foreignObject|a)$/.test(x.name) || Object.keys(x.given).some((name) => name.startsWith("on")))).toEqual([]);
        expect(svg).not.toMatch(/NaN|undefined|Infinity|null/);
        expect(wide > 0 && high > 0 && high < 16_000).toBe(true);
      }
      const page = reportPage(f, { wallets: true, list: true });
      expect(page).not.toMatch(/<(img|script|iframe)|<[^>]*\son\w+=/i);
      expect(page).not.toMatch(/>[^<]*(NaN|undefined|Infinity)/);
    }
  }, 60_000);

  it("leaves wallets out unless they are asked for", () => {
    const { book, rate } = randomBook(8);
    book.wallets[0].name = "Secret bank";
    const f = reportFigures(book, rate, TODAY, { start: "2025-01-01", end: addMonths(TODAY, 2, 1) });
    const made = (wallets) => [reportPicture(f, { mode: "full", wallets }).svg, reportPage(f, { wallets, list: true }), JSON.stringify(reportSheets(f, { wallets }))];
    for (const text of made(false)) expect(text).not.toMatch(/Secret bank|Net worth/);
    for (const text of made(true)) expect(text).toContain("Secret bank");
  });

  it("names a time the way people say it", () => {
    expect(spanName({ start: "2026-12-01", end: "2026-12-31" })).toBe("December 2026");
    expect(spanName({ start: "2026-01-01", end: "2026-12-31" })).toBe("2026");
    expect(spanName({ start: "2024-02-01", end: "2024-02-29" })).toBe("February 2024");
    expect(spanName({ start: "2026-02-01", end: "2026-03-14" })).toMatch(/2026.*–.*2026/);
  });
});

describe("The Excel file", () => {
  it("holds every cell, and text never runs as a formula", () => {
    const rows = [["What", "Amount ($)"], ...NASTY.map((text, i) => [text, i + 0.25])];
    const files = unzip(makeWorkbook([["Q1/Q2 [draft]", rows], ["q1 q2  draft", rows], ["x".repeat(40), rows]]));
    const names = elements(files["xl/workbook.xml"]).filter((x) => x.name === "sheet").map((x) => x.given.name);
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(3);
    for (const name of names) expect(name).toMatch(/^[^[\]:*?/\\]{1,31}$/);
    const cells = elements(files["xl/worksheets/sheet1.xml"]);
    expect(cells.filter((x) => x.name === "f")).toEqual([]);
    expect(cells.filter((x) => x.name === "t").slice(2).map((x) => x.text)).toEqual(NASTY);
    expect(cells.filter((x) => x.name === "v").map((x) => Number(x.text))).toEqual(NASTY.map((_, i) => i + 0.25));
  });
});
