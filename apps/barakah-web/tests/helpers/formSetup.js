/** Puts the made-up households of formHouseholds.js into the app's own books and Family. */
import { currencyOf } from "../../src/countries.js";
import { barakahAsks, dailySums, freshBook } from "../../src/daily/book.js";
import { applyDailySend } from "../../src/daily/send.js";
import { fixedRates } from "../../src/homes.js";
import { normalizeState } from "../../src/model.js";
import { checkDailyBook } from "../../lib/dailyBook.js";
import { answerForm } from "../../lib/assistant/formAnswer.js";
import { formOf } from "../../lib/assistant/askForm.js";
import { TODAY } from "./formHouseholds.js";

export function setUp(home) {
  const rates = { USD: 1, ...home.perDollar }, year = (id) => ({ id, label: id, rates: { ...home.perDollar }, summary: { fxRate: 85 } });
  const books = Object.fromEntries(home.people.map((p) => {
    const book = freshBook(), country = (currency) => home.homes.find((c) => currencyOf(c) === currency);
    book.wallets = p.wallets.map(([id, name, kind, currency, opening, goal]) => ({ id, name, kind, currency, country: country(currency), icon: "creditcard.fill", color: "#3D7A9A", opening, inNetWorth: true, archived: false, ...(goal ? { goal } : {}) }));
    book.entries = p.entries.map((e) => ({ ...e }));
    book.bills = [{ id: "bill1", type: "expense", category: "rent", amount: 900, note: "Rent", wallet: "bank", repeats: "month", start: "2025-01-02", next: "2026-12-02" }];
    book.budget.sections = [{ id: "s1", name: "Everyday", fixed: false, country: home.homes[0], lines: [{ category: "groceries", amount: 400 }, { category: "restaurant", amount: 60 }, { category: "fuel", amount: 500 }] }];
    Object.assign(book.settings, { currency: home.currency, countries: home.homes, wallet: "bank", expenseCategory: "other" });
    const checked = checkDailyBook(book);
    if (checked.problem) throw new Error(checked.problem);
    return [p.id, checked.book];
  }));
  const state = normalizeState({ activeYear: "2026", onboardingDone: true, homes: home.homes, years: { 2025: year("2025"), 2026: year("2026") } });
  const known = Object.assign({ ...rates }, { months: {}, years: fixedRates(state, 2026) });
  for (const p of home.people.filter((x) => x.role !== "viewer")) {
    const asks = barakahAsks(books[p.id], dailySums(books[p.id], known, TODAY));
    const done = applyDailySend(state, { auto: true, asks: asks.map((a) => ({ ...a, member: p.id, owner: p.role === "owner" })) });
    if (!done.ok) throw new Error(JSON.stringify(done));
  }
  const members = home.people.map(({ id, name, role }) => ({ id, name, role }));
  /** The answer to a form, as one person. `hidden` gives the tokens their words. */
  const ask = (who, given, hidden = {}) => answerForm(formOf(given), { book: books[who], rates: known, ledger: state, members, member: members.find((m) => m.id === who), today: TODAY, restore: (text) => String(text).replace(/⟦[LP]\d+⟧/g, (t) => hidden[t] ?? t) });
  return { books, state, rates: known, members, ask };
}
