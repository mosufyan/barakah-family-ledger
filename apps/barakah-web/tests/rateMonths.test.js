import { afterEach, describe, expect, it, vi } from "vitest";
import { dailySums, freshBook } from "../src/daily/book.js";
import { forgetRates, monthRates } from "../lib/rates.js";
import { sql } from "../lib/db.js";
import { asOwner } from "./helpers/owner.js";

const withMonths = (rates, months) => Object.defineProperty({ ...rates }, "months", { value: months, enumerable: false });

describe("each month at its own rate", () => {
  it("keeps an ended month's total at that month's rate, and today's balances at today's", () => {
    const book = freshBook();
    book.wallets.push({ id: "us", name: "Bank", kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: "USD", opening: 0, inNetWorth: true, archived: false });
    book.wallets.push({ id: "in", name: "SBI", kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: "INR", opening: 9000, inNetWorth: true, archived: false });
    const spend = (id, date) => ({ id, type: "expense", amount: 8000, wallet: "in", category: book.settings.expenseCategory, note: "", date });
    book.entries.push(spend("old", "2025-03-10"), spend("new", "2026-12-05"));
    const sums = dailySums(book, withMonths({ INR: 100 }, { "2025-03": { INR: 80 } }), "2026-12-21");
    const of = (start, end) => sums.totals(sums.entriesIn({ start, end })).expenses;
    expect(of("2025-03-01", "2025-03-31")).toBeCloseTo(100, 6);
    expect(of("2026-12-01", "2026-12-31")).toBeCloseTo(80, 6);
    expect(sums.netWorth()).toBeCloseTo(-7000 / 100, 6);
    // Without monthly rates nothing changes from before.
    expect(dailySums(book, { INR: 100 }, "2026-12-21").totals(sums.entriesIn({ start: "2025-03-01", end: "2025-03-31" })).expenses).toBeCloseTo(80, 6);
  });
});

describe("the server's monthly rates", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    forgetRates();
  });
  it("averages the bank's days by month, leaves out the running month, and sends nothing about anyone", async () => {
    const asked = [];
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      asked.push(String(url));
      return new Response(JSON.stringify({ rates: { "2025-03-03": { INR: 86, EUR: 0.9 }, "2025-03-04": { INR: 88, EUR: 0.92 }, "2026-12-01": { INR: 95 }, "2025-03-05": { INR: "x", ZZZ: 5 } } }), { status: 200 });
    }));
    await asOwner("delete from rate_months");
    const months = await monthRates(Date.parse("2026-12-21T12:00:00Z"));
    expect(months["2025-03"]).toEqual({ INR: 87, EUR: 0.91 });
    expect(months["2026-12"]).toBeUndefined();
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/^https:\/\/api\.frankfurter\.dev\/v1\/2024-01-01\.\.2026-12-21\?base=USD$/);
  });
  it("keeps the last known months when the bank does not answer", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
    await asOwner("delete from rate_months");
    await sql("insert into rate_months values ('2025-01', 'INR', 172, 2, 'ecb')");
    expect((await monthRates(Date.parse("2026-12-21T12:00:00Z")))["2025-01"]).toEqual({ INR: 86 });
  });
});
