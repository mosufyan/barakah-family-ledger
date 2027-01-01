/** Changes to the budget in someone's own Daily: one limit, a whole plan, or clearing it. */
import { categoryOf, cents, countriesOf, moneyText, newId } from "../../src/daily/book.js";
import { currencyOf } from "../../src/countries.js";

const no = (message, status = 400) => ({ ok: false, status, message });
const PLAN = "My plan";

/** Reads everything again, so an old card cannot do harm. The person may have changed amounts on the card. */
export function applyDailyBudget(book, action, payload) {
  const country = String(payload.country || "");
  const several = countriesOf(book).length > 1;
  if (several ? !countriesOf(book).includes(country) : country) return no("Your countries have changed since. Ask me again.", 409);
  const mine = book.budget.sections.filter((s) => !several || s.country === country);
  // A limit is always in the money it was worked out in.
  const moneyOf = (s) => (s.country ? currencyOf(s.country) : book.settings.currency);
  const currency = several ? currencyOf(country) : mine[0] ? moneyOf(mine[0]) : book.settings.currency;
  if ((several && book.budget.sections.some((s) => !s.country)) || currency !== payload.currency || mine.some((s) => moneyOf(s) !== currency)) return no("Your budget's currency has changed since. Ask me again.", 409);
  const old = new Map(mine.flatMap((s) => s.lines).map((x) => [x.category, x.amount]));
  if (action === "daily_budget_clear") {
    if (!old.size) return no("There is no budget to clear.", 404);
    book.budget.sections = book.budget.sections.filter((s) => !mine.includes(s));
    return { ok: true, book, budget: { currency, old, lines: [...old].map(([category, amount]) => ({ category, amount })) } };
  }
  const lines = (Array.isArray(payload.lines) ? payload.lines : []).slice(0, 200)
    .map((x) => ({ category: String(x?.category || ""), amount: cents(Number(payload[`limit_${x?.category}`] ?? x?.amount)) }));
  if (!lines.length || new Set(lines.map((x) => x.category)).size !== lines.length) return no("That budget has no amounts to save.");
  for (const line of lines) {
    const category = categoryOf(book, line.category);
    if (!category || book.groups.find((g) => g.id === category.group)?.type !== "expense") return no("One of those categories is no longer in your Daily. Ask me again.", 409);
    if (!(line.amount > 0)) return no("Enter an amount above zero for each category.");
    // A green card only ever adds. If a limit was set meanwhile, the person sees an amber card first.
    if (action === "daily_budget_add" && old.has(line.category) && old.get(line.category) !== line.amount) return no("Your budget has changed since. Ask me again.", 409);
  }
  for (const line of lines) {
    const place = mine.find((s) => s.lines.some((x) => x.category === line.category));
    if (place) place.lines.find((x) => x.category === line.category).amount = line.amount;
    else {
      let section = mine.find((s) => s.name === PLAN && !s.fixed);
      if (!section) {
        section = { id: newId(), name: PLAN, fixed: false, lines: [], ...(several ? { country } : {}) };
        mine.push(section);
        book.budget.sections.push(section);
      }
      section.lines.push(line);
    }
  }
  return { ok: true, book, budget: { currency, old, lines } };
}

const total = (lines) => lines.reduce((s, x) => s + x.amount, 0);

export function budgetWords(action, { book, budget }, done = false) {
  const sum = moneyText(budget.currency, cents(total(budget.lines)));
  if (action === "daily_budget_clear") return `${done ? "Cleared" : "Clear"} your Daily budget, ${budget.lines.length} ${budget.lines.length === 1 ? "limit" : "limits"}`;
  const [one] = budget.lines;
  if (budget.lines.length === 1) return `${done ? "Set" : "Set"} your ${categoryOf(book, one.category)?.name || "Other"} budget to ${sum} a month`;
  return `${done ? "Saved" : "Save"} a Daily budget of ${sum} a month`;
}

export function budgetCard(action, { book, budget }) {
  const { currency, old, lines } = budget;
  const name = (id) => categoryOf(book, id)?.name || "Other";
  const clear = action === "daily_budget_clear";
  return {
    title: clear ? "Clear your Daily budget" : action === "daily_budget_set" ? "Change your Daily budget" : "New Daily budget",
    rows: [
      ...lines.map((x) => ({ label: name(x.category), value: moneyText(currency, x.amount), ...(!clear && old.has(x.category) && old.get(x.category) !== x.amount ? { was: moneyText(currency, old.get(x.category)) } : {}) })),
      ...(lines.length > 1 ? [{ label: "Total a month", value: moneyText(currency, cents(total(lines))) }] : []),
    ],
    ...(clear ? {} : { form: lines.map((x) => ({ name: `limit_${x.category}`, label: name(x.category), type: "number", value: x.amount })) }),
  };
}
