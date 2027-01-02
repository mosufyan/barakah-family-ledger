/**
 * One person's everyday money: its shape, its changes and its sums.
 * The iPhone app has the same rules in DailyBook.swift: change both together.
 * scripts/test-daily-web.sh in the iPhone app checks one against the other.
 */
import { usualColors } from "../pageColors.js";
import { INVEST_CATEGORIES } from "../categories.js";
import { countryName, currencyOf, digitsOf, homeOf, MONEY } from "../countries.js";
import { addDays, daysBetween, inPeriod, makeDay, monthLength, nextTime, partsOf, periodLength } from "./day.js";

export const KINDS = { spending: "Spending", cash: "Cash", savings: "Savings", investing: "Investments", retirement: "Retirement", children: "Children", debt: "Debt", other: "Other" };
/** Kinds whose money is put aside, not for everyday spending: moving money into one counts as moved to savings. */
export const PUT_ASIDE = ["savings", "investing", "retirement", "children"];
/** Kinds that can hold cash and investments together, such as a brokerage account. */
export const HOLDS_CASH = ["investing", "retirement", "children"];
/** What a wallet's worth is made of, when its owner said how much is cash: the cash, and what is in investments. */
export function cashSplit(wallet, balance) {
  if (!HOLDS_CASH.includes(wallet.kind) || !(wallet.cash >= 0)) return null;
  const cash = Math.min(wallet.cash, Math.max(0, balance));
  return { cash, inside: Math.max(0, balance - cash) };
}
export const FLOWS = { expense: "Expenses", income: "Income", savings: "Savings" };
export const TYPES = { expense: "Expense", income: "Income", transfer: "Transfer" };
export const INSIGHTS = { daily: "Daily budget", breakdown: "Budget breakdown", projection: "Projection" };
export const GREY = "#6B7FA8";
/** Greys saved by earlier versions, drawn in slate blue so a chart never has a grey slice. */
const OLD_GREYS = new Set(["#7A868C", "#5B6B6C", "#8A959B", "#8A949A", "#808080"]);
export const lively = (color) => (!color || OLD_GREYS.has(color.toUpperCase()) ? GREY : color);
/** What a wallet can hold, by the names Barakah's investments use. */
export const INVESTING = new Map(INVEST_CATEGORIES.map((c) => [c.id, c.label]));

