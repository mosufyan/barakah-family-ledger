/**
 * The Year page's lists look like Daily's: one section a month, newest first, each line with a
 * round icon, its name, a short detail and the amount. Shared with the iPhone through the core.
 */
import { ICONS } from "./daily/icons.js";
import { periodName } from "./daily/send.js";

/** Year categories drawn with Daily's icons instead of emoji. */
const BY_ID = {
  fixed: "arrow.uturn.backward", family: "figure.and.child.holdinghands", travel: "suitcase.fill", health: "cross.case.fill",
  gold: "star.fill", silver: "star.fill", shopping: "bag.fill", restaurants: "fork.knife", subscriptions: "play.rectangle.fill",
  "bank-fees": "building.columns.fill", "cc-annual-fees": "creditcard.fill", "itr-filing": "doc.text.fill", home: "house.fill",
  education: "graduationcap.fill", zakat: "moon.stars.fill", sadaqah: "hands.sparkles.fill", mosque: "moon.stars.fill",
  fitrah: "hands.sparkles.fill", donations: "heart.fill", income: "arrow.down.circle.fill", rent: "house.fill",
  electricity: "bolt.fill", water: "drop.fill", internet: "wifi", phone: "phone.fill", utilities: "bolt.fill",
  insurance: "umbrella.fill", repairs: "wrench.adjustable.fill", supplies: "shippingbox.fill", tax: "doc.text.fill",
  groceries: "cart.fill", coffee: "cup.and.saucer.fill", snacks: "takeoutbag.and.cup.and.straw.fill", fuel: "fuelpump.fill",
  taxi: "car.side.fill", transit: "tram.fill", parking: "parkingsign", flight: "airplane", car: "car.fill",
  clothes: "tshirt.fill", baby: "figure.and.child.holdinghands", haircut: "scissors", gifts: "gift.fill",
  cinema: "popcorn.fill", sports: "figure.run", holidays: "beach.umbrella.fill", hobby: "gamecontroller.fill",
  other: "tag.fill", stocks: "chart.line.uptrend.xyaxis", "mutual-funds": "chart.pie.fill", etf: "chart.bar.fill",
  bonds: "doc.text.fill", nps: "lock.fill", ppf: "lock.fill", pf: "lock.fill", crypto: "chart.line.uptrend.xyaxis",
  "401k": "lock.fill", ira: "lock.fill", "roth-ira": "lock.fill", hsa: "cross.case.fill", "529-plan": "graduationcap.fill", "health-insurance": "cross.case.fill",
  "term-insurance": "umbrella.fill", "critical-illness": "umbrella.fill", salary: "briefcase.fill", cashback: "creditcard.fill",
  bonus: "star.fill", "crypto-profit": "chart.line.uptrend.xyaxis", dividends: "chart.pie.fill", "tax-refund": "arrow.uturn.backward",
  interest: "building.columns.fill", refund: "arrow.uturn.backward", "stocks-profit": "chart.line.uptrend.xyaxis",
  "medical-claim": "cross.case.fill", cash: "banknote.fill", investments: "chart.line.uptrend.xyaxis",
  "hdfc-sanchay-plus": "umbrella.fill", deposits: "lock.fill", wallets: "creditcard.fill", "gold-jewelry": "star.fill",
  "silver-jewelry": "star.fill", sukuk: "doc.text.fill", reits: "house.fill", pension: "lock.fill", inventory: "shippingbox.fill",
  "business-cash": "briefcase.fill", receivables: "arrow.down.circle.fill", "property-sale": "house.fill", "loans-given": "arrow.uturn.backward",
  "deposits-back": "arrow.uturn.backward", "animals-sale": "pawprint.fill", "crops-rain": "leaf.fill", "crops-watered": "drop.fill",
  treasure: "star.fill", "debt-bills": "doc.text.fill", "debt-loans": "building.columns.fill", "debt-people": "arrow.uturn.backward",
  "cash-home": "banknote.fill", "stock-awards": "briefcase.fill",
};
/** Each fits the start of a word: "Pet care" is no car, and "Parents" no rent. */
const WORDS = [
  [/\b(?:pets?\b|vet\b|vets\b)/i, "pawprint.fill"],
  [/\b(?:grocer|food|super)/i, "cart.fill"], [/\b(?:restaurant|dining|eat)/i, "fork.knife"], [/\b(?:fuel|gas|petrol)/i, "fuelpump.fill"],
  [/\b(?:rent|house|home|mortgage)/i, "house.fill"], [/\b(?:travel|trip|flight|visa)/i, "suitcase.fill"], [/\b(?:health|medic|doctor|pharm)/i, "cross.case.fill"],
  [/\b(?:insur)/i, "umbrella.fill"], [/\b(?:shop|amazon|cloth)/i, "bag.fill"], [/\b(?:cars?\b|auto|uber|taxi)/i, "car.fill"], [/\b(?:school|tutor|educat|tuition)/i, "graduationcap.fill"],
  [/\b(?:gift)/i, "gift.fill"], [/\b(?:zakat|mosque)/i, "moon.stars.fill"], [/\b(?:sadaq|charit|donat)/i, "heart.fill"], [/\b(?:salary|pay|work)/i, "briefcase.fill"],
  [/\b(?:subscri|netflix|stream)/i, "play.rectangle.fill"], [/\b(?:phone|mobile)/i, "phone.fill"], [/\b(?:electric|power|utilit)/i, "bolt.fill"],
  [/\b(?:invest|stock|share|fund|crypto)/i, "chart.line.uptrend.xyaxis"], [/\b(?:coffee|cafe)/i, "cup.and.saucer.fill"], [/\b(?:baby|kid|child|family)/i, "figure.and.child.holdinghands"],
];

