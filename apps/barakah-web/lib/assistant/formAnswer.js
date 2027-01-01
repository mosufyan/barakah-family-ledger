/**
 * Works out a checked form (see formCheck.js) from the household's own records. The form only says what is asked: every
 * figure, name and word of the answer comes from here. A field that cannot be used is said so, never passed over.
 */
import { usualOf } from "./usualMonth.js";
import { GROWS, HOLDS_CASH, KINDS, moneyText } from "../../src/daily/book.js";
import { currencyOf } from "../../src/countries.js";
import { homeName, inHome } from "../../src/homes.js";
import { addDays, monthHolding, weekday } from "../../src/daily/day.js";
import { daysOf, justBefore, lengthOf, monthsBetween, named, spanWords, dayName, wholeMonths, yearEarlier } from "./formTime.js";
import { familyFigures, inside, match, ownFigures, saysNothing, sumOf } from "./formFigures.js";
import { monthName, monthShort, NEEDED } from "./insights.js";
import { amountNumber } from "./llmPrivacy.js";
import { moneySaid } from "./moneySaid.js";
import { PLANS, wholeTime } from "./formPlans.js";
import { countryWords } from "./places.js";
import { walletFlow } from "./walletFlow.js";
import { xyChart } from "./yearChart.js";

const NOTE = "_From your own Daily. Family keeps only a total a month for each category, with no wallets or single days._";
const PRIVATE = "Each person's Daily is private until they share it, so I can't work out one person's money for you. If they have shared theirs with you, open it on the Daily page.";
export const NO_DAILY = "You have nothing in your own Daily yet, and that is what this would be worked out from.";
const FLOWS = ["spending", "income", "saved", "invested", "given", "moved", "paid_off"], STOCKS = ["cash", "savings", "investments", "debt", "worth"];
const WHAT = { spending: "Spending", income: "Income", saved: "Saved (income less spending)", invested: "Invested", given: "Giving", moved: "Money moved", paid_off: "Paid off debts", cash: "Ready cash", savings: "Savings", investments: "Investments", debt: "Debts", worth: "Net worth", budget: "Budget" };
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const HOLDS = { cash: (w) => ["spending", "cash"].includes(w.kind), savings: (w) => w.kind === "savings", investments: (w) => GROWS.includes(w.kind), debt: (w) => w.kind === "debt", worth: (w) => w.inNetWorth };

