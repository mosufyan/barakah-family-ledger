import { categoryMap, categoryMeta, guessCategory } from "./categories.js";
import { homeMetrics, pct, sum, yearMetrics } from "./calc.js";
import { homeName, homesOf, kindFor, listFor, placesOf } from "./homes.js";
import { categorySections } from "./yearList.js";

/** A country keeps its colour wherever it is drawn. */
const HOME_COLORS = { US: "#3A7BD5", IN: "#E09A2B" };
const MORE_COLORS = ["#2FB79A", "#7B5CC4", "#E0664C", "#C75F93", "#5B63A8", "#5F9A46", "#4F8FBF", "#6B7FA8"];
export function placeColor(homes, country) {
  if (HOME_COLORS[country]) return HOME_COLORS[country];
  const others = homes.filter((x) => !HOME_COLORS[x]);
  return MORE_COLORS[Math.max(0, others.indexOf(country)) % MORE_COLORS.length];
}
export const homeColor = (state, country) => placeColor(homesOf(state), country);

const nothingIn = (m) => !m.incomePool && !m.spendPool && !m.savings && !m.investPool;
/** Ten times as much, or more, is not shown as a percentage. */
export const MOST_CHANGE = 1000;

export function yearOverYear(state, yearId) {
  const years = Object.keys(state.years).sort();
  const idx = years.indexOf(String(yearId));
  if (idx <= 0) return null;
  const cur = yearMetrics(state.years[years[idx]]);
  const prev = yearMetrics(state.years[years[idx - 1]]);
  // Percent change with abs(baseline) so improving from more-negative reads as "up".
  // Zero→positive = +100; zero→negative = -100 (not +100 from a truthy negative).
  // A year with almost nothing in it has nothing to compare with: "up 18842%" tells no one anything.
  const empty = nothingIn(cur);
  const delta = (a, b) => {
    // A new year with nothing in it yet has not fallen by 100%.
    if (empty) return null;
    const cur = Number(a);
    const prev = Number(b);
    if (!Number.isFinite(cur) || !Number.isFinite(prev)) return null;
    if (prev === 0) {
      if (cur === 0) return 0;
      return cur > 0 ? 100 : -100;
    }
    const change = ((cur - prev) / Math.abs(prev)) * 100;
    return Math.abs(change) >= MOST_CHANGE ? null : change;
  };
  const savingsRateOf = (m) => {
    const income = m.incomePool;
    if (!(income > 0) || !Number.isFinite(m.savings)) return null;
    const rate = (m.savings / income) * 100;
    return Number.isFinite(rate) ? rate : null;
  };
  const expenseRateOf = (m) => {
    const income = m.incomePool;
    const spent = m.spendPool;
    if (!(income > 0) || !Number.isFinite(spent)) return null;
    const rate = (spent / income) * 100;
    return Number.isFinite(rate) ? rate : null;
  };
  const investRateOf = (m) => {
    const income = m.incomePool;
    if (!(income > 0) || !Number.isFinite(m.investPool)) return null;
    const rate = (m.investPool / income) * 100;
    return Number.isFinite(rate) ? rate : null;
  };
  const givingRateOf = (m) => {
    const income = m.incomePool;
    if (!(income > 0) || !Number.isFinite(m.givingUsd)) return null;
    const rate = (m.givingUsd / income) * 100;
    return Number.isFinite(rate) ? rate : null;
  };
  const curRate = savingsRateOf(cur);
  const prevRate = savingsRateOf(prev);
  const curExpenseRate = expenseRateOf(cur);
  const prevExpenseRate = expenseRateOf(prev);
  const curInvestRate = investRateOf(cur);
  const prevInvestRate = investRateOf(prev);
  const curGivingRate = givingRateOf(cur);
  const prevGivingRate = givingRateOf(prev);
  const indiaIncomePct = delta(cur.incomeUsd, prev.incomeUsd);
  const usaSavingsPct = delta(cur.usaSavings, prev.usaSavings);
  const snapshotParts = [indiaIncomePct, usaSavingsPct].filter((v) => Number.isFinite(v));
  const snapshotPct = snapshotParts.length
    ? snapshotParts.reduce((a, b) => a + b, 0) / snapshotParts.length
    : null;
  /** Each country's own changes, by its code. */
  const homes = Object.fromEntries(homesOf(state).map((country) => {
    const [now, before] = [homeMetrics(cur, country), homeMetrics(prev, country)];
    return [country, {
      income: delta(now.incomeUsd, before.incomeUsd), expense: delta(now.expenseUsd, before.expenseUsd),
      savings: delta(now.savings, before.savings), invest: delta(now.investUsd, before.investUsd),
    }];
  }));
  return {
    homes,
    prevYear: years[idx - 1],
    indiaPct: delta(cur.indiaUsd, prev.indiaUsd),
    usaPct: delta(cur.usa, prev.usa),
    spentPct: delta(cur.spendPool, prev.spendPool),
    incomePct: delta(
      cur.incomePool,
      prev.incomePool
    ),
    indiaIncomePct,
    usaSavingsPct,
    snapshotPct,
    zakatPct: delta(cur.zakatUsd, prev.zakatUsd),
    sadaqahPct: delta(cur.sadaqahUsd, prev.sadaqahUsd),
    mosquePct: delta(cur.mosqueUsd, prev.mosqueUsd),
    fitrahPct: delta(cur.fitrahUsd, prev.fitrahUsd),
    donationsPct: delta(cur.donationsUsd, prev.donationsUsd),
    givingPct: delta(cur.givingUsd, prev.givingUsd),
    savingsPct: delta(cur.savings, prev.savings),
    savingsRatePct:
      curRate == null || prevRate == null ? null : delta(curRate, prevRate),
    expenseRatePct:
      curExpenseRate == null || prevExpenseRate == null
        ? null
        : delta(curExpenseRate, prevExpenseRate),
    investPct: delta(cur.investPool, prev.investPool),
    investRatePct:
      curInvestRate == null || prevInvestRate == null
        ? null
        : delta(curInvestRate, prevInvestRate),
    givingRatePct:
      curGivingRate == null || prevGivingRate == null
        ? null
        : delta(curGivingRate, prevGivingRate),
    indiaSavingsPct: delta(cur.indiaSavings, prev.indiaSavings),
    usaIncomePct: delta(cur.usaIncomeUsd, prev.usaIncomeUsd),
    indiaInvestPct: delta(cur.indiaInvestUsd, prev.indiaInvestUsd),
    usaInvestPct: delta(cur.usaInvest, prev.usaInvest),
    netPct: delta(cur.net, prev.net),
  };
}

