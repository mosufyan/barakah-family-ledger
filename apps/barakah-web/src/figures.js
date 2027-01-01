/** What the Dashboard and Total show. The website and the iPhone app both use this, so their figures are always the same. */
import { homeMetrics, moneyIn, showIn, usd, yearMetrics } from "./calc.js";
import { categoryMeta, guessCategory } from "./categories.js";
import { canFetchLiveFx } from "./fx.js";
import { lineSymbol } from "./yearList.js";
import { MONEY, currencyOf, flagOf, homeOf } from "./countries.js";
import { currenciesOf, homeName, homesOf, inHome, kindFor, listFor, rateIn, rateSaid } from "./homes.js";
import { expenseRate, givingRate, insightNarrative, investRate, moneyAllocation, savingsRate, topByCategory, wealthMix, yearOverYear } from "./insights.js";

export function dashboardFigures(state, yearId, currency) {
  const year = state.years[yearId];
  const m = yearMetrics(year);
  const yoy = yearOverYear(state, yearId) || {};
  const show = showIn(currency, year);
  const say = moneyIn(currency);
  // Family figures are yearly totals, often converted, so they are shown in whole units like Daily's totals.
  const money = (amountUsd) => say(Math.round(show.value(amountUsd)));
  const stat = (id, label, amountUsd, pct, upIsGood = true) => ({
    id, label, value: money(Number(amountUsd) || 0), change: Number.isFinite(pct) ? pct : null, upIsGood,
  });
  const rate = (id, label, value, pct, upIsGood = true) => ({
    id, label, value: Number.isFinite(value) ? `${value.toFixed(0)}%` : "—",
    change: Number.isFinite(pct) ? pct : null, upIsGood,
  });
  // Where income went. Shares are of income, so overspending reads as more than 100%.
  const flow = (income, left, spent, invested) => ({
    earned: money(income),
    parts: [["net", "Left", left], ["expenses", "Spent", spent], ["invest", "Invested", invested]]
      .filter(([, , amount]) => amount > 0)
      .map(([id, label, amount]) => ({ id, label, value: money(amount), share: amount / (income > 0 ? income : spent + invested) })),
  });
  const topSpending = (items, fx) => {
    const totals = new Map();
    for (const item of items) {
      const raw = item.category || guessCategory(item.label || "") || "other";
      // Names the ledger no longer knows all count as Other.
      const meta = categoryMeta("expense", raw, "other", state.customCategories);
      const row = totals.get(meta.id) || { id: meta.id, label: meta.label, icon: meta.icon || "", symbol: lineSymbol(null, meta.id), color: meta.color || "", amount: 0 };
      row.amount += (Number(item.amount) || 0) / fx;
      totals.set(meta.id, row);
    }
    return [...totals.values()]
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5)
      .map((row) => ({ ...row, value: money(row.amount) }));
  };
  return {
    insight: insightNarrative(state, yearId),
    previousYear: yoy.prevYear || "",
    fxRate: String(year.summary.fxRate),
    totals: [
      stat("net", "Net cash", m.net, yoy.netPct),
      stat("income", "Income", m.incomePool, yoy.incomePct),
      stat("expenses", "Expenses", m.spendPool, yoy.spentPct, false),
      stat("savings", "Savings", m.savings, yoy.savingsPct),
      stat("investments", "Investments", m.investPool, yoy.investPct),
      stat("zakat", "Zakat", m.zakatUsd, yoy.zakatPct),
      stat("giving", "All giving", m.givingUsd, yoy.givingPct),
    ],
    rates: [
      rate("savings-rate", "Savings rate", savingsRate(year), yoy.savingsRatePct),
      rate("expense-rate", "Expense rate", expenseRate(year), yoy.expenseRatePct, false),
      rate("invest-rate", "Invest rate", investRate(year), yoy.investRatePct),
      rate("giving-rate", "Giving rate", givingRate(year), yoy.givingRatePct),
    ],
    flow: flow(m.incomePool, m.net, m.spendPool, m.investPool),
    /** Every country on its own, in the household's order. */
    homes: homesOf(state).map((country) => {
      const h = homeMetrics(m, country);
      const by = yoy.homes?.[country] || {};
      return {
        id: country, name: homeName(country), inName: inHome(country), flag: flagOf(country), currency: currencyOf(country),
        stats: [
          stat("income", "Income", h.incomeUsd, by.income),
          stat("expenses", "Expenses", h.expenseUsd, by.expense, false),
          stat("savings", "Savings", h.savedUsd, by.savings),
          stat("invest", "Investments", h.investUsd, by.invest),
        ],
        flow: flow(h.incomeUsd, h.savedUsd - h.investUsd, h.expenseUsd, h.investUsd),
        categories: topSpending(listFor(year, country, "expense"), h.rate),
      };
    }),
    /** The same cards as the website's Dashboard, so the iPhone shows them too. */
    giving: [["zakat", "Zakat"], ["sadaqah", "Sadaqah"], ["mosque", "Mosque"], ["fitrah", "Fitrah"], ["donations", "Donations"]]
      .map(([id, label]) => stat(id, label, m[`${id}Usd`], yoy[`${id}Pct`])),
    allocation: moneyAllocation(year).map((x) => ({ id: x.id, label: x.label, color: x.color, amount: Number(show.value(x.amount).toFixed(2)), value: money(x.amount) })),
    wealth: wealthMix(year).map((x) => ({ id: x.id, label: x.label, color: x.color, amount: Number(show.value(x.amount).toFixed(2)), value: money(x.amount) })),
    /** Category by category: the biggest line of each, then the ones after it. */
    biggestBy: Object.fromEntries(homesOf(state).map((country) => [country, topByCategory(year, country, {
      fallback: (item) => { const cat = categoryMeta(kindFor(country, "expense"), item.category, "other", state.customCategories); return { name: cat.label, color: cat.color || "" }; },
    }).map((cat) => ({ ...cat, total: show.whole(country, cat.total), lines: cat.lines.map((x) => ({ name: x.name, value: show.whole(country, x.amount) })) }))])),
    history: Object.keys(state.years).sort().map((id) => {
      const y = yearMetrics(state.years[id]);
      const point = (income, expenses) => ({
        income, expenses, incomeText: money(income), expensesText: money(expenses),
      });
      return {
        year: id,
        saved: Number(show.value(y.savings).toFixed(2)),
        invested: Number(show.value(y.investPool).toFixed(2)),
        left: Number(show.value(y.net).toFixed(2)),
        all: point(y.incomePool, y.spendPool),
        homes: Object.fromEntries(homesOf(state).map((country) => {
          const h = homeMetrics(y, country);
          return [country, point(h.incomeUsd, h.expenseUsd)];
        })),
      };
    }),
  };
}