export const isSymbol = (name) => typeof name === "string" && ICONS.includes(name);

/** The icon for a line: the one Daily uses, else the Year category's, else a guess from its words. */
export function lineSymbol(item, categoryId) {
  if (isSymbol(item?.symbol)) return item.symbol;
  // A fixed cost says what it is in its name: "Internet" is wifi, not the fixed-cost arrow.
  const named = categoryId === "fixed" ? WORDS.find(([pattern]) => pattern.test(item?.label || ""))?.[1] || BY_ID[String(item?.label || "").trim().toLowerCase()] : "";
  if (named) return named;
  if (BY_ID[categoryId]) return BY_ID[categoryId];
  const words = `${item?.label || ""} ${categoryId || ""}`;
  return WORDS.find(([pattern]) => pattern.test(words))?.[1] || "tag.fill";
}

const PERIOD = /-(\d{4}(?:-(?:0[1-9]|1[0-2]))?)-Y?[^-]*$/;

/** "2026-03" for a line from Daily's March, "2026" for a whole year, "" for a line typed here. */
export function linePeriod(item) {
  if (typeof item?.period === "string" && /^\d{4}(-\d{2})?$/.test(item.period)) return item.period;
  if (!String(item?.id || "").startsWith("daily-")) return "";
  return PERIOD.exec(String(item.id))?.[1] || "";
}

/** A Daily line's own name without the month, which its section already says. */
export function lineTitle(item) {
  const label = String(item?.label || "Untitled");
  const period = linePeriod(item);
  const tail = period ? `, ${periodName(period)}` : "";
  return tail && label.endsWith(tail) && label.length > tail.length ? label.slice(0, -tail.length) : label;
}

/** Sections, newest month first; a whole year after its months; typed lines in one untitled section. */
export function monthSections(items) {
  const by = new Map();
  for (const item of items) {
    const key = linePeriod(item);
    if (!by.has(key)) by.set(key, []);
    by.get(key).push(item);
  }
  const rank = (key) => (key === "" ? "0" : key.length === 4 ? `${key}-00` : key);
  return [...by.entries()]
    .sort(([a], [b]) => (rank(b) > rank(a) ? 1 : rank(b) < rank(a) ? -1 : 0))
    .map(([key, rows]) => ({
      key,
      name: key === "" ? "" : key.length === 4 ? `Whole of ${key}` : periodName(key),
      rows: [...rows].sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0)),
      total: rows.reduce((sum, x) => sum + (Number(x.amount) || 0), 0),
    }));
}

/** One name however it is typed: "Food & drinks" is "Food and drinks". */
const oneName = (name) => String(name).toLowerCase().replace(/\s&\s/g, " and ").replace(/\s+/g, " ").trim();

/**
 * Groups, biggest first, as in Daily's breakdown: each with its categories, and each category with
 * its months, newest first. Two people's groups or categories with the same name are one. A line from Daily keeps its Daily group; a typed line goes under its
 * Year category. `fallback(item)` names that category: { name, color }.
 */