const clean = (name) => String(name).replace(/["`\n[\]*_]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40) || "Other";
export const percent = (part, whole) => (whole > 0 ? `${(Math.round((part / whole) * 1000) / 10).toFixed(1).replace(/\.0$/, "")}%` : "0%");
/** "bKash" and "iPhone" keep their own capitals. */
const cap = (t) => (/^\p{Ll}\p{Lu}/u.test(t) ? t : t.charAt(0).toUpperCase() + t.slice(1));
const pie = (title, parts) => (parts.length > 1 ? `\n\n\`\`\`mermaid\npie title ${clean(title)}\n${parts.map(([name, n]) => `  "${clean(name)}" : ${Math.round(n * 100) / 100}`).join("\n")}\n\`\`\`` : "");
const bars = (title, labels, unit, series) => (labels.length > 1 && series.every((s) => s.values.every((n) => n >= 0)) && series.some((s) => s.values.some((n) => n > 0)) ? `\n\n${xyChart({ title: clean(title), years: labels, yLabel: unit, series })}` : "");

/** Needed as well: food at home, getting to work, and the bills of a home. */
export const EVERYDAY = /\b(?:grocer\w*|fuel|petrol|transit|bus|train|electric\w*|water|gas|internet|phone|mobile|utilit\w*|baby)\b/i;

/** What a filled field is called when it can't be used for this kind of question. */
const CANNOT = {
  things: (c) => `look at ${c.said(c.form.things)} alone`, than_things: (c) => `compare with ${c.said(c.form.than_things)}`, except: (c) => `leave out ${c.said(c.form.except)}`, when: () => "limit it to that time", than_when: () => "compare it with another time",
  countries: (c) => `limit it to ${c.form.countries.map(inHome).join(" or ")}`, by: (c) => `split it by ${c.form.by}`, order: () => "put it in that order", change: () => "work out that change", of: () => "set it against that",
};
const USES = {
  total: "things except when countries by amounts order", list: "things except when countries amounts order", count: "things except when countries by amounts", average: "things except when countries by amounts", share: "things except when countries by of than_things amounts",
  compare: "things except when than_when than_things countries by of order amounts", trend: "things except when countries by of than_when order", rank: "things except when than_when countries by order", last: "things except when countries order", balance: "things when countries by order", gain: "things than_things when countries order",
  budget: "things when countries amounts order", budget_idea: "things amounts countries when", forecast: "things except when countries amounts", what_if: "things than_things when countries change amounts", goal: "things than_things when amounts order change",
  debt: "things than_things when amounts order countries change", owed_to_me: "things", afford: "things amounts countries when change", runway: "things when amounts countries except", save_ideas: "things amounts", bills: "things when order amounts", overview: "when countries",
};
/** Splits that such an answer has anyway. */
const ANYWAY = { budget: "category month", budget_idea: "category month", overview: "category", gain: "wallet", goal: "wallet month", debt: "wallet month", owed_to_me: "person wallet", what_if: "month year", forecast: "month year", save_ideas: "category month", bills: "month", afford: "month", list: "purchase day", runway: "month", last: "purchase day" };

class Asked {
  constructor(form, known) {
    Object.assign(this, { form, today: known.today, members: known.members || [], notes: [], used: new Set(), odd: new Map(), own: known.book?.entries?.length || known.book?.wallets?.length ? ownFigures(known.book, known.rates, known.today) : null, known });
    this.family = familyFigures(known.ledger, known.today, known.book?.settings?.currency);
    const things = [...form.things, ...form.than_things];
    /** Only a person's own Daily keeps these. */
    const alone = Boolean(form.days || form.flow || form.within) || ["shop", "wallet", "day", "week", "weekday", "purchase"].includes(form.by) || ["list", "count", "last"].includes(form.ask) || [form.measure, form.of].some((m) => [...STOCKS, "moved", "paid_off", "budget"].includes(m)) || things.some((t) => ["shop", "wallet", "from", "to", "goal", "debt", "investment"].includes(t.as));
    const asksFamily = form.whose === "family" || form.whose === "each" || (form.whose === "" && !this.own?.first);
    this.figures = asksFamily ? this.family : this.own;
    if (asksFamily && alone && this.own?.first) this.useOwn();
    this.pickUnit();
  }
  /** Family can't say; the person's own Daily can, and the answer says whose it is. */
  useOwn() { this.figures = this.own; if (this.form.whose === "family") this.ownNote = true; this.pickUnit(); }
  pickUnit() {
    const { currency, countries } = this.form, f = this.figures;
    if (f) this.unit = currency || (countries.length === 1 && f.homes.includes(countries[0]) ? currencyOf(countries[0]) : f.unit);
  }
  get mine() { return Boolean(this.figures?.mine); }
  get who() { return this.mine ? "you" : "our family"; }
  money(n, unit = this.unit) { return moneyText(unit, n, unit === this.unit ? !this.whole : true).replace(/[.]0+$/, ""); }
  said(things) { return things.map((t) => `“${this.known.restore(t.said)}”`).join(" and "); }
  /** A number of the form. What is never read here is said to be left out: see answerForm. */
  number(a) { this.used.add(a); return a.n.startsWith("⟦") ? amountNumber(this.known.restore(a.n)) : a.n.includes("/") ? Number(a.n.split("/")[0]) / Number(a.n.split("/")[1]) : Number(a.n); }
  /** An amount in the money of the answer. */
  amount(roles, units = ["money"]) {
    return this.worth(this.form.amounts.find((x) => (!roles || roles.includes(x.role)) && units.includes(x.unit)));
  }
  worth(a) {
    if (!a) return null;
    const n = this.number(a);
    if (!Number.isFinite(n)) return null;
    let code = "";
    if (a.unit === "money" && a.n.startsWith("⟦")) code = [this.unit, ...this.figures.homes.map(currencyOf)].map((own) => [own, moneySaid(this.known.restore(a.n), own).code]).reduce((best, [own, found]) => best || (found === own ? found : ""), "") || moneySaid(this.known.restore(a.n), this.unit).code;
    return { n: code && code !== this.unit ? this.figures.convert(n, code, this.unit) : n, per: a.per, unit: a.unit, role: a.role, said: this.known.restore(a.n), code: code || this.unit };
  }
  /** The time asked about, or the usual one for this kind of question. */
  time(fallback, ahead = false) { this.used.add("when"); const found = daysOf(this.form.when, this.today, ahead); if (found || !fallback) return found; return daysOf(typeof fallback === "string" ? { period: fallback } : fallback, this.today, ahead); }
  /** The things asked about, matched once: doctors and medicine are both Health. Anything not found is kept, to be said. */
  things(list = this.form.things) {
    const wallets = (t) => ["wallet", "from", "to", "debt", "investment", "goal"].includes(t.as);
    for (const t of list) this.used.add(t);
    // "Savings" and "cash" are what is asked, unless a wallet has that very name, or it is what was paid with.
    const paidWith = (t) => ["spending", "moved"].includes(this.form.measure) && /^(?:cash|savings|credit cards?|cards?)$/i.test(t.said.trim());
    const found = list.filter((t) => !saysNothing(t) || wallets(t) || paidWith(t)).map((t) => ({ t, m: match(paidWith(t) && t.as === "spent_on" ? { ...t, as: "wallet" } : t, this.figures, { said: this.known.restore(t.said), types: this.form.measure === "income" || t.as === "source" ? ["income"] : ["expense", "income"] }) })).filter((x) => x.m || !saysNothing(x.t)).flatMap((x) => this.apart(x));
    return { found: found.filter((x) => x.m).map((x) => ({ ...x.m, as: x.t.as, said: this.known.restore(x.t.said) })).filter((x, n, all) => all.findIndex((y) => y.kind === x.kind && y.label === x.label) === n), lost: found.filter((x) => !x.m).map((x) => x.t) };
  }
  /** One name that fits several wallets: the one it can only be, or each by itself, never one sum of all. */
  apart({ t, m }) {
    if (!m?.wallets || m.generic || m.wallets.length < 2) return [{ t, m }];
    const words = `${this.known.restore(t.said)} ${t.english}`, fits = t.as === "goal" ? m.wallets.filter((w) => w.goal > 0) : /\b(?:accounts?|bank)\b/i.test(words) || ["from", "wallet"].includes(t.as) ? m.wallets.filter((w) => HOLDS.cash(w)) : t.as === "debt" ? m.wallets.filter((w) => w.kind === "debt") : m.wallets, list = fits.length ? fits : m.wallets;
    if (list.length > 1) this.note(`${this.said([t])} fits ${list.map((w) => w.name).join(" and ")}. Each is counted: say its whole name for one alone.`);
    return list.map((w) => ({ t, m: { kind: "wallet", label: w.name, wallets: [w], fits: (row) => w.id === row.wallet || w.id === row.to } }));
  }
  note(text) { if (!this.notes.includes(text)) this.notes.push(text); }
  /** Growth written in for gold, funds, a business or a pension. It is worth something, and it is not money to spend. */
  paper(r) { return r.type === "income" && (r.entry ? GROWS.includes(this.kind(r.wallet)) : r.ids.includes("profit")); }
  /** Rows of one measure for the chosen things. */
  rows(measure, picked = [], { except = this.except(), countries = this.form.countries } = {}) {
    const f = this.figures, unit = this.unit, wallets = picked.filter((m) => m.kind === "wallet"), others = picked.filter((m) => m.kind !== "wallet");
    // Paying into a loan or a savings pot is a move of money, not spending.
    const pots = wallets.filter((m) => measure === "spending" && !["from", "wallet"].includes(m.as) && m.wallets.some((w) => !HOLDS.cash(w)));
    let rows;
    if (measure === "saved") rows = [...f.rows("income", unit), ...f.rows("expense", unit).map((r) => ({ ...r, amount: -r.amount }))];
    else if (measure === "invested") rows = f.rows("invest", unit);
    // Out of everyday money, into what is put aside, invested or owed.
    else if (measure === "aside") rows = f.rows("transfer", unit).filter((r) => ["spending", "cash"].includes(this.kind(r.wallet)) && !["spending", "cash", "other"].includes(this.kind(r.to)));
    else if (measure === "paid_off") rows = f.rows("transfer", unit).filter((r) => this.kind(r.to) === "debt" && this.kind(r.wallet) !== "debt");
    else if (measure === "moved" || (measure === "spending" && pots.length && !others.length)) rows = f.mine ? f.rows("transfer", unit) : [];
    else rows = f.rows(measure === "income" ? "income" : "expense", unit);
    if (measure === "given") rows = rows.filter((r) => /^(?:giving|charity)/i.test(r.group) || /zakat|sadaqa|charit|donation|mosque|masjid/i.test(r.names.join(" ")) || r.ids.some((id) => ["zakat", "sadaqah", "mosque", "fitrah", "qurbani", "charity", "donations"].includes(id)));
    const across = rows.length && rows[0].type === "transfer";
    if (across && countries.length === 2) rows = rows.filter((r) => this.country(r.wallet) === countries[0] && this.country(r.to) === countries[1]);
    else if (countries.length) rows = rows.filter((r) => (across ? countries.includes(this.country(r.to)) && (wallets.length || !countries.includes(this.country(r.wallet))) : countries.includes(r.country)));
    // From one and to another is one move. Two wallets named the same way are either of them.
    const way = (w) => (across ? (w.as === "from" ? "from" : w.as === "to" || pots.includes(w) ? "to" : "") : "");
    for (const side of new Set(wallets.map(way))) rows = rows.filter((r) => wallets.some((w) => way(w) === side && (side ? w.wallets.some((x) => x.id === (side === "from" ? r.wallet : r.to)) : w.fits(r))));
    if (others.length) rows = rows.filter((r) => others.some((m) => m.fits(r)));
    const also = this.form.within && match({ said: this.form.within, english: "", as: "spent_on" }, f);
    return rows.filter((r) => !except.some((m) => m.fits(r)) && (!also || also.fits(r)));
  }
  kind(id) { return this.figures.everyWallet.find((w) => w.id === id)?.kind; }
  country(id) { const w = this.figures.everyWallet.find((x) => x.id === id); return w ? this.figures.countryOf(w) : ""; }
  except() {
    for (const t of this.form.except) this.used.add(t);
    if (this.left) return this.left;
    const { found, lost } = this.things(this.form.except);
    if (lost.length) this.notes.push(`I found no ${this.said(lost)} to leave out.`);
    return (this.left = found);
  }
  in(rows, period) {
    const found = inside(rows, period);
    if (found.wholeYear.length) this.wholeYear = found.wholeYear;
    if (found.rows.some((r) => this.paper(r))) this.growth = true;
    // Weekends or weekdays alone. Only a person's own Daily has days.
    const { days } = this.form;
    return days ? found.rows.filter((r) => r.entry && [1, 7].includes(weekday(r.date)) === (days === "weekends")) : found.rows;
  }
  /** Wallets of one measure, or the ones named, with what each held on a day. */
  held(measure, picked = [], day = this.today) {
    const all = this.figures.balancesOn(day), list = picked.length ? [...new Set(picked.flatMap((m) => m.wallets || []))] : this.figures.everyWallet.filter((w) => HOLDS[measure](w));
    return list.filter((w) => !this.form.countries.length || this.form.countries.includes(this.figures.countryOf(w))).map((w) => ({ wallet: w, name: w.name, native: all.get(w.id) || 0, amount: this.figures.convert(all.get(w.id) || 0, w.currency, this.unit), country: this.figures.countryOf(w) }))
      .filter((x) => !x.wallet.archived || Math.abs(x.native) > 0.004);
  }
  /** One figure for a measure: what flowed in the period, or what was held at its end. */
  value(measure, picked, period, more) {
    if (STOCKS.includes(measure)) { const n = sumOf(this.held(measure, picked, period.end)); return measure === "debt" ? Math.max(0, -n) : n; }
    return sumOf(this.in(this.rows(measure, picked, more), period));
  }
  /** What a finished month usually is: the last six there are, or fewer in a new book. */
  usual(measure, picked = [], { most = 6, upTo = this.today, countries } = {}) {
    const end = daysOf({ period: "last_months", n: most }, upTo), months = monthsBetween(end.start, end.end).filter((m) => m >= (this.figures.first || upTo).slice(0, 7));
    const name = months.length ? spanWords(`${months[0]}-01`, end.end) : "", more = { most, upTo, countries };
    // What is left is what comes in less what goes out, each in its usual month.
    if (measure === "saved" && !picked.length) { const [come, go] = [this.usual("income", [], more), this.usual("spending", [], more)]; return { month: come.month - go.month, months: come.months, name, rows: [], all: [] }; }
    const every = this.rows(measure, picked, countries ? { countries } : {}).filter((r) => months.includes(r.month)), grew = picked.length || measure !== "income" ? [] : every.filter((r) => this.paper(r)), rows = grew.length ? every.filter((r) => !this.paper(r)) : every;
    if (grew.length) this.note(`${this.money(sumOf(grew))} of growth in investments was also written in then. It is not money to spend, so it is not counted.`);
    // A sofa is told apart where each purchase is known: in somebody's own Daily, over all they spend.
    const single = measure === "spending" && !picked.length && rows.some((r) => r.entry), at = months.map((m) => sumOf(rows.filter((r) => r.month === m))), got = usualOf(rows, months, { single, every: single ? this.rows(measure, [], countries ? { countries } : {}) : rows });
    if (got.once.size) this.odd.set("once", `A usual month here leaves out what was bought once: ${[...got.once].slice(0, 3).map((r) => `${clean(r.note || r.name)} (${this.money(r.amount)})`).join(", ")}${got.once.size > 3 ? `, and ${got.once.size - 3} more` : ""}.`);
    if (got.odd) this.oddMonth(picked.length ? cap(picked.map((m) => m.label).join(" and ")) : WHAT[measure] || "Money put aside", got.odd, got.oddSum, got.all);
    return { month: got.month, months: got.months.length, name, rows: got.rows, all: at };
  }
  oddMonth(what, month, n, all) { this.odd.set(`${what}${month}`, `${monthName(month)} was unusual for ${/^[A-Z][a-z]+(?: |$)/.test(what) && Object.values(WHAT).includes(what) ? what.toLowerCase() : what} (${this.money(n)}), so a usual month here leaves it out. With it, the average is ${this.money(all)}.`); }
  head(what, period) { return [what, this.who, typeof period === "string" ? period : period?.name, this.form.days && `${this.form.days} only`, this.form.countries.length ? this.form.countries.map(homeName).join(" and ") : ""].filter(Boolean).join(", "); }
  title(measure, picked = []) { const names = picked.map((m) => (this.form.within ? `${m.label} within ${match({ said: this.form.within, english: "", as: "spent_on" }, this.figures)?.label || this.form.within}` : m.label)); const own = names.length ? cap(names.join(" and ")) : ""; return own ? (["income", "saved"].includes(measure) ? `${WHAT[measure]}, ${own}` : own) : WHAT[measure]; }
}

/* ---------- Splitting a sum ---------- */

const KEY = {
  month: (r) => r.month, year: (r) => r.date.slice(0, 4), category: (r) => r.name, shop: (r) => r.note || r.name, country: (r) => homeName(r.country), wallet: (r, c) => c.figures.everyWallet.find((w) => w.id === r.wallet)?.name || "Other",
  weekday: (r) => WEEKDAYS[weekday(r.date) - 1], day: (r) => r.date, week: (r) => addDays(r.date, -((weekday(r.date) + 5) % 7)),
};
const DATED = ["month", "year", "week", "day"];
const label = (by, key) => (by === "month" ? (key ? monthName(key) : "Whole year only") : by === "day" ? dayName(key) : by === "week" ? `Week of ${dayName(key)}` : key);
function split(c, rows, by, period) {
  const sums = new Map();
  if (by === "month" && period) for (const m of monthsBetween(period.start < c.figures.first ? c.figures.first : period.start, period.end)) sums.set(m, 0);
  for (const r of rows) { const key = KEY[by](r, c); sums.set(key, (sums.get(key) || 0) + r.amount); }
  const list = [...sums];
  return DATED.includes(by) ? list.sort((a, b) => (a[0] < b[0] ? -1 : 1)) : list.sort((a, b) => b[1] - a[1]);
}
function table(c, rows, by, period, title) {
  const all = split(c, rows, by, period).filter(([k, n]) => by === "month" ? k : Math.abs(n) > 0.004), total = sumOf(rows), most = DATED.includes(by) ? 24 : c.form.top || 10, list = DATED.includes(by) ? all.slice(-most) : all.slice(0, most);
  const lines = list.map(([k, n]) => `- **${cap(clean(label(by, k)))}:** ${c.money(n)}${DATED.includes(by) || total <= 0 ? "" : ` (${percent(n, total)})`}`);
  if (all.length > list.length) lines.push(`- …and ${all.length - list.length} more`);
  const picture = by === "month" ? bars(title, list.slice(-12).map(([k]) => monthShort(k)), c.unit, [{ values: list.slice(-12).map(([, n]) => n) }]) : DATED.includes(by) ? "" : pie(title, list.filter(([, n]) => n > 0).slice(0, 7));
  return lines.join("\n") + picture;
}

/* ---------- Each kind of question ---------- */

/** A sum beside the limit or the target they named. */
const beside = (c, n) => { const a = c.amount(["limit", "target"]); return a ? `That is ${Math.abs(n - a.n) < 0.005 ? "exactly" : `**${c.money(Math.abs(n - a.n))} ${n > a.n ? "over" : "under"}**`} ${c.money(a.n)}.` : ""; };


const measureOf = (c, usual = "spending") => { const { measure, things, of } = c.form; if (!measure && STOCKS.includes(of)) return "worth"; return measure && measure !== "budget" ? measure : things.some((t) => t.as === "source") ? "income" : usual; };
/** Said when a thing is not in these records, with the nearest figure there is. */
function notFound(c, lost, measure, period) {
  const flow = measure === "income" ? "income" : "spending", where = c.mine ? "your Daily" : "Family", wallets = c.mine && lost.every((t) => ["wallet", "from", "to", "goal", "debt", "investment"].includes(t.as));
  const names = wallets ? c.figures.wallets.map((w) => clean(w.name)) : split(c, c.rows(flow, [], { except: [], countries: [] }).filter((r) => !c.paper(r)), "category").map(([k]) => clean(k));
  return `I can't find ${c.said(lost)} in ${where}, so I can't work that out${period?.name && !period.ahead ? ` for ${period.name}` : ""}. A total for everything would not answer it.${names.length ? `\n\n${wallets ? "The wallets there are" : flow === "income" ? "The kinds of income there are" : "The categories there are"} ${names.slice(0, 14).join(", ")}${names.length > 14 ? " and more" : ""}. Ask again with one of those names, or a shop's name as it is written.` : ""}`;
}
const listed = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} or ${names.at(-1)}`);
/** " this year", " in the last 3 months", " in March 2026": a time as it was asked, for the end of a sentence. */
const timeSaid = ({ period: said, n }, period) => (/^(?:this|last)_(?:week|month|quarter|year)$|^(?:today|yesterday)$/.test(said) ? ` ${said.replace("_", " ")}` : /^last_\w+s$/.test(said) ? ` in the last ${n === 1 ? said.slice(5, -1) : `${n} ${said.slice(5)}`}` : period.open && period.start < "1991" ? "" : /^\d{1,2} \w+ \d{4}$/.test(period.name) ? ` on ${period.name}` : / to /.test(period.name) ? ` from ${period.name}` : ` in ${period.name}`);
/** Said in place of a nought when nothing is written down: when it last was, and what it usually comes to. */
function nothing(c, measure, found, period) {
  const rows = c.rows(measure, found).filter((r) => r.month || r.entry).sort((a, b) => (a.date < b.date ? -1 : 1)), last = rows.filter((r) => r.date <= c.today).at(-1);
  if (found.length && !rows.length && measure === "moved") {
    const spent = c.rows("spending", found);
    if (spent.length) { c.note("It is written down as spending, not as a move between wallets."); c.nowSpent = true; return DO.total(Object.assign(c, { form: { ...c.form, measure: "spending" } })); }
  }
  const usual = found.length && last ? c.usual(measure, found, { most: 12 }).month : 0;
  // Said plainly, with where it was looked for and the time as they said it.
  const what = found.length ? `nothing for ${listed(found.map((m) => cap(m.label)))}` : `no ${{ saved: "income or spending", given: "giving", moved: "move of money", paid_off: "payment on a debt", invested: "money invested" }[measure] || WHAT[measure].toLowerCase()}`;
  return [`There is ${what}${sized(c)} in ${c.mine ? "your Daily" : "Family"}${timeSaid(c.form.when, period)}${c.form.days ? `, on ${c.form.days}` : ""}${c.form.countries.length ? `, ${c.form.countries.map(inHome).join(" or ")}` : ""}. It may just not have been added yet.`, "", last && `${last.date < period.start ? "The last one was" : "There is one"} ${c.mine ? `on ${dayName(last.date)}: **${c.money(last.amount)}**` : `in ${monthName(last.month)}: **${c.money(last.amount)}**`}.`, usual > 0 && `Over the last year it comes to about ${c.money(usual)} a month.`].filter(Boolean).join("\n\n");
}
/** The things of the form, or the answer that says one is not there. A thing Family does not hold may be in the person's own Daily. */
function pick(c, measure, period, list = c.form.things) {
  let { found, lost } = c.things(list);
  if (lost.length && !c.mine && c.own?.first) { const was = c.figures; c.useOwn(); const again = c.things(list); if (again.lost.length < lost.length) ({ found, lost } = again); else { c.figures = was; c.ownNote = false; c.pickUnit(); } }
  return lost.length ? { answer: notFound(c, lost, measure, period) } : { found };
}
/** Family has whole months only. */
function daysToo(c, period) {
  if (c.mine || !period || wholeMonths(period, c.today)) return;
  if (c.own?.first) { c.useOwn(); const months = daysOf({ period: "range", from: `${period.start.slice(0, 7)}-01`, to: monthHolding(period.end, 1).end }, c.today); c.nearFamily = months; }
  else c.notes.push("Family keeps whole months, so whole months are counted.");
}
const filtered = (c, rows) => {
  const over = c.amount(["over"]), under = c.amount(["under"]);
  if ((over || under) && !c.mine) { c.notes.push("Family has no single purchases, so I can't count only those of that size."); return rows; }
  return rows.filter((r) => (!over || r.amount > over.n) && (!under || r.amount < under.n));
};
const sized = (c) => { const over = c.amount(["over"]), under = c.amount(["under"]); return over ? ` over ${c.money(over.n)}` : under ? ` under ${c.money(under.n)}` : ""; };

export const DO = {
  total(c) {
    const measure = measureOf(c);
    if (STOCKS.includes(measure)) return DO.balance(c);
    if (c.form.measure === "budget") return PLANS.budget(c);
    if (c.form.order) return DO.list(c);
    const period = c.time(!c.mine || c.form.things.length || c.form.except.length || c.form.by ? (c.form.by === "year" ? "all" : "this_year") : "this_month");
    if (period.ahead) return PLANS.forecast(c);
    daysToo(c, period);
    const { found, answer } = pick(c, measure, period);
    if (answer) return answer;
    if (measure === "moved" && found.length === 1 && found[0].wallets && !["from", "to"].includes(found[0].as) && !c.form.by) {
      const way = (as) => c.in(c.rows("moved", [{ ...found[0], as }]), period).sort((a, b) => (a.date < b.date ? -1 : 1)), [to, from] = [way("to"), way("from")];
      return [c.head(cap(found[0].label), period), "", ...[["Moved in", to], ["Moved out", from]].flatMap(([word, list]) => [`- **${word}:** ${c.money(sumOf(list))}`, ...list.slice(-5).map((r) => `  ${line(c, r)}`)])].join("\n");
    }
    const rows = filtered(c, c.in(c.rows(measure, found), period)), total = sumOf(rows), title = c.title(measure, found) + sized(c), lines = [`${c.head(title, period)}`, "", `**${c.money(total)}**`];
    if (!rows.length) return nothing(c, measure, found, period);
    c.about = { measure, found, period };
    const part = c.form.amounts.find((a) => a.role === "part" || a.unit === "part" || a.unit === "percent");
    if (part) { const share = c.number(part) / (part.unit === "percent" ? 100 : 1); lines[2] = `**${c.money(total * share)}** is ${percent(share, 1)} of ${c.money(total)}.`; }
    // Rent asked about over a year is as often the month's rent.
    const months = found.length && !part && ["spending", "income"].includes(measure) ? new Set(rows.map((r) => r.month).filter(Boolean)).size : 0;
    if (months > 1) lines[2] += `, about ${c.money(total / months)} for each month with any`;
    const set = beside(c, total);
    if (set) lines.push(set);
    if (c.form.by === "person") lines.push("", PRIVATE);
    else if (c.form.by === "purchase") return DO.list(c);
    else if (c.form.by && rows.length && !(rows[0].type === "transfer" && c.form.by === "category")) lines.push("", table(c, rows, c.form.by, period, title));
    else if (found.length > 1 && rows.length) lines.push("", ...found.map((m) => `- **${cap(m.label)}:** ${c.money(sumOf(c.in(c.rows(measure, [m]), period)))}`));
    else if (c.form.countries.length > 1 && rows[0]?.type !== "transfer") lines.push("", ...c.form.countries.map((x) => `- **${homeName(x)}:** ${c.money(sumOf(rows.filter((r) => r.country === x)))}`));
    else if (rows.length && c.mine && rows.length <= 5) lines.push("", ...[...rows].sort((a, b) => (a.date < b.date ? -1 : 1)).map((r) => line(c, r)));
    else if (!c.mine && found.length && rows.length <= 5 && rows.every((r) => r.month)) lines.push("", ...[...rows].sort((a, b) => (a.date < b.date ? -1 : 1)).map((r) => `- ${monthName(r.month)}: ${c.money(r.amount)}`));
    else if (rows.length && c.mine && found.length) lines.push("", `${rows.length} transactions.`);
    else if (rows.length && !found.length && ["spending", "income", "given"].includes(measure)) lines.push("", table(c, rows, "category", period, title));
    else if (measure === "saved" && !found.length) lines.push("", `Income ${c.money(c.value("income", [], period))}, spending ${c.money(c.value("spending", [], period))}.`);
    return lines.join("\n");
  },
  list(c) {
    const measure = measureOf(c), period = c.time(c.form.order || c.form.things.length ? "this_year" : "this_month");
    if (!c.mine) return `${c.head(WHAT[measure] || "Spending", period)}\n\nFamily keeps a total a month for each category, so it has no single transactions to show. The total is **${c.money(sumOf(c.in(c.rows(measure), period)))}**.\n\n${table(c, c.in(c.rows(measure), period), "category", period, WHAT[measure] || "Spending")}`;
    const { found, answer } = pick(c, measure, period);
    if (answer) return answer;
    if (c.form.flow && found.length && found.every((m) => m.wallets)) return walletFlow(c, found, period, c.form.flow);
    const many = c.form.top || 10, { order } = c.form, flow = STOCKS.includes(measure) ? "spending" : measure, rows = filtered(c, c.in(c.rows(flow, found), period));
    const sorted = [...rows].sort((a, b) => (order === "most" ? b.amount - a.amount : order === "least" ? a.amount - b.amount : order === "first" ? (a.date < b.date ? -1 : 1) : a.date < b.date ? 1 : -1));
    const title = c.title(flow, found) + sized(c), way = { most: "biggest first", least: "smallest first", first: "earliest first" }[order] || "latest first";
    if (!rows.length) return nothing(c, flow, found, period);
    return [c.head(title, period), "", `${rows.length} ${rows.length === 1 ? "transaction" : "transactions"}, **${c.money(sumOf(rows))}** in all${rows.length > 1 ? `, ${way}` : ""}:`, ...sorted.slice(0, many).map((r) => line(c, r)), rows.length > many ? `- …and ${rows.length - many} more in Daily` : ""].filter((x, i) => x || i === 1).join("\n");
  },
  count(c) {
    const measure = measureOf(c), flow = STOCKS.includes(measure) ? "spending" : measure, period = c.time("this_year");
    if (!c.mine) return `${c.head(WHAT[flow], period)}\n\nFamily keeps a total a month for each category, so it can't say how many times. The total is **${c.money(sumOf(c.in(c.rows(flow), period)))}**.`;
    const { found, answer } = pick(c, flow, period);
    if (answer) return answer;
    const rows = filtered(c, c.in(c.rows(flow, found), period)), total = sumOf(rows), months = Math.max(1, lengthOf({ start: period.start < c.figures.first ? c.figures.first : period.start, end: period.end }) / 30.44);
    if (!rows.length) return nothing(c, flow, found, period);
    return [c.head(c.title(flow, found) + sized(c), period), "", `**${rows.length} ${rows.length === 1 ? "time" : "times"}**, ${c.money(total)} in all${rows.length ? `, ${c.money(total / rows.length)} each time on average` : ""}.`, rows.length && months > 1.5 ? `That is about ${(rows.length / months).toFixed(1).replace(/\.0$/, "")} times a month.` : "", c.form.by ? `\n${c.form.by in KEY ? counts(c, rows, c.form.by) : ""}` : ""].filter((x, i) => x || i === 1).join("\n");
  },
  average(c) {
    const measure = measureOf(c);
    if (STOCKS.includes(measure)) return DO.balance(c);
    // What is usually left each month: the same usual month that plans and prices go by, with no growth in it.
    if (measure === "saved" && (c.form.by || "month") === "month" && !c.form.when.period && !c.form.things.length) {
      const [come, go, left] = ["income", "spending", "saved"].map((m) => c.usual(m));
      if (left.months) return [c.head(WHAT.saved, "a usual month"), "", left.month >= 0 ? `**${c.money(left.month)} a month** is usually left: ${c.money(come.month)} comes in and ${c.money(go.month)} goes out.` : `**Nothing is usually left.** ${c.money(go.month)} goes out in a month and ${c.money(come.month)} comes in.`, `This goes by ${left.name}.`].join("\n");
    }
    const by = c.form.by || "month", period = c.time({ period: "last_months", n: 12 });
    daysToo(c, period);
    const { found, answer } = pick(c, measure, period);
    if (answer) return answer;
    const from = period.start < c.figures.first ? c.figures.first : period.start, real = { start: from, end: period.end }, rows = c.in(c.rows(measure, found), period), total = sumOf(rows), title = c.title(measure, found), when = from === period.start || period.open ? period : named(from, period.end), days = Math.max(1, lengthOf(real));
    const whole = monthsBetween(from, period.end).length, months = period.end === monthHolding(period.end, 1).end ? whole : Math.max(1, days / 30.44);
    const units = { day: [days, "a day"], week: [days / 7, "a week"], month: [months, "a month"], year: [Math.max(1, months / 12), "a year"], purchase: [rows.length || 1, "each time"], person: [c.members.length || 1, "for each person"] }[by];
    if (!rows.length) return nothing(c, measure, found, period);
    if (by === "purchase" && !c.mine) return `${c.head(title, period)}\n\nFamily has no single purchases, so there is no average for one. The total is **${c.money(total)}**.`;
    if (units) return [c.head(title, when), "", `**${c.money(total / units[0])} ${units[1]}** on average: ${c.money(total)} ${by === "person" ? `shared by ${units[0]} people` : by === "purchase" ? `over ${units[0]} transactions` : `over ${Math.round(units[0] * 10) / 10} ${by}${units[0] === 1 ? "" : "s"}`}.`, beside(c, total / units[0]), by === "person" ? "This is an equal share. What each person really spent is kept in their own Daily." : ""].filter((x, i) => x || i === 1).join("\n");
    if (by === "weekday") {
      const times = new Array(7).fill(0); for (let i = 0; i < days; i += 1) times[weekday(addDays(from, i)) - 1] += 1;
      return `${c.head(title, when)}\n\nOn average for each day of the week:\n${split(c, rows, "weekday").map(([d, n]) => `- **${d}:** ${c.money(n / Math.max(1, times[WEEKDAYS.indexOf(d)]))}`).join("\n")}`;
    }
    return `${c.head(title, when)}\n\nA month on average, by ${by}:\n${split(c, rows, by).slice(0, 10).map(([k, n]) => `- **${clean(label(by, k))}:** ${c.money(n / months)}`).join("\n")}`;
  },
  share(c) {
    const { of, topic, countries, by } = c.form, measure = measureOf(c), stock = STOCKS.includes(measure) || STOCKS.includes(of), period = c.time(stock ? "today" : "this_year");
    if (stock && !c.mine) return NO_DAILY;
    if (!stock) daysToo(c, period);
    if (topic === "needs") {
      if (c.later) return needsAhead(c, period);
      const rows = c.in(c.rows("spending"), period), total = sumOf(rows), needs = rows.filter((r) => NEEDED.test(`${r.name} ${r.group}`) || EVERYDAY.test(r.name)), n = sumOf(needs), wants = rows.filter((r) => !needs.includes(r)), income = c.value("income", [], period);
      return [c.head("Needs and wants", period), "", `- **Needs:** ${c.money(n)}, ${percent(n, total)} of spending`, `- **Wants:** ${c.money(total - n)}, ${percent(total - n, total)} of spending`, income > 0 ? `- **Left of income:** ${c.money(income - total)}, ${percent(income - total, income)} of income` : "", "", "The biggest wants:", ...split(c, wants, "category").slice(0, 5).map(([k, x]) => `- ${clean(k)}: ${c.money(x)}`), "", "Needs are rent, food at home, fuel, bills, health, school, giving and debts. The rest counts as wants."].filter((x, i) => x || i === 1 || i > 4).join("\n");
    }
    const { found, answer } = pick(c, measure, period);
    if (answer) return answer;
    if (!of && !found.length && (by || countries.length === 0)) return DO.total(Object.assign(c, { form: { ...c.form, by: by || "category" } }));
    const whole = c.form.than_things.length ? pick(c, measure, period, c.form.than_things) : { found: [] };
    if (whole.answer) return whole.answer;
    // The card beside the bank: neither is part of the other, so each is a part of the two together.
    if (whole.found.length && !stock && (!of || of === measure)) {
      const [one, two] = [c.in(c.rows(measure, found), period), c.in(c.rows(measure, whole.found), period)];
      if (!one.some((r) => two.includes(r) || two.some((x) => x.entry && x.entry === r.entry))) {
        const [a, b, every] = [sumOf(one), sumOf(two), c.value(measure, [], period)];
        if (a + b <= 0) return nothing(c, measure, [...found, ...whole.found], period);
        return [c.head(`${c.title(measure, found)} beside ${c.title(measure, whole.found)}`, period), "", `**${percent(a, every)}** of all ${WHAT[measure].toLowerCase()}: ${c.money(a)} of ${c.money(every)}.`, "", `- **${c.title(measure, found)}:** ${c.money(a)} (${percent(a, every)})`, `- **${c.title(measure, whole.found)}:** ${c.money(b)} (${percent(b, every)})`, every - a - b > 0.005 ? `- **The rest:** ${c.money(every - a - b)} (${percent(every - a - b, every)})` : ""].filter((x, i) => x || i < 4).join("\n");
      }
    }
    if (found.length && !stock && !c.in(c.rows(measure, found), period).length) return nothing(c, measure, found, period);
    const base = of || measure, abroad = countries.length && !found.length && base === measure, part = c.value(measure, found, period), all = c.value(base, whole.found, period, abroad ? { countries: [] } : undefined), name = whole.found.length ? c.title(base, whole.found) : base === "saved" ? "what was saved" : WHAT[base].toLowerCase();
    const each = c.amount(["price", "have", "part", "limit", "over", "target"]);
    return [c.head(c.title(measure, found), period), "", all > 0 ? `**${percent(part, all)}** of ${name}: ${c.money(part)} of ${c.money(all)}.` : `There is no ${name} for that time, so there is no share to give. ${c.title(measure, found)}: ${c.money(part)}.`, each && all > 0 ? `Out of every ${c.money(each.n)} that is ${c.money((each.n * part) / all)}.` : "", found.length > 1 ? found.map((m) => `- **${cap(m.label)}:** ${c.money(c.value(measure, [m], period))}`).join("\n") : "", !stock && all > part && part > 0 && base === measure ? pie(name, [[c.title(measure, found), part], ["The rest", all - part]]) : ""].filter((x, i) => x || i === 1).join("\n");
  },
  compare(c) {
    const { of, countries, by } = c.form, measure = measureOf(c), stock = STOCKS.includes(measure);
    if ((stock || STOCKS.includes(of)) && !c.mine) return NO_DAILY;
    const usual = c.form.than_when.period === "usual", first = c.time(stock ? "today" : of || c.form.than_things.length || countries.length > 1 ? "this_year" : "this_month");
    daysToo(c, first);
    const { found, answer } = pick(c, measure, first);
    if (answer) return answer;
    const other = c.form.than_things.length ? pick(c, measure, first, c.form.than_things) : null;
    if (other?.answer) return other.answer;
    c.used.add("than_when");
    const second = usual ? null : ["", "before"].includes(c.form.than_when.period) ? null : daysOf(c.form.than_when, c.today);
    const title = c.title(measure, found);
    let sides, when = first;
    if (FLOWS.includes(measure)) for (const [m, list, p] of [[measure, found, first], ...(other?.found.length ? [[measure, other.found, second || first]] : [])]) if (list.length && !c.in(c.rows(m, list), p).length) c.note(`Nothing is written down for ${c.title(m, list)} in ${p.name}.`);
    if (other?.found.length) sides = [[title, c.value(measure, found, first)], [c.title(measure, other.found), c.value(measure, other.found, second || first)]];
    // "What we spend in Germany and what we send to Pakistan": each measure has its own country.
    else if (of && of !== measure && countries.length === 2 && !found.length) sides = [[measure, countries[0]], [of, countries[1]]].map(([m, x]) => [`${WHAT[m]}${m === "moved" ? " to" : ","} ${homeName(x)}`, STOCKS.includes(m) ? sumOf(c.held(m, [], first.end).filter((y) => y.country === x)) : c.value(m, [], first, { countries: [x] })]);
    else if (of && of !== measure) sides = [[WHAT[measure], c.value(measure, found, first)], [WHAT[of], c.value(of, [], first)]];
    else if (countries.length > 1 && !second) sides = countries.map((x) => [homeName(x), c.value(measure, found, first, { countries: [x] })]);
    else if (found.length > 1 && !second && !c.form.than_when.period) sides = found.map((m) => [cap(m.label), c.value(measure, [m], first)]);
    else if (usual) return normal(c, measure, found, first);
    else {
      const than = second || (stock ? named(first.start, first.start) : /^ramadan|^eid/.test(c.form.when.period) ? null : justBefore(first)) || yearEarlier(first);
      // Two whole years or months, the later one not over: the same days are the fair comparison.
      const [a, b] = [first, than], late = [a, b].find((p) => p.end < p.full && p.end === c.today);
      sides = [[a.name, c.value(measure, found, a)], [b.name, c.value(measure, found, b)]]; when = "";
      if (late && lengthOf(a) !== lengthOf(b) && !stock) { const o = late === a ? b : a, cut = named(o.start, addDays(o.start, Math.min(lengthOf(late), lengthOf(o)) - 1)); c.after = `The same ${lengthOf(late)} days of ${o.name}: ${c.money(c.value(measure, found, cut))}.`; }
      if (!stock) c.about = { measure, found, period: a, before: b };
      if (b.start < c.figures.first && !stock) c.notes.push(`The records begin on ${dayName(c.figures.first)}, so ${b.name} may not be whole.`);
    }
    const [[, a], [bName, b]] = sides, gap = a - b, lines = [c.head(title === c.title(measure, found) && of && of !== measure ? `${WHAT[measure]} and ${WHAT[of].toLowerCase()}` : other?.found.length ? `${title} and ${c.title(measure, other.found)}` : title, when), "", ...sides.map(([k, n]) => `- **${k}:** ${c.money(n)}`)];
    if (sides.length === 2) lines.push("", Math.abs(gap) < 0.005 ? "They are the same." : `**${c.money(Math.abs(gap))} ${gap > 0 ? "more" : "less"}**${b > 0 ? ` (${percent(Math.abs(gap), b)})` : ""} than ${bName}.`);
    if (c.after) lines.push("", c.after);
    if (by === "month" && (of || other?.found.length)) {
      const months = monthsBetween(first.start < c.figures.first ? c.figures.first : first.start, first.end), one = (m) => { const p = daysOf({ period: "range", from: `${m}-01`, to: monthHolding(`${m}-01`, 1).end }, c.today); return [c.value(measure, found, p), other?.found.length ? c.value(measure, other.found, p) : c.value(of, [], p)]; }, each = months.map((m) => [m, ...one(m)]);
      const over = each.filter(([, x, y]) => (c.form.order === "least" ? x < y : x > y));
      lines.push("", ...each.slice(-24).map(([m, x, y]) => `- **${monthName(m)}:** ${c.money(x)} and ${c.money(y)}`), "", `${sides[0][0]} was ${c.form.order === "least" ? "less" : "more"} in **${over.length} of ${each.length}** months${over.length ? `: ${over.map(([m]) => monthName(m)).join(", ")}` : ""}.`, bars(title, each.slice(-12).map(([m]) => monthShort(m)), c.unit, [{ values: each.slice(-12).map((x) => x[1]) }, { kind: "line", values: each.slice(-12).map((x) => x[2]) }]));
    } else if (by && by !== "month" && by in KEY && FLOWS.includes(measure) && sides.length === 2 && !of && !other?.found.length && countries.length < 2) return DO.rank(Object.assign(c, { form: { ...c.form, order: c.form.order || "most", than_when: c.form.than_when.period ? c.form.than_when : { period: "before" } } }));
    else if (sides.length <= 7 && !stock) lines.push(bars(title, sides.map(([k]) => clean(k)), c.unit, [{ values: sides.map(([, n]) => n) }]));
    return lines.join("\n");
  },
  trend(c) {
    if (c.form.turn) return turned(c);
    const measure = measureOf(c), stock = STOCKS.includes(measure);
    if (stock && !c.mine) return NO_DAILY;
    // What went up, by category or shop, is this time beside the one before it.
    if (!stock && ["category", "shop", "country", "wallet"].includes(c.form.by)) return DO.rank(Object.assign(c, { form: { ...c.form, order: c.form.order || "most", than_when: c.form.than_when.period ? c.form.than_when : { period: "before", n: 0, from: "", to: "" } } }));
    if (c.form.than_when.period) return DO.compare(c);
    const period = c.time(c.form.by === "year" ? "all" : { period: "last_months", n: 12 });
    const { found, answer } = pick(c, measure, period);
    if (answer) return answer;
    if (!stock && !c.in(c.rows(measure, found), period).length) return nothing(c, measure, found, period);
    const start = period.start < c.figures.first ? c.figures.first : period.start, months = monthsBetween(start, period.end), title = c.title(measure, found), one = (m) => daysOf({ period: "range", from: `${m}-01`, to: monthHolding(`${m}-01`, 1).end }, c.today);
    if (c.form.of && c.form.of !== measure) return DO.compare(Object.assign(c, { form: { ...c.form, by: "month" } }));
    if (c.form.by === "year" && !stock) {
      const years = split(c, c.in(c.rows(measure, found), period), "year"), [[y0, was] = [], [y1, now]] = years.length > 1 ? years.slice(-2) : [[], years[0]], open = y1 === c.today.slice(0, 4) && c.today.slice(5) !== "12-31";
      return `${c.head(title, period)}\n\n${y0 ? `**${c.money(Math.abs(now - was))} ${now >= was ? "more" : "less"}**${was > 0 ? ` (${percent(Math.abs(now - was), was)})` : ""} in ${y1}${open ? " so far" : ""} than in ${y0}.` : `Only ${y1} has any, so there is no other year to set it beside.`}\n\n${years.map(([y, n]) => `- **${y}:** ${c.money(n)}`).join("\n")}${bars(title, years.map(([y]) => y), c.unit, [{ values: years.map(([, n]) => n) }])}`;
    }
    if (["weekday", "day", "week"].includes(c.form.by) && !stock) return `${c.head(title, period)}\n\n${table(c, c.in(c.rows(measure, found), period), c.form.by, period, title)}`;
    if (c.form.by && c.form.by !== "month") c.cannot = CANNOT.by(c);
    const each = months.map((m) => [m, c.value(measure, found, one(m))]), done = each.filter(([m]) => one(m).full <= c.today), half = Math.floor(done.length / 2);
    if (!each.length) return `${c.head(title, period)}\n\nNothing is written down for that time.`;
    if (stock) c.span = named(start, period.end);
    const mean = (list) => list.reduce((n, [, x]) => n + x, 0) / Math.max(1, list.length), [before, after] = stock ? [each[0][1], each.at(-1)[1]] : [mean(done.slice(0, half)), mean(done.slice(-half))], gap = after - before;
    const way = Math.abs(gap) < Math.abs(before) * 0.03 || !half ? "about the same" : gap > 0 ? "going up" : "going down";
    return [c.head(title, start === period.start ? period : named(start, period.end)), "", stock ? `**${cap(way)}**: ${c.money(before)} at the end of ${monthName(each[0][0])}, ${c.money(after)} at the end of ${monthName(each.at(-1)[0])}.` : half ? `**${cap(way)}**: ${c.money(after)} a month in the later half, ${c.money(before)} in the first half${before > 0 && gap ? `, ${percent(Math.abs(gap), before)} ${gap > 0 ? "more" : "less"}` : ""}.` : `**${c.money(sumOf(c.in(c.rows(measure, found), period)))}**`, "", ...each.slice(-24).map(([m, n]) => `- **${monthName(m)}:** ${c.money(n)}`)].join("\n") + bars(title, each.slice(-12).map(([m]) => monthShort(m)), c.unit, [{ kind: stock ? "line" : "bar", values: each.slice(-12).map((x) => x[1]) }]);
  },
  rank(c) {
    const measure = measureOf(c), stock = STOCKS.includes(measure), { order, than_when: than } = c.form, by = c.form.by || (stock ? "wallet" : "category"), most = order !== "least";
    if (c.form.measure === "budget") return PLANS.budget(c);
    if (by === "purchase") return DO.list(Object.assign(c, { form: { ...c.form, order: most ? "most" : "least" } }));
    if (by === "person") return PRIVATE;
    if (stock && !c.mine) return NO_DAILY;
    if (stock && !["month", "year"].includes(by)) return DO.balance(Object.assign(c, { form: { ...c.form, by, order: order || "most" } }));
    const period = c.time("this_year");
    daysToo(c, period);
    const { found, answer } = pick(c, measure, period);
    if (answer) return answer;
    const title = c.title(measure, found);
    if (c.form.often && c.mine) {
      const all = new Map();
      for (const r of c.in(c.rows(measure, found), period)) if (by !== "shop" || r.note) all.set(KEY[by](r, c), (all.get(KEY[by](r, c)) || 0) + 1);
      const list = [...all].sort((a, b) => (most ? b[1] - a[1] : a[1] - b[1])), times = (n) => `${n} ${n === 1 ? "time" : "times"}`;
      if (!list.length) return nothing(c, measure, found, period);
      const same = list.filter((x) => x[1] === list[0][1]).map((x) => `**${clean(x[0])}**`);
      return [c.head(title, period), "", `${same.length > 1 ? `${same.slice(0, 4).join(", ")} were the ${most ? "most" : "least"} often, each` : `${same[0]} was the ${most ? "most" : "least"} often:`} **${times(list[0][1])}**.`, "", ...list.slice(0, c.form.top > 1 ? c.form.top : 5).map(([k, n], i) => `${i + 1}. **${clean(label(by, k))}:** ${times(n)}`)].join("\n");
    }
    c.used.add("than_when");
    if (than.period && !stock) {
      const before = than.period === "before" || than.period === "usual" ? justBefore(period) : daysOf(than, c.today), [now, was] = [period, before].map((p) => new Map(split(c, c.in(c.rows(measure, found), p), by))), keys = [...new Set([...now.keys(), ...was.keys()])];
      const grew = keys.map((k) => [k, (now.get(k) || 0) - (was.get(k) || 0), was.get(k) || 0]).sort((a, b) => (most ? b[1] - a[1] : a[1] - b[1])).filter(([, n]) => (most ? n > 0.004 : n < -0.004)).slice(0, c.form.top || 5);
      return `${c.head(title, `${period.name} beside ${before.name}`)}\n\n${grew.length ? `What went ${most ? "up" : "down"} the most:\n${grew.map(([k, n, w]) => `- **${clean(label(by, k))}:** ${c.money(Math.abs(n))} ${most ? "more" : "less"}, from ${c.money(w)} to ${c.money(w + n)}`).join("\n")}` : `Nothing went ${most ? "up" : "down"}.`}`;
    }
    let list;
    if (stock) list = monthsBetween(period.start < c.figures.first ? c.figures.first : period.start, period.end).map((m) => [m, c.value(measure, found, { end: monthHolding(`${m}-01`, 1).end })]);
    else list = split(c, c.in(c.rows(measure, found), period), by, period).filter(([k, n]) => k && (by === "month" || Math.abs(n) > 0.004));
    // A month that has only begun is not the one with the least.
    if (by === "month" && !most && list.length > 1) list = list.filter(([m]) => monthHolding(`${m}-01`, 1).end <= c.today);
    if (by === "weekday" && c.form.amounts.length === 0) c.after = "";
    if (by === "day" && !most && !stock) c.note("Days with nothing written down are not counted.");
    list.sort((a, b) => (most ? b[1] - a[1] : a[1] - b[1]));
    if (!list.length) return stock ? `${c.head(title, period)}\n\nNothing is written down for that time.` : nothing(c, measure, found, period);
    if (!stock && ["month", "year"].includes(by)) c.about = { measure, found, period: daysOf({ period: "range", from: by === "month" ? `${list[0][0]}-01` : `${list[0][0]}-01-01`, to: by === "month" ? monthHolding(`${list[0][0]}-01`, 1).end : `${list[0][0]}-12-31` }, c.today), among: by === "month" ? period : null, less: !most };
    const total = list.reduce((n, x) => n + x[1], 0), top = list.slice(0, c.form.top || 5), dated = DATED.includes(by) || measure === "saved" || total <= 0;
    return [c.head(title, period), "", `**${clean(label(by, list[0][0]))}** had the ${most ? "most" : "least"}: **${c.money(list[0][1])}**.`, "", ...top.map(([k, n], i) => `${i + 1}. **${clean(label(by, k))}:** ${c.money(n)}${dated ? "" : ` (${percent(n, total)})`}`)].join("\n") + (dated ? bars(title, [...top].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k]) => (by === "month" ? monthShort(k) : clean(k))), c.unit, [{ values: [...top].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map((x) => x[1]) }]) : most ? pie(title, list.slice(0, 7)) : "");
  },
  last(c) {
    const measure = measureOf(c), flow = STOCKS.includes(measure) ? "spending" : measure, period = c.time("all"), first = c.form.order === "first";
    if (!c.mine) return NO_DAILY;
    const { found, answer } = pick(c, flow, period);
    if (answer) return answer;
    let rows = c.in(c.rows(flow, found), period);
    if (!rows.length && found.some((m) => m.kind === "wallet")) rows = c.in(c.rows("moved", found), period);
    rows = [...rows].sort((a, b) => (a.date < b.date ? -1 : 1));
    if (!rows.length) return nothing(c, flow, found, period);
    const at = first ? rows[0] : rows.at(-1), days = Math.round((Date.parse(c.today) - Date.parse(at.date)) / 864e5);
    return `${c.head(c.title(flow, found), first ? "first time" : "last time")}\n\n**${dayName(at.date)}**${days > 0 ? `, ${days} ${days === 1 ? "day" : "days"} ago` : ""}.\n${line(c, at)}`;
  },
  balance(c) {
    if (!c.own) return NO_DAILY;
    if (!c.mine) c.useOwn();
    const { by, order } = c.form, period = c.time("today");
    if (period.ahead) return PLANS.forecast(c);
    if (by === "month") return DO.trend(c);
    if (by && !["country", "wallet", "category"].includes(by)) c.cannot = CANNOT.by(c);
    const { found, answer } = pick(c, "worth", period);
    if (answer) return answer;
    if (found.some((m) => !m.wallets)) { c.note("It is not a wallet, so this is what was spent on it."); return DO.total(Object.assign(c, { form: { ...c.form, measure: "spending" } })); }
    const measure = STOCKS.includes(c.form.measure) ? c.form.measure : "worth", held = c.held(measure, found, period.end), total = sumOf(held), title = found.length ? c.title("worth", found) : WHAT[measure], single = found.length && held.length === 1 ? held[0] : null;
    const when = period.end >= c.today ? `today, ${dayName(c.today)}` : `at the end of ${dayName(period.end)}`, own = (x) => `${c.money(x.native, x.wallet.currency)}${x.wallet.currency !== c.unit ? ` (${c.money(x.amount)})` : ""}`;
    if (measure === "debt" && !found.length && !by) return PLANS.debt(c);
    if (single) return `${c.head(clean(single.name), when)}\n\n${single.wallet.kind === "debt" ? `**${c.money(Math.abs(single.native), single.wallet.currency)}** ${single.native < 0 ? "still to pay" : "in it"}.` : `**${own(single)}**`}${single.wallet.goal > 0 ? `\nIts goal is ${c.money(single.wallet.goal, single.wallet.currency)}, so ${c.money(Math.max(0, single.wallet.goal - single.native), single.wallet.currency)} is left to reach it.` : ""}`;
    if (by === "country") { const each = [...new Set(held.map((x) => x.country))].map((k) => [homeName(k), sumOf(held.filter((x) => x.country === k))]).sort((a, b) => b[1] - a[1]); return `${c.head(title, when)}\n\n**${c.money(total)}** in all.\n\n${each.map(([k, n]) => `- **${k}:** ${c.money(n)}`).join("\n")}${pie(title, each.filter(([, n]) => n > 0))}`; }
    if (measure === "worth" && !found.length && by !== "wallet") { const each = Object.entries(KINDS).map(([k, name]) => [name, sumOf(held.filter((x) => x.wallet.kind === k))]).filter(([, n]) => Math.abs(n) > 0.004); return `${c.head(title, when)}\n\n**${c.money(total)}**\n\n${each.map(([k, n]) => `- **${k}:** ${c.money(n)}`).join("\n")}${pie(title, each.filter(([, n]) => n > 0))}`; }
    const list = [...held].filter((x) => Math.abs(x.native) > 0.004 || found.length).sort((a, b) => (order === "least" ? a.amount - b.amount : b.amount - a.amount));
    if (!list.length) return `${c.head(title, when)}\n\n**${c.money(0)}**. You have no wallet of that kind with money in it.`;
    return `${c.head(title, when)}\n\n${order ? `**${clean(list[0].name)}** has the ${order === "least" ? "least" : "most"}: **${own(list[0])}**.` : `**${c.money(total)}** in all.`}\n\n${list.slice(0, 12).map((x) => `- **${clean(x.name)}:** ${own(x)}`).join("\n")}`;
  },
};
/** The needs of a month that has not come: what they usually are, what is due then, and what the same month had a year ago. */
function needsAhead(c, period) {
  const isNeed = (r) => NEEDED.test(`${r.name} ${r.group}`) || EVERYDAY.test(r.name), usual = c.usual("spending"), needs = usual.rows.filter(isNeed), list = split(c, needs, "category").map(([k, n]) => [k, n / Math.max(1, usual.months)]), total = list.reduce((n, x) => n + x[1], 0);
  if (!list.length) return `${c.head("Needs", c.later)}\n\nThere is no finished month to go by yet.`;
  const old = yearEarlier({ start: c.later.start, end: c.later.full }), months = monthsBetween(old.start, old.end).length, extra = split(c, c.in(c.rows("spending"), old).filter(isNeed), "category").map(([k, n]) => [k, n / months, list.find(([x]) => x === k)?.[1] || 0]).filter(([, n, now]) => n > now * 1.5 && n - now > total * 0.02);
  return [c.head("What can't be avoided", `${c.later.name}, by ${usual.name || period.name}`), "", `About **${c.money(total)}** a month: ${percent(total, usual.month)} of the usual ${c.money(usual.month)}.`, "", ...list.slice(0, 14).map(([k, n]) => `- **${clean(k)}:** ${c.money(n)}`), ...(extra.length ? ["", `${old.name} also had more of these, so they may come again:`, ...extra.map(([k, n]) => `- **${clean(k)}:** ${c.money(n)}`)] : []), "", "Needs are rent, food at home, fuel, bills, health, school, giving and debts. Payments on a loan from a wallet come on top."].join("\n");
}