/** The kind of investment a wallet's name points to, for one that is being marked. */
const GUESSES = [["roth-ira", /\broth\b/], ["529-plan", /\b529\b|college sav/], ["401k", /\b401\s?\(?k/], ["ira", /\bira\b/], ["hsa", /\bhsa\b/], ["crypto", /crypto|bitcoin|\bbtc\b/], ["gold", /\bgold\b/], ["silver", /\bsilver\b/],
  ["ppf", /\bppf\b/], ["pf", /\be?pf\b/], ["nps", /\bnps\b/], ["mutual-funds", /mutual|\bmf\b|\bsip\b/], ["etf", /\betfs?\b/], ["bonds", /\bbonds?\b/], ["stocks", /stock|share|broker|robinhood|etrade|zerodha|\b[ib]a\b/]];
export const investingGuess = (name) => GUESSES.find(([, words]) => words.test(String(name).toLowerCase()))?.[0] ?? "other";

/** Half away from zero, as the iPhone rounds. */
const whole = (value) => Math.sign(value) * Math.round(Math.abs(value));
export const cents = (value) => whole(value * 100) / 100 || 0;
/** To the smallest coin a currency has: 0.01 of a dollar, 0.001 of a Kuwaiti dinar, one yen. */
export const coins = (money, value) => whole(value * 10 ** digitsOf(money)) / 10 ** digitsOf(money) || 0;
/** Money counted in lakh and crore. */
const LAKHS = new Set(["INR", "PKR", "BDT", "NPR"]);
const formats = new Map();
function format(money, digits) {
  const key = `${LAKHS.has(money)}${digits}`;
  if (!formats.has(key)) formats.set(key, new Intl.NumberFormat(LAKHS.has(money) ? "en-IN" : "en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }));
  return formats.get(key);
}
export const symbolOf = (money) => MONEY.get(money)?.symbol ?? `${money}\u00a0`;

/** "$1,234.50", "-₹1,20,000" */
export function moneyText(money, amount, decimals = true) {
  const digits = decimals ? digitsOf(money) : 0;
  const shown = digits ? coins(money, amount) : whole(amount);
  return (shown < 0 ? "-" : "") + symbolOf(money) + format(money, digits).format(Math.abs(shown));
}

/** "$2.7K", for a day in the calendar. */
export function shortMoney(money, amount) {
  const size = Math.abs(amount);
  const sign = (amount < 0 ? "-" : "") + symbolOf(money);
  const cut = (value, unit) => sign + value.toFixed(value < 9.95 ? 1 : 0).replace(/\.0$/, "") + unit;
  if (LAKHS.has(money)) {
    if (size >= 9_995_000) return cut(size / 10_000_000, "Cr");
    if (size >= 99_950) return cut(size / 100_000, "L");
  } else if (size >= 999_500) return cut(size / 1_000_000, "M");
  return size >= 999.5 ? cut(size / 1000, "K") : sign + size.toFixed(0);
}

/** An amount as it is typed, with a little adding up: "12.50+3−1". Null when there is no number. */
/** The most one typed amount can be: ten whole digits, as on the iPhone. Larger figures break every page they show on. */
export const MOST_TYPED = 9_999_999_999.99;

/**
 * What a typed amount comes to, or null when it cannot be read. Sums work ("12.50+3"), and so do
 * digits from other scripts (١٢ or １２). "1.2.3" is a slip, not a sum, and is refused.
 * A comma with one or two digits after it is a decimal point ("12,50", "1.234,56"); any other sits between thousands or lakhs.
 */
export function typedValue(text, money = "USD") {
  const sum = typedNumber(text);
  return sum === null ? null : coins(money, sum);
}
/** The same before it is rounded to coins, for a rate. */
export function typedNumber(text) {
  const plain = String(text).normalize("NFKC").replace(/\p{Nd}/gu, (digit) => String(Number.parseInt(digit, 10) >= 0 ? digit : digitOf(digit)))
    .replace(/[\s\p{Sc}]/gu, "").replaceAll("−", "-")
    .replace(/(?<![\d.,])(\d{1,3}(?:\.\d{3})+|\d+),(\d{1,2})(?![\d.,])/g, (_, units, part) => `${units.replaceAll(".", "")}.${part}`).replaceAll(",", "");
  const one = "(?:\\d+\\.?\\d*|\\.\\d+)";
  if (!new RegExp(`^[+-]?${one}(?:[+-]${one})*$`).test(plain)) return null;
  const sum = plain.match(/[+-]?(\d+\.?\d*|\.\d+)/g).reduce((total, part) => total + Number(part), 0);
  return Math.abs(sum) <= MOST_TYPED ? sum : null;
}

/** A digit of any script as 0 to 9: each script's ten digits sit in a row from its zero. */
function digitOf(digit) {
  const code = digit.codePointAt(0);
  for (let zero = code; zero > code - 10; zero -= 1) if (!/\p{Nd}/u.test(String.fromCodePoint(zero - 1))) return String(code - zero);
  return digit;
}

/* ---------- Investing wallets ---------- */

/** Income an investment makes by itself, by its category's name. It is gain, never money put in. */
const GROWN = /\b(?:interest|dividends?|profits?|capital gains?|investments?|investing)\b/i;
export const isGrowth = (name) => GROWN.test(name ?? "");
/** A share as people read it: "10%", "12.5%", "under 0.1%". */
export function shareText(share) {
  const tenths = whole(Math.abs(share) * 1000);
  return tenths ? `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(tenths / 10)}%` : share ? "under 0.1%" : "0%";
}
/** Gain, loss or neither, for its word, its arrow and its colour. */
export const gainWord = (gain) => (gain > 0 ? "Gain" : gain < 0 ? "Loss" : "No change");
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Updated 12 Dec 2026", or nothing when the day is not known. */
export function updatedText(day) {
  if (!day) return "";
  const [y, m, d] = partsOf(day);
  return `Updated ${d} ${SHORT_MONTHS[m - 1]} ${y}`;
}
/** What a gain's share is a share of, for a sentence: cash that waits is left out once it is known. */
export const shareOf = (x) => `of what you ${x.cost == null ? "put in" : "invested"}`;
/** "2 of 5 wallets have what you put in", when some do not. */
export const knownText = ({ known, count }) => (known < count ? `${known} of ${count} wallets ${known === 1 ? "has" : "have"} what you put in` : "");
/** The same for how much of it is cash. Nothing when no wallet says. */
export const cashText = ({ cashKnown, count }) => (cashKnown && cashKnown < count ? `${cashKnown} of ${count} wallets ${cashKnown === 1 ? "says" : "say"} how much is cash. The rest counts as invested.` : "");
/** A book that takes the place of another just as it is: what it does not say about its investing wallets is taken out, not kept. */
export const justAsItIs = (book) => ({ ...book, wallets: book.wallets.map((w) => ({ ...w, start: w.start ?? null, valuedOn: w.valuedOn ?? null, yearCash: w.yearCash ?? null })), settings: { ...book.settings, invest: book.settings.invest ?? null, zakat: book.settings.zakat ?? null } });
/** What one transaction adds to the money put into a wallet: transfers and income that is not the investment's own. Spending there, such as a fee, is not taken off. */
export function putInBy(book, entry, id, arrived) {
  let sum = 0;
  if (entry.type === "transfer") {
    if (entry.to === id) sum += arrived(entry);
    if (entry.wallet === id) sum -= entry.amount;
  } else if (entry.type === "income" && entry.wallet === id && !isGrowth(categoryOf(book, entry.category)?.name)) sum = entry.amount;
  return sum;
}

export const newId = () => crypto.randomUUID().replaceAll("-", "").slice(0, 14);

/* ---------- Finding things ---------- */

const by = (id) => (item) => item.id === id;
export const walletOf = (book, id) => book.wallets.find(by(id));
export const categoryOf = (book, id) => book.categories.find(by(id));
export const groupOf = (book, categoryId) => {
  const category = categoryOf(book, categoryId);
  return category && book.groups.find(by(category.group));
};
export const titleOf = (book, entry) => entry.note || categoryOf(book, entry.category)?.name || TYPES[entry.type];
export const openWallets = (book) => book.wallets.filter((w) => !w.archived);
export const openCategories = (book) => book.categories.filter((c) => !c.removed);

/** What a wallet's form shows for its balance. A debt shows what is still to pay; a wallet that becomes one owes what it showed. */
export const shownBalance = (was, kind, balance) => (kind !== "debt" ? balance : was === "debt" ? -balance || 0 : Math.abs(balance));
/** The balance a form's amount stands for, or null when that is what the wallet has already. */
export function wantedBalance(kind, amount, balance) {
  const wanted = kind === "debt" ? -amount : amount;
  return wanted === balance ? null : wanted;
}

/* ---------- Countries ---------- */

export const countryOf = (wallet) => wallet.country ?? homeOf(wallet.currency);
/** The countries someone chose, and any other their wallets are in. */
export function countriesOf(book) {
  const all = new Set([...(book.settings.countries ?? []), ...book.wallets.map(countryOf)]);
  return all.size ? [...all] : [homeOf(book.settings.currency)];
}
/** A section made before there were countries belongs to the one that uses the totals' currency. */
const plainCountry = (book) => countriesOf(book).find((c) => currencyOf(c) === book.settings.currency) ?? countriesOf(book)[0];
export const sectionCountry = (book, section) => section.country ?? plainCountry(book);

/** Units of each currency for one dollar. A number is the household's rupee rate alone. */
export const rateFor = (rates, money) => {
  if (money === "USD") return 1;
  const given = typeof rates === "number" ? (money === "INR" ? rates : 0) : rates?.[money];
  return given > 0 ? given : money === "INR" && typeof rates === "number" ? 1 : MONEY.get(money)?.about ?? 1;
};
export const exchange = (rates, amount, from, to) => (from === to ? amount : (amount / rateFor(rates, from)) * rateFor(rates, to));

/** One section's limits in its own country's money. */
const homeLines = (book, section, rates) => (section.country ? section.lines : section.lines.map((x) => ({ ...x, amount: exchange(rates, x.amount, book.settings.currency, currencyOf(sectionCountry(book, section))) })));

/** Writes down each country, so choosing another currency for totals moves nothing. */
export function settle(book, rates) {
  const list = countriesOf(book);
  for (const section of book.budget.sections) {
    const country = sectionCountry(book, section);
    section.lines = homeLines(book, section, rates).map((x) => ({ ...x, amount: coins(currencyOf(country), x.amount) }));
    section.country = country;
  }
  for (const wallet of book.wallets) wallet.country = countryOf(wallet);
  book.settings.countries = list;
}

/** What one country holds: its wallets, everything that touched them, and its limits. No country is everything. */
function inside(book, country, rates) {
  const single = (s) => ({ ...s, lines: s.lines.map((x) => ({ ...x, amount: exchange(rates, x.amount, currencyOf(s.country), book.settings.currency) })) });
  if (!country) return book.budget.sections.some((s) => s.country) ? { ...book, budget: { ...book.budget, sections: book.budget.sections.map((s) => (s.country ? single(s) : s)) } } : book;
  const wallets = book.wallets.filter((w) => countryOf(w) === country);
  const ids = new Set(wallets.map((w) => w.id));
  const here = (x) => ids.has(x.wallet) || (x.type === "transfer" && ids.has(x.to));
  return {
    ...book, wallets, entries: book.entries.filter(here), bills: book.bills.filter(here),
    budget: { ...book.budget, sections: book.budget.sections.filter((s) => sectionCountry(book, s) === country).map((s) => ({ ...s, lines: homeLines(book, s, rates) })) },
    settings: { ...book.settings, currency: currencyOf(country) },
  };
}

/** What the Saved view counts as one: income less spending. */
export const SAVED = "saved";
/** The one category every transfer has. */
export const TRANSFER = "transfer";
/**
 * A transfer only moves money between your own wallets: it is never income, spending or a saving.
 * Every transfer and repeating transfer gets the Transfer category, made if the book has none.
 * Safe to run on every save.
 */
export function transfersAsTransfers(book) {
  let category = book.categories.find((c) => c.id === TRANSFER);
  if (!category) {
    // A book already at its limits is left as it is rather than made unsaveable.
    if (book.categories.length >= 500) return book;
    let group = book.groups.find((g) => g.type === "savings");
    if (!group) {
      if (book.groups.length >= 60) return book;
      const ids = new Set(book.groups.map((g) => g.id));
      group = { id: ids.has("savings") ? "transfers" : "savings", name: "Savings and transfers", color: "#3D7A9A", type: "savings" };
      book.groups.push(group);
    }
    category = { id: TRANSFER, name: "Transfer", group: group.id, icon: "arrow.left.arrow.right" };
    book.categories.push(category);
  }
  delete category.removed;
  for (const entry of [...book.entries, ...book.bills]) if (entry.type === "transfer") entry.category = TRANSFER;
  book.settings.transferCategory = TRANSFER;
  return book;
}

/**
 * Budget is income less spending: moving money between your own wallets never changes it.
 * Books made before this took off money moved to savings and debts by default, so they are
 * switched off once; turning either back on in budget settings stays on.
 */
export function plainBudget(book) {
  if (book.budget.plain) return book;
  Object.assign(book.budget, { savings: false, debt: false, plain: true });
  return book;
}

/** Every rule a saved book is brought up to, on the server and in both apps. */
export const upgradeDaily = (book) => plainBudget(transfersAsTransfers(book));

/** Where a new entry starts. */
export function usualWallet(book, country = "") {
  const open = openWallets(book).filter((w) => !country || countryOf(w) === country);
  return open.find(by(book.settings.wallet)) || open.find((w) => w.kind === "spending") || open[0];
}
export function usualCategory(book, type) {
  if (type === "transfer") return TRANSFER;
  const wanted = book.settings[type === "expense" ? "expenseCategory" : type === "income" ? "incomeCategory" : "transferCategory"];
  const open = openCategories(book);
  return (open.find(by(wanted)) || open.find((c) => c.group === categoryOf(book, wanted)?.group) || open[0])?.id ?? wanted;
}
/** The most characters a transaction's note can hold. The server refuses a longer one. */
export const NOTE_MOST = 200;

/**
 * What to say beside a field as it nears its limit, so nothing is cut without the person seeing it.
 * Nothing until the last 20 characters. `cut` is for a paste that did not all fit.
 */
export function countWords(length, most = NOTE_MOST, cut = false) {
  if (cut) return `Only the first ${most} characters fit. The rest was left out.`;
  if (length >= most) return `${most} of ${most} characters. A note can't be longer.`;
  const left = most - length;
  return left <= 20 ? `${left} ${left === 1 ? "character" : "characters"} left` : "";
}

/** Categories used most in the last 200 entries of a kind. */
export function frequent(book, type, most = 8) {
  const counts = new Map();
  book.entries.filter((e) => e.type === type).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, 200)
    .forEach((e) => counts.set(e.category, (counts.get(e.category) || 0) + 1));
  return openCategories(book).filter((c) => counts.has(c.id))
    .sort((a, b) => counts.get(b.id) - counts.get(a.id) || (a.name < b.name ? -1 : 1)).slice(0, most);
}

/* ---------- Changes. Each one can safely be made twice. ---------- */

export function put(list, item) {
  const place = list.findIndex(by(item.id));
  if (place < 0) list.push(item);
  else list[place] = item;
}

/** Shows totals in another currency. With one country, the plan's limits are converted to it. */
export function showIn(book, currency, rates) {
  const from = book.settings.currency;
  if (currency === from) return;
  if (countriesOf(book).length > 1) settle(book, rates);
  else for (const section of book.budget.sections) {
    const own = section.country ? currencyOf(section.country) : from;
    for (const line of section.lines) line.amount = coins(currency, exchange(rates, line.amount, own, currency));
    delete section.country;
  }
  book.settings.currency = currency;
}

/**
 * Takes a wallet away with its entries. Money that moved to or from another wallet stays counted there,
 * in that wallet's own currency; a transfer still waiting for its day never happened, so it counts nowhere.
 */
export function removeWallet(book, id, today, rates) {
  if (!walletOf(book, id)) return;
  const { hasCounted, arrived } = dailySums(book, rates, today);
  const moved = new Map();
  for (const entry of book.entries.filter((e) => e.type === "transfer" && hasCounted(e))) {
    if (entry.to === id) plus(moved, entry.wallet, -entry.amount);
    if (entry.wallet === id) plus(moved, entry.to, arrived(entry));
  }
  // What was put into the other wallet keeps that money too, now that no transfer says it.
  for (const wallet of book.wallets) if (moved.has(wallet.id)) {
    for (const part of ["opening", "start"]) if (wallet[part] != null) wallet[part] = coins(wallet.currency, wallet[part] + moved.get(wallet.id));
  }
  const other = (x) => x.wallet !== id && x.to !== id;
  book.entries = book.entries.filter(other);
  book.bills = book.bills.filter(other);
  book.wallets = book.wallets.filter((w) => w.id !== id);
  if (book.settings.wallet === id) delete book.settings.wallet;
}

/** The entry a bill makes. The same id on every device, so two of them cannot add it twice. */
export function billEntry(bill, day) {
  const { repeats: _r, start: _s, next: _n, ...entry } = bill;
  return { ...entry, id: `${bill.id}-${day}`, date: day, bill: bill.id };
}
/** Adds every bill that has come due, and moves each on to its next day. */
/**
 * Whether a transaction is in the wallets on `today`. One dated later waits for its day,
 * unless it was added with "Add now", the way Buddy does it.
 */
export const countsBy = (entry, today) => entry.date <= today || entry.now === true;

export function postBills(book, today) {
  for (const bill of book.bills) {
    for (let left = 800; bill.next <= today && left > 0; left--) {
      put(book.entries, billEntry(bill, bill.next));
      bill.next = nextTime(bill.repeats, bill.next, bill.start);
    }
  }
}
export const hasDueBills = (book, today) => book.bills.some((b) => b.next <= today);

/** Every insight once, whatever an older version saved. */
export const insightsOf = (budget) => [...budget.order.filter((x) => INSIGHTS[x]), ...Object.keys(INSIGHTS).filter((x) => !budget.order.includes(x))];

/* ---------- Sums ---------- */

const plus = (map, key, amount) => map.set(key, (map.get(key) || 0) + amount);
const total = (list, of) => list.reduce((sum, x) => sum + of(x), 0);
const bigger = (a, b) => b.amount - a.amount || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

/**
 * The figures on every page.
 * @param {object} whole
 * @param {number | Record<string, number>} rates how much one US dollar buys: rupees alone, or every currency
 * @param {string} today
 * @param {string} [chosen] one country, in its own money. Without it, everything in the currency chosen for totals.
 */
export function dailySums(whole, rates, today, chosen = "") {
  const countries = countriesOf(whole);
  const country = countries.length > 1 && countries.includes(chosen) ? chosen : "";
  const mixed = countries.length > 1 && !country;
  const book = inside(whole, country, rates);
  const rate = rateFor(rates, "INR");
  const first = (list) => new Map([...list].reverse().map((x) => [x.id, x]));
  // Names and currencies of wallets elsewhere are still needed for money that crossed a border.
  const [wallets, categories, groups] = [whole.wallets, book.categories, book.groups].map(first);
  const here = new Set(book.wallets.map((w) => w.id));
  const currency = book.settings.currency;
  const moneyOf = (id) => wallets.get(id)?.currency ?? currency;
  const convert = (amount, from, to) => exchange(rates, amount, from, to);
  // A month that has ended uses that month's average rate, so its totals stay put; balances use today's.
  const now = today.slice(0, 7);
  const ratesOn = (date) => {
    const month = typeof date === "string" && date.slice(0, 7) < now ? rates?.months?.[date.slice(0, 7)] : null;
    return month && typeof rates === "object" ? { ...rates, ...month } : rates;
  };
  // A year whose rate is set in Family uses that rate, so both show the same totals.
  const yearsOn = (date) => {
    const own = typeof date === "string" && typeof rates === "object" ? rates?.years?.[date.slice(0, 4)] : null;
    return own ? { ...ratesOn(date), ...own } : ratesOn(date);
  };
  const convertOn = (date, amount, from, to) => exchange(yearsOn(date), amount, from, to);
  // What reached a wallet is part of its balance, so a rate set later never moves it.
  const arrived = (entry) => entry.toAmount ?? exchange(ratesOn(entry.date), entry.amount, moneyOf(entry.wallet), moneyOf(entry.to));
  /** Money that came from another country counts as what arrived. */
  const cameIn = (entry) => Boolean(country) && entry.type === "transfer" && !here.has(entry.wallet);
  const worth = (entry) => (cameIn(entry) ? convertOn(entry.date, arrived(entry), moneyOf(entry.to), currency) : convertOn(entry.date, entry.amount, moneyOf(entry.wallet), currency));
  const kindOf = (id) => (country && !here.has(id) ? undefined : wallets.get(id)?.kind);
  // Money put aside is savings whether it waits in a savings wallet or is invested.
  const isKind = (id, kind) => (kind === "savings" ? PUT_ASIDE.includes(kindOf(id)) : kindOf(id) === kind);
  const moved = (entry, kind) => {
    if (entry.type !== "transfer") return 0;
    const into = isKind(entry.to, kind);
    return into === isKind(entry.wallet, kind) ? 0 : into ? worth(entry) : -worth(entry);
  };
  /** Money put into savings or investing wallets, less what was taken out again. */
  const saved = (entry) => moved(entry, "savings");

  /** Each wallet's balance today, in its own currency. Entries dated later wait for their day, unless added now. */
  const balances = () => {
    const all = new Map([...wallets].map(([id, w]) => [id, w.opening]));
    const add = (id, amount) => all.has(id) && all.set(id, all.get(id) + amount);
    for (const entry of book.entries) {
      if (!countsBy(entry, today)) continue;
      add(entry.wallet, entry.type === "income" ? entry.amount : -entry.amount);
      if (entry.type === "transfer" && entry.to) add(entry.to, arrived(entry));
    }
    return all;
  };
  /**
   * Investing, retirement and children wallets: what was put in, what it is worth now, its cash and its gain.
   * `each` has every wallet in its own currency; the rest is all of them together, at today's rates, in this page's currency.
   * What nobody said stays null: it is never guessed, and never counted as nothing.
   * Cash that waits is not invested: `stake` is the worth without it, `cost` what was put in without it, and the gain is a
   * part of that cost, since cash neither gains nor loses. Where the cash is not known, all of it counts as invested.
   * `known` is how many of `count` wallets have what was put in, `cashKnown` how many say how much is cash.
   */
  const investing = (list = book.wallets) => {
    const all = balances();
    const own = list.filter((w) => HOLDS_CASH.includes(w.kind));
    const put = new Map(own.filter((w) => w.start != null).map((w) => [w.id, w.start]));
    if (put.size) for (const entry of book.entries) {
      if (countsBy(entry, today)) for (const id of new Set([entry.wallet, entry.to])) if (put.has(id)) put.set(id, put.get(id) + putInBy(book, entry, id, arrived));
    }
    const figures = (money, worth, putIn, split, waiting = split?.cash ?? 0) => {
      const gain = putIn === null ? null : coins(money, coins(money, worth) - coins(money, putIn));
      // With nothing invested now, or more waiting than was put in, there is no cost to say.
      const spent = gain === null ? 0 : coins(money, coins(money, putIn) - coins(money, waiting));
      const part = split ? (coins(money, worth - waiting) > 0 ? spent : 0) : spent;
      return { putIn: putIn === null ? null : coins(money, putIn), gain, percent: part > 0 ? gain / part : null, cost: split && part > 0 ? part : null, cash: split ? coins(money, split.cash) : null, inside: split ? coins(money, split.inside) : null };
    };
    const each = new Map(own.map((w) => {
      const worth = coins(w.currency, all.get(w.id) || 0);
      const split = cashSplit(w, worth);
      return [w.id, { worth, stake: coins(w.currency, worth - (split?.cash ?? 0)), ...figures(w.currency, worth, put.get(w.id) ?? null, split), updated: w.valuedOn ?? null }];
    }));
    const sum = (some, key) => total(some, (w) => convert(each.get(w.id)[key] ?? 0, w.currency, currency));
    const [said, split] = [own.filter((w) => put.has(w.id)), own.filter((w) => each.get(w.id).cash !== null)];
    return {
      each, count: own.length, known: said.length, cashKnown: split.length, worth: coins(currency, sum(own, "worth")), stake: coins(currency, sum(own, "stake")),
      ...figures(currency, sum(said, "worth"), said.length ? sum(said, "putIn") : null, split.length ? { cash: sum(split, "cash"), inside: sum(split, "inside") } : null, sum(said, "cash")),
    };
  };
  /**
   * One kind of wallet, or net worth across all of them. `everything` also counts wallets left out of net worth,
   * such as retirement, but never Other ones: money already sent or paid out is gone, not held.
   */
  const netWorth = (kind, everything = false) => {
    const all = balances();
    const counts = (w) => w.inNetWorth || (everything && w.kind !== "other");
    return total(book.wallets.filter((w) => counts(w) && (!kind || w.kind === kind)), (w) => convert(all.get(w.id) || 0, w.currency, currency));
  };
  /**
   * Every wallet of a kind, and how much of that is left out of net worth. Cash that waits in Investments counts as Cash:
   * `waiting` is how much moved there. Retirement and Children keep theirs, since it is not free to spend.
   */
  const kindTotal = (kind) => {
    const all = balances();
    const of = (list) => total(list, (w) => convert(all.get(w.id) || 0, w.currency, currency));
    const list = book.wallets.filter((w) => w.kind === kind);
    const waits = (some) => total(some, (w) => convert(cashSplit(w, all.get(w.id) || 0)?.cash ?? 0, w.currency, currency));
    const ready = ["cash", "investing"].includes(kind) ? book.wallets.filter((w) => w.kind === "investing") : [];
    const [moved, movedOut] = [ready, ready.filter((w) => !w.inNetWorth)].map((some) => (kind === "cash" ? 1 : -1) * waits(some));
    return { all: of(list) + moved, outside: of(list.filter((w) => !w.inNetWorth)) + movedOut, waiting: Math.abs(moved) };
  };

  /** Whether an entry is in the totals yet: its day has come, or it was added now. Every total here asks this. */
  const hasCounted = (entry) => countsBy(entry, today);
  /** Everything dated in a period, with what still waits for its day, for lists. */
  const entriesIn = (period) => book.entries.filter((e) => inPeriod(period, e.date));
  const totals = (entries) => {
    const sum = { income: 0, expenses: 0 };
    for (const entry of entries.filter(hasCounted)) {
      if (entry.type === "income") sum.income += worth(entry);
      if (entry.type === "expense") sum.expenses += worth(entry);
    }
    return { ...sum, left: sum.income - sum.expenses };
  };

  /** Where money went, biggest first: groups with their categories inside. */
  const slices = (entries, flow) => {
    // Saved is income less spending, shown as one figure, so it has no slices (the iPhone app does the same).
    if (flow === "savings") return [];
    const sums = new Map();
    for (const entry of entries) if (entry.type === flow && hasCounted(entry)) plus(sums, entry.category, worth(entry));
    const byGroup = new Map();
    for (const [id, amount] of sums) {
      const category = categories.get(id);
      const key = category?.group ?? "";
      if (!byGroup.has(key)) byGroup.set(key, []);
      byGroup.get(key).push({ id, name: category?.name ?? "Other", icon: category?.icon ?? "tag.fill", color: lively(groups.get(key)?.color), amount, parts: [] });
    }
    return [...byGroup].map(([id, items]) => {
      const parts = items.sort(bigger);
      return { id, name: groups.get(id)?.name ?? "Other", icon: parts[0].icon, color: parts[0].color, amount: total(parts, (p) => p.amount), parts };
    }).filter((x) => x.amount > 0.004).sort(bigger);
  };

  /** What had been spent by the end of each day. Money added now for a later day is spent today. */
  const running = (period) => {
    const days = new Array(periodLength(period)).fill(0);
    for (const entry of entriesIn(period)) if (entry.type === "expense" && hasCounted(entry)) days[daysBetween(period.start, entry.date > today && today >= period.start ? today : entry.date)] += worth(entry);
    let sum = 0;
    return days.map((amount) => (sum += amount));
  };
  /** The same for a usual period: the mean of earlier ones since the first entry. */
  const usual = (period, earlier) => {
    const start = book.entries.reduce((least, e) => (!least || e.date < least ? e.date : least), "");
    const all = start ? earlier.filter((p) => p.start >= start || inPeriod(p, start)).map(running) : [];
    if (!all.length) return [];
    return Array.from({ length: periodLength(period) }, (_, day) => total(all, (one) => one[Math.min(day, one.length - 1)]) / all.length);
  };

  /** Bills and entries dated ahead, soonest first. */
  const upcoming = (days) => {
    const end = addDays(today, days);
    const list = book.entries.filter((e) => !countsBy(e, today) && e.date <= end).map((entry) => ({ entry, bill: null }));
    for (const bill of book.bills) {
      for (let day = bill.next; day <= end; day = nextTime(bill.repeats, day, bill.start)) if (day > today) list.push({ entry: billEntry(bill, day), bill });
    }
    const key = (x) => `${x.entry.date} ${x.entry.id}`;
    return list.sort((a, b) => (key(a) < key(b) ? -1 : 1));
  };

  /** What an entry adds to spending, income or savings, and what it is listed under. */
  /** For "savings", what was saved: income less spending. Transfers never count. */
  const counts = (entry, flow) => (flow === "savings" ? (entry.type === "income" ? worth(entry) : entry.type === "expense" ? -worth(entry) : 0) : entry.type === flow ? worth(entry) : 0);
  const place = (entry, flow) => (flow === "savings" ? SAVED : entry.category);

  /** A calendar year next to the one before it, up to today. `only` is one category or savings wallet. */
  const year = (wanted, flow, only) => {
    const sum = { months: new Array(12).fill(0), before: new Array(12).fill(0), beforeByNow: 0, count: 0 };
    const [thisYear, month, day] = partsOf(today);
    const cut = wanted === thisYear ? makeDay(wanted - 1, month, Math.min(day, monthLength(wanted - 1, month))) : makeDay(wanted - 1, 12, 31);
    for (const entry of book.entries) {
      const [y, m] = partsOf(entry.date);
      if (!countsBy(entry, today) || (y !== wanted && y !== wanted - 1)) continue;
      const amount = counts(entry, flow);
      if (amount === 0 || (only != null && place(entry, flow) !== only)) continue;
      if (y === wanted) {
        sum.months[m - 1] += amount;
        sum.count += 1;
      } else {
        sum.before[m - 1] += amount;
        if (entry.date <= cut) sum.beforeByNow += amount;
      }
    }
    const add = (list) => total(list, (x) => x);
    return { ...sum, total: add(sum.months), totalBefore: add(sum.before) };
  };
  const years = [...new Set([partsOf(today)[0], ...book.entries.filter((e) => countsBy(e, today)).map((e) => partsOf(e.date)[0])])].sort((a, b) => b - a);

  /** What was moved into each wallet of a country, less what was moved out, in the money of the country. */
  const movedInto = (code, wantedYear, month) => {
    const sums = new Map();
    const home = currencyOf(code);
    const here = (id) => { const w = wallets.get(id); return w && countryOf(w) === code ? w : null; };
    for (const entry of whole.entries) {
      const [y, m] = partsOf(entry.date);
      if (entry.type !== "transfer" || !countsBy(entry, today) || y !== wantedYear || (month && m !== month)) continue;
      const [from, to] = [here(entry.wallet), here(entry.to)];
      if (to) plus(sums, to.id, convertOn(entry.date, arrived(entry), to.currency, home));
      if (from) plus(sums, from.id, -convertOn(entry.date, entry.amount, from.currency, home));
    }
    return new Map([...sums].map(([id, amount]) => [id, coins(home, amount)]));
  };

  /** What counts today, by year and by month. Family asks for every month of every year, so it is sorted out once. */
  let dated = null;
  const datedIn = (wantedYear, month) => {
    if (!dated) {
      dated = new Map();
      for (const entry of whole.entries) {
        if (!countsBy(entry, today)) continue;
        const [y, m] = partsOf(entry.date);
        for (const key of [`${y}`, `${y}-${m}`]) (dated.get(key) ?? dated.set(key, []).get(key)).push(entry);
      }
    }
    return dated.get(month ? `${wantedYear}-${month}` : `${wantedYear}`) ?? [];
  };
  /** The investment a wallet counts as in Family: as marked, or by a kind that puts money aside to grow. */
  const investKind = (w) => (w ? w.invest ?? (GROWS.includes(w.kind) ? investingGuess(w.name) : undefined) : undefined);
  /**
   * How much more cash waits in a wallet than when a year began, in its own money. Money that came in there as income,
   * such as a dividend, was never waiting to be invested, so what stayed of it is left out. Null when either figure was never typed.
   */
  const cashRise = (w, year) => {
    const on = (y) => w.yearCash?.find((x) => x.year === y)?.cash ?? null;
    const [began, ended] = [on(year), year === Number(now.slice(0, 4)) ? cashSplit(w, balances().get(w.id) || 0)?.cash ?? null : on(year + 1)];
    if (began === null || ended === null) return null;
    const income = datedIn(year).reduce((sum, e) => (e.type === "income" && e.wallet === w.id ? sum + e.amount : sum), 0);
    const rise = ended - began;
    return rise - Math.min(income, Math.max(0, rise));
  };
  /**
   * What went into one country's investments, by kind and by wallet, in its money. `countOf` says how each wallet counts
   * (src/daily/familyInvest.js): one that is picked by hand or not counted is a wallet like any other here. Without it every one counts all.
   * @returns {{ kinds: Map<string, { amount: number }>, wallets: Map<string, number>, unknown: Set<string> }} unknown: wallets whose waiting cash could not be taken out
   */
  const investMoves = (code, wantedYear, month, marked = null, countOf = null) => {
    // A wallet marked as an investment, or one whose kind puts money aside to grow.
    const how = (w) => countOf?.(w) ?? "all";
    const kindOf = (w) => {
      const kind = w && marked ? marked.get(w.id) : investKind(w);
      return kind && ["all", "invested"].includes(how(w)) ? kind : undefined;
    };
    const home = currencyOf(code);
    const here = (id) => { const w = wallets.get(id); return w && countryOf(w) === code ? w : null; };
    const [kinds, each, unknown] = [new Map(), new Map(), new Set()];
    const add = (w, kind, amount) => {
      kinds.set(kind, { amount: (kinds.get(kind)?.amount ?? 0) + amount });
      plus(each, w.id, amount);
    };
    for (const entry of datedIn(wantedYear, month)) {
      if (entry.type !== "transfer") continue;
      const [from, to] = [here(entry.wallet), here(entry.to)];
      const [out, into] = [kindOf(from), kindOf(to)];
      // Moving money from one investment to another invests nothing new, unless cash waited in one of them.
      if (out && into && how(from) !== "invested" && how(to) !== "invested") continue;
      if (into) add(to, into, convertOn(entry.date, arrived(entry), to.currency, home));
      if (out) add(from, out, -convertOn(entry.date, entry.amount, from.currency, home));
    }
    if (countOf && !month) for (const w of whole.wallets) {
      if (countryOf(w) !== code || !kindOf(w) || how(w) !== "invested") continue;
      const rise = cashRise(w, wantedYear);
      const last = `${wantedYear}-12-31`;
      if (rise === null) unknown.add(w.id);
      else if (rise) add(w, kindOf(w), -convertOn(last < today ? last : today, rise, w.currency, home));
    }
    return { kinds, wallets: each, unknown };
  };
  /**
   * One total for each category, from the wallets in one country and in its money. No month is the whole year.
   * Investments are what was moved into wallets marked as one, less what came out again.
   * `marked` says which wallets those are while someone is still choosing: a kind for each wallet id.
   */
  const sendLines = (type, code, wantedYear, month, marked = null, countOf = null) => {
    const sums = new Map();
    const home = currencyOf(code);
    const here = (id) => { const w = wallets.get(id); return w && countryOf(w) === code ? w : null; };
    if (type === "invest") for (const [kind, { amount }] of investMoves(code, wantedYear, month, marked, countOf).kinds) sums.set(kind, amount);
    else for (const entry of datedIn(wantedYear, month)) {
      if (entry.type === type && here(entry.wallet)) plus(sums, entry.category, convertOn(entry.date, entry.amount, moneyOf(entry.wallet), home));
    }
    const groupFor = (id) => groups.get(categories.get(id)?.group);
    if (type === "invest") return [...sums].map(([id, amount]) => ({ category: `invest-${id}`, name: INVESTING.get(id) ?? "Other", group: "", groupName: "Investments", groupColor: "#5B63A8", icon: "chart.line.uptrend.xyaxis", amount: coins(home, amount) }))
      .filter((x) => x.amount > 0).sort((a, b) => bigger(a, b) || (a.category < b.category ? -1 : 1));
    return [...sums].map(([id, amount]) => ({ category: id, name: categories.get(id)?.name ?? "Other", group: categories.get(id)?.group ?? "", groupName: groupFor(id)?.name ?? "", groupColor: groupFor(id)?.color ?? "", icon: categories.get(id)?.icon ?? "", amount: coins(home, amount) }))
      .filter((x) => x.amount > 0).sort((a, b) => bigger(a, b) || (a.category < b.category ? -1 : 1));
  };

  /** Each country's plan in its own money, then together. */
  const together = (period) => {
    const list = entriesIn(period).filter((e) => !e.off && hasCounted(e));
    const each = countries.map((code) => {
      const own = dailySums(whole, rates, today, code);
      return { code, now: own.progress(period), into: (amount) => convert(amount, own.currency, currency) };
    });
    const sections = each.flatMap(({ code, now, into }) => now.sections.map((s) => ({
      ...s, country: code, name: `${s.name}, ${countryName(code)}`, planned: into(s.planned), spent: into(s.spent),
      lines: s.lines.map((x) => ({ ...x, planned: into(x.planned), spent: into(x.spent), left: into(x.left) })),
    })));
    const extra = new Map();
    for (const { now, into } of each) for (const x of now.others) plus(extra, x.category, into(x.spent));
    const others = [...extra].map(([category, amount]) => ({ category, planned: 0, spent: amount, left: -amount })).sort((a, b) => b.spent - a.spent || (a.category < b.category ? -1 : 1));
    return finish(period, list, sections, others);
  };
  /** How a budget month is going. */
  const progress = (period) => {
    if (!country && countries.length > 1) return together(period);
    const rules = book.budget;
    const list = entriesIn(period).filter((e) => !e.off && hasCounted(e));
    const spent = new Map();
    for (const entry of list) if (entry.type === "expense") plus(spent, entry.category, worth(entry));
    const sections = rules.sections.map((section) => {
      const lines = section.lines.map((line) => ({ category: line.category, planned: line.amount, spent: spent.get(line.category) || 0, left: line.amount - (spent.get(line.category) || 0) }));
      return { id: section.id, name: section.name, fixed: section.fixed, lines, planned: total(lines, (x) => x.planned), spent: total(lines, (x) => x.spent) };
    });
    const planned = new Set(rules.sections.flatMap((s) => s.lines).map((x) => x.category));
    const others = !rules.other ? [] : [...spent].filter(([id]) => !planned.has(id)).map(([category, amount]) => ({ category, planned: 0, spent: amount, left: -amount }))
      .sort((a, b) => b.spent - a.spent || (a.category < b.category ? -1 : 1));
    return finish(period, list, sections, others);
  };
  const finish = (period, list, sections, others) => {
    const rules = book.budget;
    const [fixedOnes, changing] = [sections.filter((s) => s.fixed), sections.filter((s) => !s.fixed)];
    const unused = (some) => total(some.flatMap((s) => s.lines), (x) => Math.max(0, x.left));
    const now = {
      sections, others,
      income: totals(list).income,
      // Taking money back out of savings is not extra money to spend this month.
      savings: rules.savings ? Math.max(0, total(list, saved)) : 0,
      debt: rules.debt ? total(list, (e) => moved(e, "debt")) : 0,
      // Shown for information: money moved into and back out of savings and investing.
      toSavings: total(list, (e) => Math.max(0, saved(e))), fromSavings: total(list, (e) => Math.max(0, -saved(e))),
      daysLeft: today > period.end ? 0 : daysBetween(today > period.start ? today : period.start, period.end) + 1,
      other: total(others, (x) => x.spent), planned: total(sections, (s) => s.planned),
      fixed: total(fixedOnes, (s) => s.spent), variable: total(changing, (s) => s.spent),
    };
    now.spent = now.fixed + now.variable + now.other;
    /** Income less spending, and less anything the budget settings say to take off. */
    now.left = now.income - now.savings - now.debt - now.spent - unused(fixedOnes);
    now.perDay = now.daysLeft > 0 ? Math.max(0, now.left) / now.daysLeft : 0;
    /** How the period ends if every plan is used up in full. */
    now.projection = now.left - unused(changing);
    return now;
  };

  return {
    book, whole, rate, rates, country, countries, today, currency, cameIn, moneyOf, convert, convertOn, investKind, worth, arrived, saved, balances, investing, netWorth, hasCounted, entriesIn, totals, slices, running, usual, upcoming,
    counts, place, year, years, sendLines, investMoves, movedInto, progress, kindTotal,
    // With every country together the amounts are converted, so cents and paise would only be noise.
    text: (amount) => moneyText(currency, amount, book.settings.decimals && !mixed),
    total: (amount) => moneyText(currency, amount, !book.settings.roundTotals && book.settings.decimals && !mixed),
    short: (amount) => shortMoney(currency, amount),
    entryText: (entry) => (cameIn(entry) ? moneyText(moneyOf(entry.to), arrived(entry), book.settings.decimals) : moneyText(moneyOf(entry.wallet), entry.amount, book.settings.decimals)),
  };
}

const SENT = ["income", "expense", "invest"];
/** What one country has for the family ledger, for a year or one month of it. Investments go in by themselves once their person chose how they count. */
export const sendAsks = (sums, country, year, month, marked = null) => SENT.filter((type) => type !== "invest" || !sums.whole.settings.invest?.some((x) => x.country === country)).map((type) => ({
  country, type, period: month ? `${year}-${String(month).padStart(2, "0")}` : String(year), lines: sums.sendLines(type, country, year, month || undefined, marked),
}));
/** Wallets whose money is put aside to grow: what goes in, less what comes out, is invested. */
export const GROWS = ["investing", "retirement", "children"];

/**
 * Everything Barakah's years show, from Daily: for every country with a wallet and every year with an entry,
 * income and expenses for all twelve months (one added now can be dated ahead, and taken out again), and investments for the whole year (a month can take out more than it puts in).
 * Lines typed in Barakah's own lists for those years give way to Daily's.
 * @param {(country: string, year: number, wallet: object) => string} [countOf] how each wallet's investments count
 */
export function barakahAsks(book, sums, countOf = null) {
  const years = [...new Set(book.entries.filter((e) => countsBy(e, sums.today)).map((e) => partsOf(e.date)[0]))].sort((a, b) => b - a);
  const countries = [...new Set(book.wallets.map(countryOf).filter(Boolean))].sort();
  return countries.flatMap((country) => years.flatMap((y) => {
    const months = Array.from({ length: 12 }, (_, i) => i + 1);
    const flows = months.flatMap((m) => ["income", "expense"].map((type) => ({
      country, type, period: `${y}-${String(m).padStart(2, "0")}`, lines: sums.sendLines(type, country, y, m),
    })));
    return [...flows, { country, type: "invest", period: String(y), lines: sums.sendLines("invest", country, y, undefined, null, countOf && ((w) => countOf(country, y, w))) }];
  })).map((ask) => ({ ...ask, replaceTyped: true }));
}
/** Turns "Keep Family up to date" on for a country, with what was chosen when it was checked. */
export function keepSending(book, { country, from, skip = [], to = {} }) {
  const before = book.settings.sends?.find((x) => x.country === country);
  const list = Object.entries(to).map(([category, id]) => ({ category, to: id }));
  stopSending(book, country);
  book.settings.sends = [...(book.settings.sends ?? []), {
    country, from: Math.min(from, before?.from ?? from), ...(skip.length ? { skip: [...skip] } : {}), ...(list.length ? { to: list } : {}),
  }];
}
export function stopSending(book, country) {
  const rest = (book.settings.sends ?? []).filter((x) => x.country !== country);
  if (rest.length) book.settings.sends = rest;
  else delete book.settings.sends;
}

/* ---------- A new book ---------- */

const START = [
  ["home", "Housing", "#DDA033", "expense", "rent|Rent|house.fill electricity|Electricity|bolt.fill water|Water|drop.fill internet|Internet|wifi phone|Phone|iphone utilities|Utilities|wrench.adjustable.fill insurance|Insurance|umbrella.fill repairs|Repairs|hammer.fill supplies|Home_supplies|shippingbox.fill tax|Taxes|building.columns.fill"],
  ["food", "Food and drinks", "#4F8FBF", "expense", "groceries|Groceries|basket.fill restaurant|Restaurants|fork.knife coffee|Coffee|cup.and.saucer.fill snacks|Snacks|birthday.cake.fill"],
  ["transport", "Transport", "#8C6BB8", "expense", "fuel|Fuel|fuelpump.fill taxi|Taxi|car.fill transit|Public_transport|tram.fill parking|Parking|parkingsign flight|Flights|airplane car|Car_costs|car.side.fill"],
  ["life", "Lifestyle", "#E0664C", "expense", "shopping|Shopping|cart.fill clothes|Clothes|tshirt.fill health|Health|cross.case.fill baby|Baby|figure.and.child.holdinghands education|Education|book.fill haircut|Haircut|scissors gifts|Gifts_given|gift.fill"],
  ["fun", "Entertainment", "#C75F93", "expense", "subscriptions|Subscriptions|play.rectangle.fill cinema|Cinema|popcorn.fill sports|Sports|figure.run travel|Holidays|beach.umbrella.fill hobby|Hobbies|paintpalette.fill"],
  ["giving", "Giving", "#5F9A46", "expense", "zakat|Zakat|moon.stars.fill sadaqah|Sadaqah|hands.sparkles.fill mosque|Mosque|moon.stars.fill fitrah|Fitrah|hands.sparkles.fill qurbani|Qurbani|moon.stars.fill charity|Charity|heart.fill"],
  ["misc", "Everything else", "#6B7FA8", "expense", "other|Other|tag.fill fees|Bank_fees|percent"],
  ["income", "Income", "#2FB79A", "income", "income|Income|arrow.down.circle.fill salary|Salary|briefcase.fill bonus|Bonus|star.fill cashback|Cashback|creditcard.fill interest|Interest|percent dividends|Dividends|chart.pie.fill profit|Stock_profit|chart.line.uptrend.xyaxis refund|Refund|arrow.uturn.backward received|Gifts_received|gift.fill"],
  ["savings", "Savings and transfers", "#3D7A9A", "savings", "savings|Savings|banknote.fill transfer|Transfer|arrow.left.arrow.right invest|Investing|chart.bar.fill"],
];

/** Everyday categories to start from. Each can be changed or removed. */
export function freshBook() {
  const one = (text, group) => {
    const [id, name, icon] = text.split("|");
    return { id, name: name.replaceAll("_", " "), group, icon };
  };
  return {
    version: 1, wallets: [],
    groups: START.map(([id, name, color, type]) => ({ id, name, color, type })),
    categories: START.flatMap(([group, , , , list]) => list.split(" ").map((text) => one(text, group))),
    entries: [], bills: [],
    budget: { startDay: 1, other: true, savings: false, debt: false, plain: true, hidden: [], order: Object.keys(INSIGHTS), sections: [] },
    settings: {
      currency: "USD", ...usualColors(), decimals: true, roundTotals: true,
      expenseCategory: "other", incomeCategory: "income", transferCategory: "transfer",
    },
  };
}