export function categorySections(items, fallback = () => ({ name: "Other", color: "" })) {
  const amount = (x) => Number(x.amount) || 0;
  const groups = new Map();
  for (const item of items) {
    const typed = fallback(item) || {};
    const groupName = String(item.group || typed.name || "Other");
    const tint = item.tint || typed.color || "#6B7FA8";
    const groupKey = oneName(groupName);
    if (!groups.has(groupKey)) groups.set(groupKey, { name: groupName, tint, total: 0, cats: new Map() });
    const group = groups.get(groupKey);
    const name = lineTitle(item);
    const key = oneName(name);
    if (!group.cats.has(key)) group.cats.set(key, { name, symbol: lineSymbol(item, item.category), total: 0, rows: [], typed: [] });
    const cat = group.cats.get(key);
    cat.total += amount(item);
    group.total += amount(item);
    const period = linePeriod(item);
    // A line typed in Family has no month. It is kept by its id, so it can be changed or deleted from here too.
    if (!period) cat.typed.push({ id: item.id, amount: amount(item) });
    else cat.rows.push({ id: item.id, period, name: period.length === 4 ? `Whole of ${period}` : periodName(period), amount: amount(item) });
  }
  const all = [...groups.values()].reduce((sum, g) => sum + g.total, 0);
  const newest = (a, b) => (b.period > a.period ? 1 : b.period < a.period ? -1 : 0);
  return [...groups.values()]
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
    .map((g) => ({
      name: g.name, tint: g.tint, total: g.total, share: all > 0 ? g.total / all : 0,
      cats: [...g.cats.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)).map((c) => ({ ...c, rows: c.rows.sort(newest) })),
    }));
}

/**
 * A year of one list beside the year before it, for Family's dashboards.
 * Lines with a month fill `months` and `before`. Fixed costs and whole-year lines have none, so when the
 * year has no months at all `parts` compares it line by line instead. `loose` is what no month can show.
 */
export function yearCompare(items, earlier, { year, thisMonth, thisYear }) {
  const amount = (x) => Number(x.amount) || 0;
  const spread = (rows, id) => {
    const months = new Array(12).fill(0);
    let loose = 0;
    for (const row of rows) {
      const period = linePeriod(row);
      if (period.length === 7 && period.startsWith(`${id}-`)) months[Number(period.slice(5)) - 1] += amount(row);
      else loose += amount(row);
    }
    return { months, loose, total: rows.reduce((sum, x) => sum + amount(x), 0), monthly: months.some((x) => x !== 0) };
  };
  const now = spread(items, year);
  const then = spread(earlier, year - 1);
  const monthly = now.monthly || (!items.length && then.monthly);
  const by = new Map();
  if (!monthly) {
    for (const [side, rows] of [["now", items], ["before", earlier]]) for (const row of rows) {
      const name = lineTitle(row);
      const key = name.trim().toLowerCase();
      if (!by.has(key)) by.set(key, { name, now: 0, before: 0 });
      by.get(key)[side] += amount(row);
    }
  }
  const parts = [...by.values()].sort((a, b) => Math.max(b.now, b.before) - Math.max(a.now, a.before) || a.name.localeCompare(b.name));
  // Part way through this year, the fair comparison is the same months of last year.
  const partial = year === thisYear && thisMonth < 12 && monthly && !now.loose && !then.loose;
  const beforeByNow = partial ? then.months.slice(0, thisMonth).reduce((a, b) => a + b, 0) : then.total;
  return {
    monthly, months: now.months, before: then.months, loose: now.loose, looseBefore: then.loose,
    total: now.total, totalBefore: then.total, gap: now.total - beforeByNow, upTo: partial ? thisMonth : 12,
    unfinished: year === thisYear ? thisMonth - 1 : -1,
    parts: parts.length > 7 ? [...parts.slice(0, 6), parts.slice(6).reduce((sum, x) => ({ ...sum, now: sum.now + x.now, before: sum.before + x.before }), { name: `${parts.length - 6} more`, now: 0, before: 0 })] : parts,
  };
}

/** The comparison in words, the same on the website and the iPhone. `say` words an amount. */
export function compareWords(c, year, say) {
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  if (!c.totalBefore) return `Nothing to compare in ${year - 1}`;
  const when = c.upTo === 12 ? `in ${year - 1}` : c.upTo === 1 ? `in January ${year - 1}` : `from January to ${months[c.upTo - 1]} ${year - 1}`;
  return Math.abs(c.gap) < 1 ? `The same as ${when}` : `${say(Math.abs(c.gap))} ${c.gap > 0 ? "more" : "less"} than ${when}`;
}
/** What the monthly bars leave out, said plainly. Empty when they show everything. */
export function looseWords(c, year, say) {
  if (!c.monthly) return "";
  const said = [[c.loose, year], [c.looseBefore, year - 1]].filter(([x]) => Math.abs(x) >= 1).map(([x, y]) => `${say(x)} in ${y}`);
  return said.length ? `Not in the bars, as it has no month: ${said.join(" and ")}.` : "";
}
