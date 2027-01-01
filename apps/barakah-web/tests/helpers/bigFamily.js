import { currencyOf } from "../../src/countries.js";
import { freshBook } from "../../src/daily/book.js";

export const COUNTRIES = ["US", "IN", "GB", "AE", "CA"];
export const YEARS = [2024, 2025, 2026];
/** Each year's own rates. 2024 and 2025 are frozen; 2026 follows today. Made up, and far apart so a wrong year shows. */
export const RATES = {
  2024: { INR: 80, GBP: 0.8, AED: 3.6, CAD: 1.3 }, 2025: { INR: 88, GBP: 0.7, AED: 3.7, CAD: 1.45 }, 2026: { INR: 95, GBP: 0.75, AED: 3.68, CAD: 1.38 },
};
/** What the bank says today: nothing from a finished or frozen year may use it. */
export const TODAY_RATES = { INR: 200, GBP: 2, AED: 9, CAD: 5 };

/** A steady stream of made-up numbers, the same every run. */
export function dice(seed) {
  let x = seed * 2654435761 % 4294967296 || 1;
  return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; };
}
const pad = (n) => String(n).padStart(2, "0");

/**
 * One person's made-up Daily: a wallet in each country, a pound wallet kept in India, income and expenses every month.
 * @param {{ perMonth?: number, countries?: string[], years?: number[] }} [size]
 */
export function bigBook(n, { perMonth = 14, countries = COUNTRIES, years = YEARS } = {}) {
  const roll = dice(n + 1), book = freshBook();
  const spend = book.categories.filter((c) => book.groups.find((g) => g.id === c.group).type === "expense").map((c) => c.id);
  book.wallets = [
    ...countries.map((country) => ({ id: `w${country}`, name: country, kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: currencyOf(country), country, opening: 0, inNetWorth: true, archived: false })),
    ...(countries.includes("IN") ? [{ id: "wcross", name: "Pounds kept in India", kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: "GBP", country: "IN", opening: 0, inNetWorth: true, archived: false }] : []),
  ];
  let k = 0;
  const entry = (type, date, amount, category, wallet) => book.entries.push({ id: `e${n}-${k++}`, type, date, amount, category, wallet, note: "" });
  for (const y of years) for (let m = 1; m <= 12; m += 1) for (const w of book.wallets) {
    entry("income", `${y}-${pad(m)}-01`, Math.round(roll() * 500_000) / 100 + 1, "salary", w.id);
    for (let i = 0; i < perMonth; i += 1) entry("expense", `${y}-${pad(m)}-${pad(1 + Math.floor(roll() * 28))}`, Math.round(roll() * 20_000) / 100 + 0.01, spend[Math.floor(roll() * spend.length)], w.id);
  }
  return book;
}

/** What each country and year should come to, added up here with nothing but the amounts and that year's own rates. */
export function plainSums(books, rates = RATES) {
  const out = {};
  for (const book of books) {
    const wallets = new Map(book.wallets.map((w) => [w.id, w]));
    for (const e of book.entries) {
      const w = wallets.get(e.wallet), y = e.date.slice(0, 4), home = currencyOf(w.country);
      const buys = (code) => (code === "USD" ? 1 : rates[y][code]);
      const key = `${y} ${w.country} ${e.type}`;
      out[key] = (out[key] ?? 0) + (e.amount / buys(w.currency)) * buys(home);
    }
  }
  return out;
}