export function totalFigures(state, yearId) {
  const year = state.years[yearId];
  const m = yearMetrics(year);
  const home = (country) => {
    const { txn, invest, investUsd, rate } = homeMetrics(m, country);
    // Whole units, like the Dashboard and Daily's totals.
    const inHomeMoney = moneyIn(currencyOf(country));
    const money = (n) => inHomeMoney(Math.round(Number(n) || 0));
    return {
      id: country, name: homeName(country), flag: flagOf(country), currency: currencyOf(country),
      kind: txn.kind,
      income: money(txn.income),
      expenses: money(txn.expenses),
      result: money(txn.amount),
      invested: money(invest),
      resultUsd: usd(Math.round(currencyOf(country) === "USD" ? txn.amount : txn.amount / rate)),
      investedUsd: usd(Math.round(investUsd)),
    };
  };
  const last = state.lastFxFetch?.yearId === yearId ? state.lastFxFetch : null;
  return {
    rate: Number(year.summary.fxRate) || 0,
    frozen: Boolean(year.fxFrozen),
    live: canFetchLiveFx(yearId),
    source: last?.source ? `${last.source}${last.asOf ? `, ${last.asOf}` : ""}` : "",
    homes: homesOf(state).map(home),
    /** The rates this year uses. Rupees are kept with the year itself, as they always were. */
    rates: ratesOf(state, year),
    savings: usd(Math.round(m.savings)),
    net: usd(Math.round(m.net)),
    invested: usd(Math.round(m.investPool)),
  };
}

/** The currencies a year needs a rate for, and how much of each one dollar buys. */
export const ratesOf = (state, year) =>
  currenciesOf(state).filter((code) => code !== "USD").map((code) => ({ currency: code, name: MONEY.get(code).name, symbol: MONEY.get(code).symbol, rate: rateIn(year, code), typed: code === "INR" || (Boolean(year.rates?.[code]) && year.rates[code] !== year.rateGuess?.[code]) }));

