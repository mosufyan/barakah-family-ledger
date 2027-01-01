import { MONEY, currencyOf, digitsOf } from "./countries.js";
import { listFor, moreIn, rateFor, rateIn } from "./homes.js";

export const sum = (items = []) =>
  items.reduce((s, i) => s + (Number(i.amount) || 0), 0);

/** Minus sign goes before the currency symbol: -$5,177.87, never $-5,177.87. */
const signed = (symbol, n, locale, digits = 2) => {
  // To the cent first: a sum that picked up a crumb (95000.00000001) is still a whole amount.
  const one = 10 ** digits;
  const value = Math.round(Number(n || 0) * one) / one || 0;
  const body = Math.abs(value).toLocaleString(locale, {
    minimumFractionDigits: value % 1 ? digits : 0,
    maximumFractionDigits: digits,
  });
  return `${value < 0 && /[1-9]/.test(body) ? "-" : ""}${symbol}${body}`;
};

export const inr = (n) => signed("₹", n, "en-IN");

export const usd = (n) => signed("$", n, "en-US");

/** The words for an amount in any currency, in the same style as dollars and rupees. */
export function moneyIn(currency) {
  if (currency === "INR") return inr;
  const { symbol = "$" } = MONEY.get(currency) || {};
  return (n) => signed(symbol, n, "en-US", digitsOf(currency));
}

/** Shows a year's money in one currency, whichever country it is in. */
export function showIn(currency, year) {
  const money = moneyIn(currency);
  const rate = rateIn(year, currency);
  const value = (amountUsd) => (Number(amountUsd) || 0) * rate;
  return {
    value,
    usd: (amountUsd) => money(value(amountUsd)),
    /** An amount written in a country's own money. */
    from: (country, amount) => (currencyOf(country) === currency ? money(Number(amount) || 0) : money(((Number(amount) || 0) / rateFor(year, country)) * rate)),
    /** The same, in whole units, for totals and cards. */
    whole: (country, amount) => money(Math.round(currencyOf(country) === currency ? Number(amount) || 0 : ((Number(amount) || 0) / rateFor(year, country)) * rate)),
  };
}

export const pct = (part, whole) =>
  !whole ? "0%" : ((part / whole) * 100).toFixed(1) + "%";

const num = (v) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};

/**
 * Total savings from Transactions: (India income − India expenses) + (USA income − USA expenses), in USD.
 * Net = total − India invest $ − USA invest $ (from Investments).
 */
export function deriveSavings({
  indiaExpensesUsd = 0,
  indiaIncomeUsd = 0,
  usaExpensesUsd = 0,
  usaIncomeUsd = 0,
  indiaInvestUsd = 0,
  usaInvest = 0,
  moreSaved = 0,
  moreInvested = 0,
} = {}) {
  const totalSavings = Number(
    (
      num(indiaIncomeUsd) -
      num(indiaExpensesUsd) +
      num(usaIncomeUsd) -
      num(usaExpensesUsd) +
      num(moreSaved)
    ).toFixed(2)
  );
  const netSavingsExInvest = Number(
    (totalSavings - num(indiaInvestUsd) - num(usaInvest) - num(moreInvested)).toFixed(2)
  );
  return { totalSavings, netSavingsExInvest };
}

/**
 * Transaction net: expenses − income.
 * kind "expense" when expenses win, "income" when income wins, else "balanced".
 */
export function txnBalance(expenses, income) {
  const exp = num(expenses);
  const inc = num(income);
  const signed = Number((exp - inc).toFixed(2));
  if (signed > 0) {
    return { kind: "expense", amount: signed, expenses: exp, income: inc, signed };
  }
  if (signed < 0) {
    return {
      kind: "income",
      amount: Number((-signed).toFixed(2)),
      expenses: exp,
      income: inc,
      signed,
    };
  }
  return { kind: "balanced", amount: 0, expenses: exp, income: inc, signed: 0 };
}

/** The ways people spell them: Sadaqah, Sadqa, Sadqha, Sadka, Sadkha; Zakat, Zakaat, Zakah; Fitrah, Fitra, Fithra, Fitrana. */
const SADAQAH = /\bsada?[qk]h?ah?/, ZAKAT = /zaka+[th]/, FITRAH = /\bfith?rah?/, MOSQUE = /mosque|masjid/;
const CLEAR_GIVING = new RegExp(`${[SADAQAH, ZAKAT, FITRAH, MOSQUE].map((x) => x.source).join("|")}|donation|donate|^charity(?:,|$)`);
const GIVING_GROUP = /giving|gives|charit|donat|zakat|sada?q|religio|faith|islam|deen|mosque|masjid/i;
/** Someone who keeps a category in a group called Giving has said what it is, whatever its name. */
const ALL_GIVING = /\bgiving\b|charit|donation|zakat|\bsada?q/i;