/** "And why": which parts of it went up or down, against the time before or the other months. */
function why(c) {
  const { measure, found, period, before, among, less } = c.about || {}, cash = ["cash", "savings", "worth"].includes(c.form.measure);
  if (!period && cash && c.mine) {
    const p = c.span || daysOf(["today", ""].includes(c.form.when.period) ? { period: "this_month" } : c.form.when, c.today), sum = (m) => c.money(c.value(m, [], p));
    return `Why: in ${p.name}, ${sum("income")} came in, ${sum("spending")} was spent, and ${sum("aside")} went to savings, investments and debts.`;
  }
  if (!period || !["spending", "income", "given", "saved"].includes(measure)) return "";
  const flow = measure === "saved" ? "spending" : measure, sums = (p, n = 1) => new Map(split(c, c.in(c.rows(flow, found), p), found.length === 1 && c.mine ? "shop" : "category").map(([k, x]) => [k, x / n])), now = sums(period);
  let was, than;
  if (among) { const rest = monthsBetween(among.start < c.figures.first ? c.figures.first : among.start, among.end).filter((m) => m !== period.start.slice(0, 7)); was = new Map(); for (const r of c.in(c.rows(flow, found), among)) if (rest.includes(r.month)) { const k = (found.length === 1 && c.mine ? KEY.shop : KEY.category)(r); was.set(k, (was.get(k) || 0) + r.amount / rest.length); } than = "in a month of the rest"; }
  else { const b = before || justBefore(period); was = sums(b); than = `in ${b.name}`; }
  const down = Boolean(less) !== (measure === "saved") || (before && c.value(flow, found, period) < c.value(flow, found, before)), moved = [...new Set([...now.keys(), ...was.keys()])].map((k) => [k, now.get(k) || 0, was.get(k) || 0]).filter(([, a, b]) => (down ? b - a : a - b) > 0.5).sort((x, y) => (down ? y[2] - y[1] - (x[2] - x[1]) : y[1] - y[2] - (x[1] - x[2]))).slice(0, 4);
  if (!moved.length) return "";
  const big = c.mine && !down ? c.in(c.rows(flow, found), period).sort((a, b) => b.amount - a.amount).slice(0, 3) : [];
  return [`Why ${period.name}${measure === "saved" ? ", in spending" : ""}:`, ...moved.map(([k, a, b]) => `- **${cap(clean(k))}:** ${c.money(a)}, and ${c.money(b)} ${than}`), ...(big.length ? ["", "The biggest then:", ...big.map((r) => line(c, r))] : []), "", "That is what the records show. The reason behind a cost is not written there."].join("\n");
}
/** "And what was it for": what left the wallets the money went to, or what was bought. */
function whatFor(c) {
  const { measure, found, period } = c.about || {};
  if (!period || !c.mine) return "";
  const into = found.filter((m) => m.wallets);
  if (into.length && ["moved", "spending"].includes(measure)) {
    const rows = c.in(c.rows("spending", into.map((m) => ({ ...m, as: "wallet" })), { countries: [] }), period), names = into.map((m) => m.label).join(" and ");
    return rows.length ? `Spent out of ${names} in ${period.name}: **${c.money(sumOf(rows))}**\n${split(c, rows, "category").slice(0, 8).map(([k, n]) => `- **${cap(clean(k))}:** ${c.money(n)}`).join("\n")}` : `Nothing is written down as spent out of ${names} in that time, so it is still there or was moved on.`;
  }
  const rows = c.in(c.rows(measure, found), period);
  return rows.length ? `What it was for:\n${split(c, rows, found.length ? "shop" : "category").slice(0, 8).map(([k, n]) => `- **${cap(clean(k))}:** ${c.money(n)}`).join("\n")}` : "";
}

