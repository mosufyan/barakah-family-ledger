/**
 * Family once kept a list of fixed costs by hand. They stay saved, and here someone can make the ones they still pay
 * repeating transactions in their own Daily. The website and, through the shared core, the iPhone app both read this.
 */
import { categoriesForKind } from "../categories.js";
import { currencyOf, flagOf } from "../countries.js";
import { homeName, HOMES, kindFor, listFor, moreIn } from "../homes.js";
import { LIMITS } from "../limits.js";
import { coins, countryOf, moneyText, NOTE_MOST, openCategories, openWallets, postBills, put, titleOf, usualCategory, usualWallet } from "./book.js";
import { addMonths } from "./day.js";

const key = (name) => String(name ?? "").trim().toLowerCase();
/** "Indian rupees", as in a sentence. */
const moneyName = (currency) => new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "name" }).formatToParts(2).find((part) => part.type === "currency").value;
/** Short when whole: "$120", and "$12.50" in full. */
const said = (currency, amount) => moneyText(currency, amount, !Number.isInteger(amount));

/** The category here with the line's own name, or with the name its category had in Family; otherwise the usual one. */
function categoryHere(book, line, kind, custom) {
  const open = openCategories(book).filter((c) => book.groups.find((g) => g.id === c.group)?.type === "expense");
  const was = categoriesForKind(kind, custom).find((c) => c.id === line.category && c.id !== "fixed")?.label;
  const words = key(line.label).split(/[^\p{L}\p{N}]+/u);
  return (open.find((c) => key(c.name) === key(line.label)) ?? open.find((c) => words.includes(key(c.name))) ?? open.find((c) => key(c.name) === key(was)))?.id ?? usualCategory(book, "expense");
}

/**
 * The fixed costs of the latest year that has any, without the ones already repeating under the same name in the same money: rent in two countries is two bills.
 * @param {object} state Family @param {object} book the person's own Daily @param {string} today
 * @returns {{ year: string, first: string, lines: { id: string, name: string, country: string, place: string, flag: string, currency: string, moneyName: string,
 *   amount: number, was: string, category: string, wallets: string[] }[] }} `amount` is for a month; `wallets` are those with that money, best first
 */
export function oldFixed(state, book, today) {
  const first = addMonths(`${today.slice(0, 7)}-01`, 1);
  const listed = (year) => [...HOMES, ...moreIn(year)].flatMap((country) => listFor(year, country, "fixed").filter((x) => key(x.label)).map((line) => ({ country, line })));
  const year = Object.keys(state?.years ?? {}).sort().reverse().find((id) => listed(state.years[id]).length) ?? "";
  if (!year) return { year, first, lines: [] };
  const moneyOf = new Map(book.wallets.map((w) => [w.id, w.currency]));
  const taken = new Set(book.bills.map((bill) => `${moneyOf.get(bill.wallet)} ${key(titleOf(book, bill))}`));
  const lines = listed(state.years[year]).filter(({ country, line }) => !taken.has(`${currencyOf(country)} ${key(line.label)}`)).map(({ country, line }) => {
    const currency = currencyOf(country), typed = Math.max(0, Number(line.amount) || 0);
    // The USA's were kept by the year, every other country's by the month.
    const amount = coins(currency, country === "US" ? typed / 12 : typed);
    const usual = usualWallet(book, country)?.id;
    const wallets = openWallets(book).filter((w) => w.currency === currency)
      .sort((a, b) => (countryOf(b) === country) - (countryOf(a) === country) || (b.id === usual) - (a.id === usual) || (b.kind === "spending") - (a.kind === "spending"));
    return {
      id: `${country}-${line.id}`, name: String(line.label).trim().slice(0, NOTE_MOST), country, place: homeName(country), flag: flagOf(country), currency, moneyName: moneyName(currency), amount,
      was: country === "US" ? `${said(currency, typed)} a year, so ${said(currency, amount)} a month` : `${said(currency, typed)} a month`,
      category: categoryHere(book, line, kindFor(country, "fixed"), state.customCategories), wallets: wallets.map((w) => w.id),
    };
  });
  return { year, first, lines };
}

/** What the row in Repeating is about: nothing unless this person may change Family, in their own Daily, and has not hidden it here. */
export const oldFixedRow = ({ state, book, today, mayEdit, own, hidden }) => (state && mayEdit && own && !hidden ? oldFixed(state, book, today).lines : []);

/**
 * Adds the chosen ones to Daily as monthly repeating transactions. Safe to run twice.
 * @param {{ id: string, name: string, amount: number, wallet: string, category: string, date: string }[]} picks `id` is the new transaction's own
 */
export function addRepeating(book, picks, today) {
  if (picks.some((x) => !(x.date >= today))) throw new Error("Choose today or later, so nothing is added for the past.");
  const fresh = picks.filter((x) => !book.bills.some((b) => b.id === x.id));
  if (book.bills.length + fresh.length > LIMITS.repeats) throw new Error(`Daily can keep ${LIMITS.repeats} repeating transactions. Stop some first.`);
  for (const { id, name, amount, wallet, category, date } of fresh) put(book.bills, { id, type: "expense", amount, wallet, category, note: name, repeats: "month", start: date, next: date });
  postBills(book, today);
}

/** Hidden on this device, for this person. */
const hiddenKey = (member) => `barakah-old-fixed-hidden:${member}`;
export function isOldFixedHidden(member) {
  try { return localStorage.getItem(hiddenKey(member)) === "1"; } catch { return false; }
}
export function hideOldFixed(member) {
  try { localStorage.setItem(hiddenKey(member), "1"); } catch { /* A private window may keep nothing. The row then comes back next time. */ }
}