/**
 * Map an expense line into a giving bucket.
 * Built-in ids, custom aliases (mask/maask/fitra), and label keywords all count —
 * so India expense lines still roll up when category was saved before Mosque/Fitrah existed.
 * A line from Daily carries its group. A clear name ("Mosque donation") is giving in any group; a word with
 * two meanings counts only inside a giving group: "Face mask" and "Charity shop clothes" are shopping.
 */
export function resolveGivingCategory(item) {
  const cat = String(item?.category || "")
    .toLowerCase()
    .trim();
  const label = String(item?.label || "").toLowerCase();
  const group = String(item?.group || "");

  if (cat === "zakat" || /^zakat($|-|_)/.test(cat)) return "zakat";
  if (cat === "fitrah" || /^(fitrah|fitra|fithra)($|-|_)/.test(cat)) return "fitrah";
  if (cat === "mosque" || /^(mosque|masjid|maask|mask)($|-|_)/.test(cat)) return "mosque";
  if (cat === "sadaqah" || /^(sadaqah|sadaqa|sadqa)($|-|_)/.test(cat)) return "sadaqah";
  if (cat === "donations" || /^(donation|donations|donate|charity)($|-|_)/.test(cat))
    return "donations";

  const inGiving = ALL_GIVING.test(group) && !/gift/i.test(group);
  // Label / weak-category fallback (other, blank, or giving-ish custom ids).
  const own = cat.replace(/^custom-/, "").replaceAll("-", " ");
  const weak = !cat || cat === "other" || CLEAR_GIVING.test(own) || /\bmask\b|maask|charity/.test(own);
  if (!inGiving && (!weak || (group && !GIVING_GROUP.test(group) && !CLEAR_GIVING.test(label)))) return null;
  if (ZAKAT.test(label)) return "zakat";
  if (FITRAH.test(label)) return "fitrah";
  if (/mosque|masjid|maask|\bmask\b/.test(label)) return "mosque";
  if (SADAQAH.test(label)) return "sadaqah";
  if (/donation|donate|charity|nonprofit|\bngo\b/.test(label)) return "donations";
  return inGiving ? "donations" : null;
}

const GIVING = ["zakat", "sadaqah", "mosque", "fitrah", "donations"];

/** The countries other than the USA and India, worked out the same way as India. */
function moreHomes(year) {
  return moreIn(year).map((country) => {
    const rate = rateFor(year, country);
    const [expense, income, invest] = ["expense", "income", "invest"].map((type) => sum(listFor(year, country, type)));
    const [expenseUsd, incomeUsd] = [expense / rate, income / rate];
    return {
      country, rate, expense, income, invest, expenseUsd, incomeUsd, investUsd: invest / rate,
      savings: Number((Number(incomeUsd.toFixed(2)) - Number(expenseUsd.toFixed(2))).toFixed(2)),
      txn: txnBalance(expense, income),
      giving: Object.fromEntries(GIVING.map((id) => [id, sum(listFor(year, country, "expense").filter((x) => resolveGivingCategory(x) === id))])),
    };
  });
}