/** Rent is nearly always the biggest, so the dashboard leaves it out and shows what varies. */
const RENT = /\b(rent|mortgage|housing)\b/i;
export const isRent = (item) => ["rent", "housing", "mortgage"].includes(item?.category) || RENT.test(String(item?.label || ""));

export function topDrivers(year, limit = 3, country = "IN") {
  const spent = homeMetrics(yearMetrics(year), country).expense;
  return [...listFor(year, country, "expense")]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, limit)
    .map((item) => ({
      ...item,
      share: pct(item.amount, spent),
      categoryId: item.category || "other",
      category: categoryMap[item.category] || categoryMap.other,
    }));
}

/**
 * Each category's own biggest lines, the category with the biggest one first. Rent is left out.
 * A line from Daily is a month of its category; one typed in Family is a single cost.
 */
export function topByCategory(year, country, { categories = 8, lines = 3, fallback } = {}) {
  const items = listFor(year, country, "expense").filter((item) => !isRent(item));
  return categorySections(items, fallback)
    .flatMap((group) => group.cats.map((cat) => ({
      name: cat.name, symbol: cat.symbol, color: group.tint, total: cat.total,
      lines: [...cat.rows, ...cat.typed.map((x) => ({ ...x, name: "Added in Family" }))].filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, lines),
    })))
    .filter((cat) => cat.lines.length)
    .sort((a, b) => b.lines[0].amount - a.lines[0].amount || a.name.localeCompare(b.name))
    .slice(0, categories);
}

/**
 * What each category of a country's expenses came to, biggest first. Given the household's own categories, each has
 * its own name, and the ones that no longer exist are added up as Other.
 */
export function categoryBreakdown(year, country = "IN", customCategories = null) {
  const metaOf = (id) => (customCategories ? categoryMeta(kindFor(country, "expense"), id, "other", customCategories) : categoryMap[id] || categoryMap.other);
  const spent = homeMetrics(yearMetrics(year), country).expense;
  const buckets = {};
  listFor(year, country, "expense").forEach((item) => {
    const given = item.category || guessCategory(item.label || "") || "other";
    const id = customCategories ? metaOf(given).id : given;
    buckets[id] = (buckets[id] || 0) + (Number(item.amount) || 0);
  });
  return Object.entries(buckets)
    .map(([id, amount]) => ({
      id,
      amount,
      share: pct(amount, spent),
      meta: metaOf(id),
    }))
    .sort((a, b) => b.amount - a.amount);
}

/**
 * USD buckets for “where the money goes” charts.
 * Disjoint partition of income: expenses | invest | net cash
 * (not expenses + savings + invest — savings already includes invest + net).
 */
export function moneyAllocation(year) {
  const m = yearMetrics(year);
  const expenses = m.spendPool;
  return [
    { id: "expenses", label: "Expenses", amount: expenses, color: "#E0664C" },
    { id: "invest", label: "Investments", amount: m.investPool, color: "#7B5CC4" },
    { id: "net", label: "Net cash", amount: Math.max(m.net, 0), color: "#2FB79A" },
  ].filter((x) => x.amount > 0);
}

/**
 * Savings + investment composition in USD.
 * Country nets (income − expenses) + invest slices — no separate net-cash slice,
 * which would overlap india/usa nets (net ≈ indiaSavings + usaSavings − invest).
 */