const line = (c, r) => { const n = c.figures.native(r.entry); return `- ${dayName(r.date)}: **${clean(r.title)}**, ${c.money(n.amount, n.currency)}${clean(r.title) === r.name || r.entry.type === "transfer" ? "" : `, ${r.name}`}`; };
const counts = (c, rows, by) => { const all = new Map(); for (const r of rows) { const k = KEY[by](r, c); all.set(k, (all.get(k) || 0) + 1); } return [...all].sort((a, b) => (DATED.includes(by) ? (a[0] < b[0] ? -1 : 1) : b[1] - a[1])).slice(0, 12).map(([k, n]) => `- **${clean(label(by, k))}:** ${n}`).join("\n"); };

/** Finished months from a month on, beside as many as there are in the year before it: "is it down since October". */
function turned(c) {
  const measure = measureOf(c), since = c.time(), { found, answer } = pick(c, measure, since);
  if (answer) return answer;
  const done = daysOf({ period: "last_months", n: 1 }, c.today).end, from = [addDays(since.start, -365), c.figures.first].sort().at(-1), months = monthsBetween(since.start, done), before = monthsBetween(from.endsWith("-01") ? from : monthHolding(addDays(monthHolding(from, 1).end, 1), 1).start, addDays(since.start, -1)), title = c.title(measure, found);
  if (!months.length || !before.length) return `${c.head(title, since)}\n\nI couldn't work that out: there is no finished month ${months.length ? "before" : "after"} it to compare.`;
  const rows = c.rows(measure, found), mean = (list) => sumOf(rows.filter((r) => list.includes(r.month))) / list.length, name = (list) => spanWords(`${list[0]}-01`, monthHolding(`${list.at(-1)}-01`, 1).end), [now, was] = [mean(months), mean(before)], gap = now - was;
  if (!now && !was) return nothing(c, measure, found, since, title);
  return [`${c.head(title, name(months))}, beside the months before`, "", Math.abs(gap) < 0.005 ? "**About the same** as before." : `**${gap < 0 ? "Down" : "Up"}** by ${c.money(Math.abs(gap))} a month${was > 0 ? ` (${percent(Math.abs(gap), was)})` : ""}.`, "", `- **${name(months)}:** ${c.money(now)} a month`, `- **${name(before)}:** ${c.money(was)} a month`].join("\n");
}
/** One period beside a normal stretch of the same length. */
function normal(c, measure, found, period) {
  const days = lengthOf(period), now = c.value(measure, found, period), all = c.rows(measure, found), start = [addDays(period.start, -365), c.figures.first].sort().at(-1), rest = all.filter((r) => r.date >= start && r.date < period.start), long = Math.max(1, lengthOf({ start, end: addDays(period.start, -1) }));
  const isMonth = period.start.endsWith("-01") && period.full === monthHolding(period.start, 1).end, months = monthsBetween(start, addDays(period.start, -1)).length;
  const usual = isMonth ? sumOf(rest) / Math.max(1, months) : (sumOf(rest) / long) * days, gap = now - usual;
  if (!rest.length) return `${c.head(c.title(measure, found), period)}\n\n**${c.money(now)}**. There is nothing before it to call normal yet.`;
  return `${c.head(c.title(measure, found), period)}\n\n- **${period.name}:** ${c.money(now)}\n- **${isMonth ? "A normal month" : `A normal ${days} days`}:** ${c.money(usual)}\n\n**${c.money(Math.abs(gap))} ${gap > 0 ? "more" : "less"}** (${percent(Math.abs(gap), usual)}) than normal, from ${dayName(start)} to ${dayName(addDays(period.start, -1))}.${bars(c.title(measure, found), [clean(period.name.split(",")[0]), "Normal"], c.unit, [{ values: [now, usual] }])}`;
}