export function yearMetrics(year) {
  const indiaInr = sum(year.items);
  const fx = Number(year.summary?.fxRate) || 1;
  const indiaUsd = indiaInr / fx;
  const incomeInr = sum(year.income);
  const incomeUsd = incomeInr / fx;
  const usaItemsUsd = sum(year.usaItems);
  const usaIncomeFromLines = sum(year.usaIncome);
  const indiaInvestInrFromLines = sum(year.indiaInvestItems);
  const usaInvestFromLines = sum(year.usaInvestItems);
  // Always use line lists (normalize migrates legacy summary into lines; empty list = 0).
  const usa = usaItemsUsd;
  const usaIncomeUsd = usaIncomeFromLines;
  const indiaInvestInr = indiaInvestInrFromLines;
  const indiaInvestUsd = indiaInvestInr / fx;
  const usaInvest = usaInvestFromLines;
  const indiaUsdRounded = Number(indiaUsd.toFixed(2));
  const indiaIncomeUsdRounded = Number(incomeUsd.toFixed(2));
  // Giving from India (₹) and USA ($) expense lines — match id, aliases, and labels.
  const givingCat = (list, id) =>
    sum((list || []).filter((i) => resolveGivingCategory(i) === id));
  const zakatInr = givingCat(year.items, "zakat");
  const sadaqahInr = givingCat(year.items, "sadaqah");
  const mosqueInr = givingCat(year.items, "mosque");
  const fitrahInr = givingCat(year.items, "fitrah");
  const donationsInr = givingCat(year.items, "donations");
  const zakatUsa = givingCat(year.usaItems, "zakat");
  const sadaqahUsa = givingCat(year.usaItems, "sadaqah");
  const mosqueUsa = givingCat(year.usaItems, "mosque");
  const fitrahUsa = givingCat(year.usaItems, "fitrah");
  const donationsUsa = givingCat(year.usaItems, "donations");
  const more = moreHomes(year);
  const also = (start, amount) => more.reduce((total, home) => total + amount(home), start);
  const given = (id, start) => also(start, (home) => home.giving[id] / home.rate);
  const zakatUsd = given("zakat", zakatInr / fx + zakatUsa);
  const sadaqahUsd = given("sadaqah", sadaqahInr / fx + sadaqahUsa);
  const mosqueUsd = given("mosque", mosqueInr / fx + mosqueUsa);
  const fitrahUsd = given("fitrah", fitrahInr / fx + fitrahUsa);
  const donationsUsd = given("donations", donationsInr / fx + donationsUsa);
  const spendPool = also(usa + indiaUsd, (home) => home.expenseUsd);
  const incomePool = also(incomeUsd + usaIncomeUsd, (home) => home.incomeUsd);
  const investPool = also(indiaInvestUsd + usaInvest, (home) => home.investUsd);
  const { totalSavings, netSavingsExInvest } = deriveSavings({
    indiaExpensesUsd: indiaUsdRounded,
    indiaIncomeUsd: indiaIncomeUsdRounded,
    usaExpensesUsd: usa,
    usaIncomeUsd,
    indiaInvestUsd,
    usaInvest,
    moreSaved: also(0, (home) => home.savings),
    moreInvested: also(0, (home) => home.investUsd),
  });
  const indiaTxn = txnBalance(indiaInr, incomeInr);
  const usaTxn = txnBalance(usa, usaIncomeUsd);
  // Country nets in USD (income − expenses) for charts / exports.
  const indiaSavings = Number((indiaIncomeUsdRounded - indiaUsdRounded).toFixed(2));
  const usaSavings = Number((usaIncomeUsd - usa).toFixed(2));
  return {
    indiaInr,
    indiaUsd,
    incomeInr,
    incomeUsd,
    usaItemsUsd,
    usaIncomeUsd,
    spendPool,
    incomePool,
    investPool,
    more,
    usa,
    zakatUsd,
    zakatInr,
    zakatUsa,
    sadaqahInr,
    sadaqahUsa,
    sadaqahUsd,
    mosqueInr,
    mosqueUsa,
    mosqueUsd,
    fitrahInr,
    fitrahUsa,
    fitrahUsd,
    donationsInr,
    donationsUsa,
    donationsUsd,
    givingUsd: zakatUsd + sadaqahUsd + mosqueUsd + fitrahUsd + donationsUsd,
    savings: totalSavings,
    usaSavings,
    indiaSavings,
    indiaInvestInr,
    indiaInvestUsd,
    usaInvest,
    indiaTxn,
    usaTxn,
    fx,
    net: netSavingsExInvest,
  };
}

/** One country's figures, the same shape for all of them. Amounts are in its own money, those ending in Usd in dollars. */
export function homeMetrics(m, country) {
  if (country === "US") {
    return { country, rate: 1, expense: m.usa, income: m.usaIncomeUsd, invest: m.usaInvest, expenseUsd: m.usa, incomeUsd: m.usaIncomeUsd, investUsd: m.usaInvest, savings: m.usaSavings, savedUsd: m.usaSavings, txn: m.usaTxn, giving: Object.fromEntries(GIVING.map((id) => [id, m[`${id}Usa`]])) };
  }
  if (country === "IN") {
    // savedUsd is exact: rounding to dollars first would be paise off in rupees, and not match Total.
    return { country, rate: m.fx, expense: m.indiaInr, income: m.incomeInr, invest: m.indiaInvestInr, expenseUsd: m.indiaUsd, incomeUsd: m.incomeUsd, investUsd: m.indiaInvestUsd, savings: m.indiaSavings, savedUsd: (m.incomeInr - m.indiaInr) / (m.fx || 1), txn: m.indiaTxn, giving: Object.fromEntries(GIVING.map((id) => [id, m[`${id}Inr`]])) };
  }
  const home = m.more.find((x) => x.country === country);
  if (home) return { ...home, savedUsd: (home.income - home.expense) / home.rate };
  return { country, rate: 1, expense: 0, income: 0, invest: 0, expenseUsd: 0, incomeUsd: 0, investUsd: 0, savings: 0, savedUsd: 0, txn: txnBalance(0, 0), giving: Object.fromEntries(GIVING.map((id) => [id, 0])) };
}

export function indiaFixedMonthly(state, yearId) {
  const year = state.years?.[String(yearId)] || state.years?.[yearId];
  const list = year?.indiaFixed || [];
  return list.reduce((total, item) => total + (Number(item.amount) || 0), 0);
}