const ratesOn = (count) => `${count} ${count === 1 ? "currency" : "currencies"}`;
/** The line under Family's totals: "2026 rates: frozen, 10 currencies". Empty where there is only one money. */
export function ratesLine(state, yearId) {
  const year = state.years[yearId], count = ratesOf(state, year).length;
  return count ? `${yearId} rates: ${year.fxFrozen ? "frozen" : canFetchLiveFx(yearId) ? "follow today" : "stay as they are"}, ${ratesOn(count)}` : "";
}

/**
 * The rates behind the totals of Family and Zakat, at the end of the page and only for the year on it:
 * "1 USD = ₹88.68 INR in 2025, as set in Currencies and rates." A Zakat that is frozen keeps the rates it was frozen with.
 */
export function rateWords(state, yearId, page = "family") {
  const year = state.years[yearId], kept = page === "zakat" && year?.zakatFrozen?.rates;
  const all = !year ? [] : kept ? Object.entries(kept) : ratesOf(state, year).map((x) => [x.currency, x.rate]);
  if (!all.length) return "";
  const said = `1 USD = ${all.map(([code, rate]) => rateSaid(code, rate)).join(", ")}`;
  if (kept) return `${said}, frozen with Zakat for ${yearId}.`;
  return !year.fxFrozen && canFetchLiveFx(yearId) ? `${said} today.` : `${said} in ${yearId}, as set in Currencies and rates.`;
}

/** What to say about a year's rates, one sentence each. */
function ratesNotes(year, rates, { frozen, live, owner }) {
  const several = rates.length > 1, [its, them] = several ? ["its rates stay as they are", "others"] : ["its rate stays as it is", "another"];
  if (!owner) {
    return live && !frozen ? ["Follows today's rate until the household owner freezes it.", `Every total in ${year} uses it.`]
      : [`${year} keeps ${several ? "these rates" : "this rate"} in Family, Daily and Zakat.`, `Only the household owner can change ${several ? "them" : "it"}.`];
  }
  if (frozen) return [`Frozen for ${year}, so nothing changes it by accident.`, live ? "Unfreeze it to follow today's rate." : "Unfreeze it to change it."];
  if (live) return ["Follows today's rate until you freeze it or type your own.", `Every total in ${year} uses it.`];
  // Its rates may come from any day, so no day is named.
  return [`${year} is over, so ${its}.`, `You can still type ${them}.`, ...(rates.some((r) => !r.typed) ? ["One nobody has set is only close."] : [])];
}

/** The flag of the one country that uses a currency here, or of the currency's own home. */
function flagOfMoney(state, currency) {
  const mine = homesOf(state).filter((x) => currencyOf(x) === currency);
  return flagOf(mine.length === 1 ? mine[0] : currency === "EUR" ? "EU" : homeOf(currency));
}

/** Everything the page "Currencies and rates" shows for one year, the same on the website and the iPhone. */
export function ratesPage(state, yearId, owner) {
  const year = state.years[yearId], frozen = Boolean(year.fxFrozen), live = canFetchLiveFx(yearId), rates = ratesOf(state, year);
  const names = (code) => homesOf(state).filter((x) => currencyOf(x) === code).map(homeName);
  return {
    year: String(yearId), frozen, live,
    years: Object.keys(state.years).sort().reverse().map((id) => ({ id, name: `${id}, ${state.years[id].fxFrozen ? "frozen" : "not frozen"}` })),
    notes: rates.length ? ratesNotes(yearId, rates, { frozen, live, owner }) : ["Your household keeps only US dollars, so there is no exchange rate to set."],
    // Rupees come first, as they always have.
    rates: [...rates].sort((a, b) => (b.currency === "INR") - (a.currency === "INR")).map((r) => ({
      ...r, flag: flagOfMoney(state, r.currency), shown: `$1 = ${r.symbol}${r.rate.toLocaleString("en-US", { maximumFractionDigits: 6 })}`,
      find: [r.name, r.currency, ...names(r.currency)].join(" ").toLowerCase(),
    })),
  };
}
/** With more currencies than this, the page has a search. */
export const SEARCH_RATES_OVER = 8;