/** Kinds that add up what has been. Asked about later, they go by the usual months and say so. */
const LOOKS_BACK = ["list", "count", "average", "share", "compare", "trend", "rank", "last", "overview"];
const filled = (form, field) => { const v = form[field]; return field === "when" || field === "than_when" ? !["", "today", "all"].includes(v.period) : Array.isArray(v) ? v.length > 0 : Boolean(v); };
/**
 * @param {object} form checked by readForm
 * @param {{ book: object | null, rates: object, ledger: object, members?: object[], member?: object, today: string, restore: (text: string) => string }} known
 * @returns {string | { read: string } | null} the answer; or a question in Barakah's own words that its usual steps answer; or null
 */
export function answerForm(form, known) {
  if (form.ask === "gain" || !(form.ask in DO)) { if (!(form.ask in PLANS)) return null; }
  // Another person's money is theirs. Their own name in the question is this person.
  if (form.whose === "person" || form.person) {
    const name = form.person ? known.restore(form.person) : "", self = known.member?.name && name && known.member.name.toLowerCase().split(/\s+/).includes(name.toLowerCase().split(/\s+/)[0]);
    const about = ["what_if", "goal", "debt", "runway", "zakat", "owed_to_me"].includes(form.ask);
    if (self) form = { ...form, whose: "me", person: "" };
    else if (about) form = { ...form, whose: "me", person: "", someone: name || "them" };
    else {
      return PRIVATE;
    }
  }
  const homes = [];
  form = { ...form, also: form.also || [] };
  // A city: found by its name, or else the country it is in, when money is kept there.
  for (const field of ["things", "than_things"]) for (const t of form[field].filter((x) => x.as === "place")) {
    const c = new Asked({ ...form, [field]: [] }, known), f = c.figures || c.family, code = t.english && f.homes.find((h) => homeName(h).toLowerCase() === t.english.toLowerCase() || new RegExp(`^(?:the )?(?:${countryWords(h)})$`, "iu").test(t.english)), city = `“${known.restore(t.said)}”`;
    if (match({ ...t, english: "", as: "" }, f, { said: known.restore(t.said) })) continue;
    if (!code) return `I can't tell what belongs to ${city}. Daily keeps the country of each wallet, not the city. Ask again with a country (${f.homes.map(homeName).join(", ")}), a wallet or a category.`;
    form = { ...form, [field]: form[field].filter((x) => x !== t), countries: field === "things" ? [code, ...form.countries.filter((x) => x !== code)] : [...new Set([...form.countries, code])] };
    homes.push(`Daily keeps countries, not cities, so ${city} is all of ${homeName(code)} here.`);
  }
  let c = new Asked(form, known);
  // Nobody said whose, and this person has none of it: the family's is what they can mean.
  if (form.whose === "" && c.mine && ["total", "average", "trend", "rank", "compare", "share"].includes(form.ask) && !STOCKS.includes(form.measure) && !["shop", "wallet", "weekday", "day", "week"].includes(form.by) && form.things.length && c.things().lost.length === 0 && FLOWS.includes(measureOf(c)) && !c.rows(measureOf(c), c.things().found).length) {
    const family = new Asked({ ...form, whose: "family" }, { ...known, book: null });
    if (!family.things().lost.length) { c = family; form = c.form; }
  }
  if (!c.figures) return `${NO_DAILY} Open **Daily** and add what you spend and earn, or ask about our family.`;
  if (form.countries.length && form.topic !== "exchange_rate") { const away = form.countries.filter((x) => !c.figures.homes.includes(x)); if (away.length) return `There is no money kept in ${away.map(inHome).join(" or ")}, so there is nothing to work out for it. ${c.mine ? "Your Daily has" : "Family has"} ${c.figures.homes.map(inHome).join(" and ")}.`; }
  if (form.when.period && !c.time()) return null;
  const later = c.time();
  if (later?.ahead && LOOKS_BACK.includes(form.ask)) {
    const usual = { period: "last_months", n: 6, from: "", to: "" }, name = daysOf(usual, c.today).name;
    form = { ...form, when: usual }; c.form = form; c.later = later;
    if (form.topic !== "needs") homes.push(`${later.name} has not come yet, so this is what the last months were: ${name}.`);
  }
  if (form.than_when.period && daysOf(form.than_when, c.today)?.ahead) { form = { ...form, than_when: { period: "usual", n: 0, from: "", to: "" } }; c.form = form; homes.push("The other time has not come yet, so a usual one is taken for it."); }
  c.used.clear();
  const can = USES[form.ask].split(" "), not = Object.keys(CANNOT).filter((f) => filled(form, f) && !can.includes(f) && !(f === "by" && ANYWAY[form.ask]?.split(" ").includes(form.by))).map((f) => CANNOT[f](c));
  // "How much have I invested in X", with no time named: what its wallets say was put in, which began before the first transaction here.
  const into = form.ask === "total" && wholeTime(form) && !form.amounts.length && !form.except.length && !form.by && !form.of && c.mine && (measureOf(c) === "invested" || (measureOf(c) === "moved" && form.things.every((t) => t.as === "to"))) ? c.things().found : [];
  const putIn = into.length > 0 && into.every((x) => x.wallets?.length && x.wallets.every((w) => HOLDS_CASH.includes(w.kind) && w.start != null));
  const answer = putIn ? [PLANS.gain(c), measureOf(c) === "moved" && `Moved in by transactions in Daily: ${c.money(sumOf(c.rows("moved", into)))}.`].filter(Boolean).join("\n\n") : (DO[form.ask] || PLANS[form.ask])(c);
  if (answer === PRIVATE) return PRIVATE;
  if (c.cannot) not.push(c.cannot);
  const said = (t) => ["things", "than_things"].some((f) => form[f].includes(t)) && saysNothing(t);
  // Whatever the form holds and no sum took is said, so that a part of the question is never passed over.
  for (const f of ["things", "than_things", "except"]) { const over = can.includes(f) ? form[f].filter((t) => !c.used.has(t) && !said(t)) : []; if (over.length) not.push(CANNOT[f]({ said: (list) => c.said(list), form: { [f]: over } })); }
  if (can.includes("when") && filled(form, "when") && !c.used.has("when")) not.push(CANNOT.when(c));
  if (can.includes("than_when") && filled(form, "than_when") && !c.used.has("than_when")) not.push(CANNOT.than_when(c));
  for (const a of form.amounts.filter((x) => !c.used.has(x))) not.push(`use “${known.restore(a.n)}${a.unit === "percent" ? "%" : ""}”`);
  for (const t of new Set(c.unread)) not.push(t);
  const second = [];
  if (typeof answer === "string") for (const more of form.also) { const got = more === "why" ? why(c) : more === "what_for" ? whatFor(c) : "Whether it is wise is yours to decide. These are the figures to go by, not advice."; if (got) second.push(got); else if (!c.answers?.includes(more)) not.push(more === "why" ? "say why" : "say what it was for"); }
  if (!answer || typeof answer === "object") return answer && not.length ? { ...answer, head: [`I can't ${not.join(", or ")} here. The nearest I can give is this.`, answer.head].filter(Boolean).join("\n\n") } : answer || null;
  const parts = [not.length ? `I can't ${not.join(", or ")} here. The nearest I can give is this.` : "", answer, ...second];
  if (c.nearFamily) { const f = new Asked({ ...form, whose: "family", by: "" }, { ...known, book: null }), measure = measureOf(f), { found, lost } = f.things(); if (FLOWS.includes(measure) && !lost.length && !["moved", "paid_off"].includes(measure)) parts.push(`${f.head(f.title(measure, found), c.nearFamily)}: **${f.money(sumOf(f.in(f.rows(measure, found), c.nearFamily)))}** in whole months.`); }
  if (c.wholeYear) c.notes.push(`Some of ${c.wholeYear.join(" and ")} is kept only as one total for the year, so it is not in this.`);
  if (c.growth && ["income", "saved"].includes(measureOf(c)) && !["forecast", "what_if", "afford", "goal"].includes(form.ask)) { const p = c.about?.period, n = form.ask === "total" && p ? sumOf(c.in(c.rows("income", c.about.found), p).filter((r) => c.paper(r))) : 0; c.notes.push(`${n > 0 ? `${c.money(n)} of this` : "Part of this"} is growth in the value of investments, which is not money to spend.`); }
  c.notes.push(...homes, ...c.odd.values());
  if (c.notes.length) parts.push(`_${c.notes.join(" ")}_`);
  if (c.ownNote) parts.push(NOTE);
  return parts.filter(Boolean).join("\n\n");
}
