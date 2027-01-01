/** Ten made-up books for what was put into an investing wallet and its gain. The iPhone checks itself against the same ones. */
import { freshBook } from "../../src/daily/book.js";

export const TODAY = "2026-12-31";
export const RATES = { INR: 90, KWD: 0.3, JPY: 150 };
const wallet = (id, kind, currency, opening, more = {}) => ({ id, name: id, kind, icon: "chart.line.uptrend.xyaxis", color: "#1F9E7A", currency, country: { USD: "US", INR: "IN", KWD: "KW", JPY: "JP" }[currency], opening, inNetWorth: true, archived: false, ...more });
const bank = (currency = "USD") => wallet("bank", "spending", currency, 1000);
let made = 0;
const entry = (type, amount, from, category, more = {}) => ({ id: `e${(made += 1)}`, type, amount, wallet: from, category, note: "", date: "2026-06-15", ...more });
const move = (amount, from, to, more) => entry("transfer", amount, from, "transfer", { to, ...more });
function book(wallets, entries = [], currency = "USD") {
  const one = freshBook();
  return { ...one, wallets, entries, settings: { ...one.settings, currency } };
}

export const CASES = [
  ["A gain: 5,000 before its transactions, 1,000 moved in, 400 taken out, worth typed as 6,720", () => book([bank(), wallet("fund", "investing", "USD", 6120, { start: 5000, cash: 2000, valuedOn: "2026-12-12" })], [move(1000, "bank", "fund"), move(400, "fund", "bank")])],
  ["A loss, and a fee that lowers the gain but not what was put in", () => book([bank(), wallet("fund", "investing", "USD", 850, { start: 1000 })], [entry("expense", 50, "fund", "fees")])],
  ["No change: a new wallet at 0 with money moved in, more cash typed than it is worth", () => book([bank(), wallet("fund", "children", "USD", 0, { start: 0, cash: 900 })], [move(300, "bank", "fund")])],
  ["More taken out than was ever put in: no percentage", () => book([bank(), wallet("fund", "investing", "USD", 1500, { start: 500 })], [move(900, "fund", "bank")])],
  ["What was put in is not known: nothing is guessed", () => book([bank(), wallet("fund", "investing", "USD", 4000, { cash: 1000 })], [move(500, "bank", "fund")])],
  ["Income: an employer's share is put in; interest, dividends and stock profit are gain", () => book([wallet("plan", "retirement", "USD", 2000, { start: 2000 })], [entry("income", 300, "plan", "salary"), entry("income", 20, "plan", "interest"), entry("income", 30, "plan", "dividends"), entry("income", 50, "plan", "profit")])],
  ["Later transactions wait for their day; one added now counts", () => book([bank(), wallet("fund", "investing", "USD", 100, { start: 100 })], [move(500, "bank", "fund", { date: "2027-01-01" }), move(200, "bank", "fund", { date: "2027-01-05", now: true })])],
  ["Two currencies: what arrived is what was put in; together at today's rates", () => book([bank(), wallet("fund", "investing", "USD", 1100, { start: 1000 }), wallet("sip", "investing", "INR", 9000, { start: 0 })], [move(100, "bank", "sip", { toAmount: 8300 }), move(10, "bank", "sip", { date: "2026-12-30" })])],
  ["Yen with no decimals, dinars with three", () => book([wallet("nisa", "investing", "JPY", 140003, { start: 100000, cash: 1 }), wallet("kw", "retirement", "KWD", 10.125, { start: 10.1 })], [], "KWD")],
  ["Together, one of three wallets is missing it; an archived one and one left out of net worth still count", () => book([wallet("a", "investing", "USD", 1000, { start: 800, archived: true, cash: 100 }), wallet("b", "investing", "USD", 500, { start: 600, inNetWorth: false }), wallet("c", "investing", "USD", 300), wallet("d", "debt", "USD", -50, { start: 5 })])],
].map(([what, make]) => ({ what, today: TODAY, rates: RATES, book: make() }));