export function wealthMix(year) {
  const m = yearMetrics(year);
  return [
    { id: "usa-save", label: "USA net", amount: Math.max(m.usaSavings, 0), color: "#2FB79A" },
    { id: "india-save", label: "India net", amount: Math.max(m.indiaSavings, 0), color: "#E09A2B" },
    { id: "india-invest", label: "India invest", amount: m.indiaInvestUsd, color: "#C75F93" },
    { id: "usa-invest", label: "USA invest", amount: m.usaInvest, color: "#3A7BD5" },
    ...m.more.flatMap((home, i) => [
      { id: `${home.country}-save`, label: `${homeName(home.country)} net`, amount: Math.max(home.savings, 0), color: MORE_COLORS[(2 * i + 1) % MORE_COLORS.length] },
      { id: `${home.country}-invest`, label: `${homeName(home.country)} invest`, amount: home.investUsd, color: MORE_COLORS[(2 * i + 4) % MORE_COLORS.length] },
    ]),
  ].filter((x) => x.amount > 0);
}

export function savingsRate(year) {
  const m = yearMetrics(year);
  const incomeTotal = m.incomePool;
  if (!(incomeTotal > 0) || !Number.isFinite(m.savings)) return null;
  const rate = (m.savings / incomeTotal) * 100;
  return Number.isFinite(rate) ? rate : null;
}

/** Expenses as a share of total household income (every country), in percent. */
export function expenseRate(year) {
  const m = yearMetrics(year);
  const incomeTotal = m.incomePool;
  const spent = m.spendPool;
  if (!(incomeTotal > 0) || !Number.isFinite(spent)) return null;
  const rate = (spent / incomeTotal) * 100;
  return Number.isFinite(rate) ? rate : null;
}

/** Investments as a share of total household income (every country), in percent. */
export function investRate(year) {
  const m = yearMetrics(year);
  const incomeTotal = m.incomePool;
  if (!(incomeTotal > 0) || !Number.isFinite(m.investPool)) return null;
  const rate = (m.investPool / incomeTotal) * 100;
  return Number.isFinite(rate) ? rate : null;
}

/** Giving (Zakat + Sadaqah + Mosque + Fitrah [+ Donations]) as a share of income. */
export function givingRate(year) {
  const m = yearMetrics(year);
  const incomeTotal = m.incomePool;
  if (!(incomeTotal > 0) || !Number.isFinite(m.givingUsd)) return null;
  const rate = (m.givingUsd / incomeTotal) * 100;
  return Number.isFinite(rate) ? rate : null;
}

export function fixedBudgetStatus(state, yearId) {
  const yearFixed = state.years?.[String(yearId)] || state.years?.[yearId];
  const monthly = (yearFixed?.indiaFixed || []).reduce(
    (s, i) => s + (Number(i.amount) || 0),
    0
  );
  const annual = monthly * 12;
  const year = state.years[yearId];
  const fixedLine = (year?.items || [])
    .filter((i) => /fixed/i.test(i.label) || i.category === "fixed")
    .reduce((s, i) => s + (Number(i.amount) || 0), 0);
  return { monthly, annual, booked: fixedLine, variance: fixedLine - annual };
}

/** One short year-over-year sentence for the dashboard hero (and exports). */
export function insightNarrative(state, yearId) {
  const yoy = yearOverYear(state, yearId);
  if (!yoy) {
    return "Add an earlier year to see how this year compares.";
  }
  if (nothingIn(yearMetrics(state.years[String(yearId)]))) return `Nothing has been added to ${yearId} yet.`;
  const word = (pct) => (pct >= 0 ? "up" : "down");
  const abs = (pct) => Math.abs(pct).toFixed(0);
  const { usa, india, more } = placesOf(state);
  // Lead with the biggest absolute swing among spend / savings / giving.
  const candidates = [
    ...(india ? [{ key: "India spend", pct: yoy.indiaPct }] : []),
    ...(usa ? [{ key: "USA spend", pct: yoy.usaPct }] : []),
    ...more.map((x) => ({ key: `${homeName(x)} spend`, pct: yoy.homes[x].expense })),
    { key: "savings", pct: yoy.savingsPct },
    { key: "giving", pct: yoy.givingPct },
  ].filter((c) => Number.isFinite(c.pct));
  if (!candidates.length) {
    return `${yoy.prevYear} has too little in it to compare with.`;
  }
  candidates.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
  const top = candidates[0];
  const second = candidates[1];
  if (second && Math.abs(second.pct) >= 5) {
    return `Compared with ${yoy.prevYear}, ${top.key} is ${word(top.pct)} ${abs(top.pct)}% and ${second.key} is ${word(second.pct)} ${abs(second.pct)}%.`;
  }
  return `Compared with ${yoy.prevYear}, ${top.key} is ${word(top.pct)} ${abs(top.pct)}%.`;
}

export { sum };
