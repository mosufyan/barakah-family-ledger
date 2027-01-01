/** The kinds of question about later, and about what is set aside, owed or planned. Used by formAnswer.js only. */
import { dailySums, GROWS, HOLDS_CASH, knownText, putInBy, shareOf, shareText } from "../../src/daily/book.js";
import { currencyOf } from "../../src/countries.js";
import { homeName } from "../../src/homes.js";
import { addDays, addMonths, monthHolding } from "../../src/daily/day.js";
import { DO, EVERYDAY, HOLDS, NO_DAILY, percent } from "./formAnswer.js";
import { typical } from "./usualMonth.js";
import { sumOf } from "./formFigures.js";
import { daysOf, dayName, justBefore, lengthOf, monthsBetween, named } from "./formTime.js";
import { monthName, NEEDED } from "./insights.js";

const A_MONTH = { day: 365 / 12, week: 52 / 12, month: 1, year: 1 / 12, "": 1, time: 1 };
/** "bKash" and "iPhone" keep their own capitals. */
const cap = (t) => (/^\p{Ll}\p{Lu}/u.test(t) ? t : t.charAt(0).toUpperCase() + t.slice(1));
const clean = (name) => String(name).replace(/["`\n[\]*_]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40) || "Other";
const lines = (...list) => list.flat().filter((x) => x !== null && x !== undefined && x !== false).join("\n");
const own = (c) => { if (!c.own) return false; if (!c.mine) c.useOwn(); return true; };
/** No time was named, or all of it. */
export const wholeTime = (form) => ["", "today", "all", undefined].includes(form.when?.period) && !form.when?.from;
const perMonth = (a) => (a ? a.n * A_MONTH[a.per] : 0);
/** "2 years and 3 months". */
export function long(months) {
  const n = Math.max(1, Math.ceil(months - 0.001)), y = Math.floor(n / 12), m = n % 12, one = (x, word) => `${x} ${word}${x === 1 ? "" : "s"}`;
  return [y && one(y, "year"), m && one(m, "month")].filter(Boolean).join(" and ");
}
const monthIn = (c, months) => monthName(addMonths(`${c.today.slice(0, 7)}-01`, Math.max(1, Math.ceil(months - 0.001))).slice(0, 7));
/** Money put in every month, with what was there, growing at a yearly rate. */
export function grown(have, put, rate, months) { const r = rate / 1200; return r ? have * (1 + r) ** months + (put * ((1 + r) ** months - 1)) / r : have + put * months; }
/** Months until a debt is paid, or Infinity when the payment does not even cover the interest. */
export function payoff(owed, pay, rate = 0) { const r = rate / 1200; if (!(pay > 0) || (r && owed * r >= pay)) return Infinity; return r ? -Math.log(1 - (owed * r) / pay) / Math.log(1 + r) : owed / pay; }
/** Months from the time or the length given. */
function monthsGiven(c) {
  const a = c.form.amounts.find((x) => ["months", "years", "weeks", "days"].includes(x.unit) && !["now", "then"].includes(x.role));
  if (a) {
    const p = c.form.when.period ? daysOf(c.form.when, c.today, true) : null, n = c.number(a) * { months: 1, years: 12, weeks: 12 / 52, days: 12 / 365 }[a.unit];
    // The same length said in both places is one length.
    if (p?.ahead && Math.abs(monthsBetween(c.today, p.full).length - 1 - n) <= 1) c.used.add("when");
    return n;
  }
  const p = c.time("", true);
  return p?.ahead ? Math.max(1, monthsBetween(c.today, p.full).length - (p.full.slice(8) < "15" ? 1 : 0) - (c.today === monthHolding(c.today, 1).end ? 1 : 0)) : 0;
}
/** What a wallet, or a kind of wallet, usually gains a month: over the last six finished months, one odd month left out. */
function pace(c, measure, picked) {
  const then = daysOf({ period: "last_months", n: 6 }, c.today), from = [then.start, c.figures.first].sort().at(-1), months = monthsBetween(from, then.end), at = (day) => sumOf(c.held(measure, picked, day));
  if (!months.length) return 0;
  const ends = [addDays(from, -1), ...months.map((m) => monthHolding(`${m}-01`, 1).end)].map(at), gained = months.map((_, i) => ends[i + 1] - ends[i]), { mean, odd, all } = typical(gained);
  if (odd >= 0) c.oddMonth(picked.length ? c.title("worth", picked) : { cash: "Ready cash", savings: "Savings", investments: "Investments", debt: "Debts", worth: "Net worth" }[measure], months[odd], gained[odd], all);
  return mean;
}
const paidIn = (c, wallet) => { const { month } = c.usual("moved", [{ kind: "wallet", as: "to", wallets: [wallet], fits: () => true }], { countries: [] }); return c.figures.convert(month, c.unit, wallet.currency); };
/** The new amount and the one it takes the place of, when they said both: "80 instead of 50". */
function prices(c) {
  const list = c.form.amounts.filter((a) => a.unit === "money" && !["target", "have", "over", "under", "limit"].includes(a.role)), told = list.find((a) => a.role === "was"), next = list.find((a) => a !== told && a.role === "change") || list.find((a) => a !== told), was = told || (c.form.change === "to" && list.length === 2 ? list.find((a) => a !== next) : null);
  return { next: next ? c.worth(next) : null, was: was ? c.worth(was) : null };
}
/** How much less, more or to: a part of what is now. null when no part was said. */
function partOf(c) {
  const { change } = c.form, a = c.form.amounts.find((x) => ["percent", "part"].includes(x.unit) && x.role !== "rate");
  if (change === "stop") return 0;
  if (change === "half") return 0.5;
  if (change === "double") return 2;
  if (!a) return null;
  const share = c.number(a) / (a.unit === "percent" ? 100 : 1);
  return change === "to" ? share : change === "less" ? 1 - share : 1 + share;
}
/** A thing that is no wallet, where only wallets count: said, not passed over. */
const onlyWallets = (c, found) => { const list = found.filter((m) => !m.wallets).map((m) => `“${m.said}”`); if (list.length) c.unread = [...(c.unread || []), `look at ${list.join(" and ")}, which is not a wallet,`]; };
const sooner = (then, now) => { const n = Math.ceil(now - 0.001) - Math.ceil(then - 0.001); return n > 0 ? `**${long(n)} sooner**` : n < 0 ? `**${long(-n)} later**` : "in the same month"; };
const missing = (c, lost) => `I can't find ${c.said(lost)} in your Daily.`;

export const PLANS = {
  budget(c) {
    if (!own(c)) return NO_DAILY;
    const { book, sums } = c.figures, { countries, topic, order } = c.form;
    if (!book.budget.sections.some((s) => s.lines.length)) return "You have no budget yet. Ask me to “suggest a budget”, or make one in Daily under Budget.";
    const mine = countries.length === 1 ? dailySums(book, c.known.rates, c.today, countries[0]) : sums, startDay = book.budget.startDay || 1, asked = c.time("this_month"), { found, lost } = c.things();
    if (lost.length) return `${missing(c, lost)} Your budgets are for ${[...new Set(book.budget.sections.flatMap((s) => s.lines).map((x) => c.figures.names.categories.find((k) => k.id === x.category)?.name).filter(Boolean))].slice(0, 12).join(", ")}.`;
    const nameOf = (id) => c.figures.names.categories.find((k) => k.id === id)?.name || "Other", groupOf = (id) => c.figures.names.groups.find((g) => g.id === c.figures.names.categories.find((k) => k.id === id)?.group)?.name;
    const month = (day) => {
      const period = monthHolding(day, startDay), now = mine.progress(period), all = new Map();
      for (const s of now.sections) for (const x of s.lines) { if (found.length && !found.some((m) => m.fits({ ids: [x.category], names: [nameOf(x.category)], group: groupOf(x.category), note: "" }))) continue; const key = `${x.category}|${s.country || ""}`, at = all.get(key) || { name: nameOf(x.category), country: s.country || "", planned: 0, spent: 0 }; at.planned += x.planned; at.spent = Math.max(at.spent, x.spent); all.set(key, at); }
      return { period, lines: [...all.values()].map((x) => ({ ...x, left: x.planned - x.spent })) };
    };
    c.unit = mine.currency; c.whole = false;
    const several = countries.length === 1 || mine.countries.length < 2, title = (x) => `${clean(x.name)}${several || !x.country ? "" : `, ${homeName(x.country)}`}`, months = monthsBetween(asked.start < c.figures.first ? c.figures.first : asked.start, asked.end), what = found.length ? `${cap(found.map((m) => m.label).join(" and "))} budget` : "Budget";
    if (found.length && !month(c.today).lines.length) { const usual = c.usual("spending", found); return `You have no budget for ${found.map((m) => m.label).join(" or ")}. You usually spend **${c.money(usual.month)}** a month on it.`; }
    if (topic === "times_over" || months.length > 1) {
      const span = months.length > 1 ? months : monthsBetween([addMonths(`${c.today.slice(0, 7)}-01`, -11), c.figures.first].sort().at(-1), c.today), each = span.map((m) => ({ m, ...month(`${m}-${String(Math.min(28, startDay)).padStart(2, "0")}`) })), when = named(`${span[0]}-01`, monthHolding(`${span.at(-1)}-01`, 1).end);
      const tally = new Map(); for (const x of each) for (const l of x.lines) { const at = tally.get(title(l)) || { n: 0, spent: 0, planned: 0, over: [] }; at.spent += l.spent; at.planned += l.planned; if (l.left < -0.004) { at.n += 1; at.over.push(x.m); } tally.set(title(l), at); }
      const list = [...tally].sort((a, b) => (order === "least" ? a[1].n - b[1].n || a[1].spent / a[1].planned - b[1].spent / b[1].planned : b[1].n - a[1].n || b[1].spent / b[1].planned - a[1].spent / a[1].planned));
      return lines(c.head(what, when), "", list.slice(0, 12).map(([k, x]) => `- **${k}:** over in **${x.n} of ${span.length}** months, ${c.money(x.spent)} spent of ${c.money(x.planned)}${list.length === 1 && x.n ? `\n  Over in ${x.over.map(monthName).join(", ")}` : ""}`), "", "This sets today's budget beside each of those months.");
    }
    const now = month(asked.start > c.today ? c.today : [asked.end, c.today].sort()[0]), planned = now.lines.reduce((n, x) => n + x.planned, 0), spent = now.lines.reduce((n, x) => n + x.spent, 0), left = planned - spent, period = daysOf({ period: "range", from: now.period.start, to: now.period.end }, c.today), add = c.amount(["price", "extra", "put", "limit", "change", "part"]);
    if (topic === "limit") return lines(c.head(what, period), "", `**${c.money(planned)}** a month${now.lines.length > 1 ? " in all" : ""}.`, "", now.lines.length > 1 && now.lines.map((x) => `- **${title(x)}:** ${c.money(x.planned)}`));
    const over = now.lines.filter((x) => x.left < -0.004), show = [...(topic === "over" ? over : now.lines)].sort((a, b) => (order === "least" ? a.spent / (a.planned || 1) - b.spent / (b.planned || 1) : b.spent / (b.planned || 1) - a.spent / (a.planned || 1))), days = lengthOf({ start: c.today, end: now.period.end });
    const line = (x) => `- **${title(x)}:** ${c.money(x.spent)} of ${c.money(x.planned)} (${percent(x.spent, x.planned)}), ${x.left < 0 ? `**${c.money(-x.left)} over**` : `${c.money(x.left)} left`}`;
    return lines(c.head(what, period), "", left < -0.004 ? `**${c.money(-left)} over**: ${c.money(spent)} spent of ${c.money(planned)} (${percent(spent, planned)}).` : `**${c.money(left)} left**: ${c.money(spent)} spent of ${c.money(planned)} (${percent(spent, planned)}).`,
      add && `${add.n <= left ? "Yes" : "No"}, ${c.money(add.n)} more ${add.n <= left ? `fits: ${c.money(left - add.n)} would be left` : `does not fit: it would be ${c.money(add.n - left)} over`}.`,
      now.period.end >= c.today && left > 0 && days > 1 && !add && `That is ${c.money(left / days)} a day until ${dayName(now.period.end)}.`,
      now.lines.length > 1 && ["", topic === "over" ? (over.length ? `Over in ${over.length} of ${now.lines.length}:` : `None of your ${now.lines.length} budgets is over.`) : null, ...show.slice(0, c.form.top || 14).map(line)]);
  },
  budget_idea(c) {
    if (c.form.when.period && !["this_month", "next_month"].includes(c.form.when.period) && !c.time("", true)?.ahead) c.used.delete("when"); else c.used.add("when");
    const { found, lost } = c.things(), limit = c.amount(["limit", "price", "target", "change", "put", "have", "extra"]), family = !c.mine;
    if (lost.length) return lines(missing(c, lost), "", "Name a category as it is in Daily, or ask me to “suggest a budget” for everything.");
    // Giving is theirs to decide. What is usual is all that is said.
    const giving = c.form.measure === "given" || (found.length > 0 && found.every((m) => ["zakat", "sadaqah", "sadaqa", "mosque", "charity", "giving", "donations"].includes(String(m.label).toLowerCase())));
    if (giving && !limit) {
      const gave = found.length ? c.usual("spending", found) : c.usual("given"), earned = c.usual("income"), title = found.length ? c.title("spending", found) : "Giving";
      return lines(c.head(title, gave.name), "", `How much to give is yours to choose. There is no set amount for what is given freely.`, gave.month > 0.004 ? `You usually give **${c.money(gave.month)}** a month${earned.month > 0 ? `, ${percent(gave.month, earned.month)} of what usually comes in` : ""}.` : "Nothing is written down for it in these months.", earned.month > 0 && `For comparison, 1% of what usually comes in is ${c.money(earned.month / 100)}, and 2.5% is ${c.money(earned.month / 40)}.`);
    }
    if (!found.length) {
      if (limit && ["limit", "price", "change"].includes(limit.role)) {
        const spent = c.usual("spending"), want = perMonth(limit);
        return lines(c.head("A budget for a month", spent.name), "", `You usually spend **${c.money(spent.month)}** a month. ${want >= spent.month ? `${c.money(want)} is ${c.money(want - spent.month)} above that, so it is realistic.` : `${c.money(want)} means spending **${c.money(spent.month - want)} less** a month (${percent(spent.month - want, spent.month)}).`}`, "", want < spent.month && "The biggest categories, each cut by the same part:", want < spent.month && tops(c, spent).map(([k, n]) => `- **${clean(k)}:** ${c.money(n)}, down to ${c.money((n * want) / spent.month)}`));
      }
      return { read: `suggest a budget${family ? " for our family" : ""}${limit ? ` that saves ${limit.said} a month` : ""}`, head: c.head("A suggested budget", "from what is usually spent") };
    }
    const spent = c.usual("spending", found), want = perMonth(limit), months = new Map(); for (const [i, n] of spent.all.entries()) months.set(i, n);
    const all = [...months.values()], title = c.title("spending", found);
    if (limit) { const kept = all.filter((n) => n <= want).length; return lines(c.head(`${title} on ${c.money(want)} a month`, spent.name), "", want >= spent.month ? `**Yes, that is realistic.** You usually spend ${c.money(spent.month)} a month, ${c.money(want - spent.month)} less than that.` : `**That would be ${spent.month - want > spent.month * 0.25 ? "hard" : "a stretch"}.** You usually spend ${c.money(spent.month)} a month, so it means **${c.money(spent.month - want)} less** (${percent(spent.month - want, spent.month)}).`, `You kept to it in ${kept} of the last ${all.length} months. The lowest was ${c.money(Math.min(...all, spent.month))} and the highest ${c.money(Math.max(...all, spent.month))}.`); }
    const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, spent.month))) - 1), idea = Math.ceil(spent.month / step) * step;
    return lines(c.head(`A budget for ${title}`, spent.name), "", `**${c.money(idea)} a month.** You usually spend ${c.money(spent.month)}, between ${c.money(Math.min(...all, spent.month))} and ${c.money(Math.max(...all, spent.month))}.`, `To spend a tenth less, set ${c.money(Math.round((spent.month * 0.9) / step) * step || spent.month * 0.9)}.`);
  },
  forecast(c) {
    const { measure } = c.form, stock = ["cash", "savings", "investments", "debt", "worth"].includes(measure), asked = c.time("next_month", true), gathers = ["saved", "invested"].includes(measure) && c.form.when.period === "next_ramadan", period = gathers ? { ...asked, start: c.today, end: addDays(asked.start, -1), full: addDays(asked.start, -1), name: `from now until ${dayName(asked.start)}` } : asked, target = c.amount(["target", "over", "limit", "price", "have"]);
    if (stock && !own(c)) return NO_DAILY;
    const { found, lost } = c.things();
    if (lost.length) return `${missing(c, lost)} So I can't say what comes. Name it as it is written there. A forecast of everything would not answer it.`;
    const end = period.full, whole = period.start.endsWith("-01") && end === monthHolding(end, 1).end && period.start > c.today, months = whole ? monthsBetween(period.start, end).length : Math.max(0, lengthOf({ start: [addDays(c.today, 1), period.start].sort()[1], end }) / 30.44);
    if (stock || (found.length && found.every((m) => m.wallets) && !["spending", "income"].includes(measure))) {
      const kind = stock ? measure : "worth", now = sumOf(c.held(kind, found)), step = pace(c, kind, found), ahead = Math.max(1, monthsBetween(c.today, end).length - 1), then = now + step * ahead, title = found.length ? c.title("worth", found) : { cash: "Ready cash", savings: "Savings", investments: "Investments", debt: "Debts", worth: "Net worth" }[kind], sign = kind === "debt" ? -1 : 1;
      return lines(c.head(title, `by ${dayName(end)}`), "", `About **${c.money(Math.max(sign * then, kind === "debt" ? 0 : -Infinity))}**, if the last six months go on.`, step < 0 && sign > 0 && now > 0 && `At that pace it lasts about **${long(now / -step)}**.`, `It is ${c.money(sign * now)} now and ${step * sign >= 0 ? "grows" : "falls"} by about ${c.money(Math.abs(step))} a month.`, target && `That is ${sign * then >= target.n ? `**enough** for ${c.money(target.n)}, with ${c.money(sign * then - target.n)} over` : `**${c.money(target.n - sign * then)} short** of ${c.money(target.n)}`}.`);
    }
    if (gathers) c.form = { ...c.form, when: { period: "", n: 0, from: "", to: "" } };
    const flow = ["income", "saved", "invested", "given", "paid_off", "moved"].includes(measure) ? measure : "spending", usual = c.usual(flow, found), so = !gathers && period.start <= c.today ? c.value(flow, found, { ...period, end: c.today }) : 0, total = so + usual.month * months, title = c.title(flow, found);
    if (found.length && !usual.month && !so) return lines(c.head(title, period), "", "**Nothing was written down** for it in the last six months, so there is no pace to go by.", yearly(c, flow, found));
    if (!usual.months) return `${c.head(title, period)}\n\nThere is no finished month to go by yet.`;
    return lines(c.head(title, gathers ? period : daysOf({ period: "range", from: period.start, to: end }, c.today, true)?.name || period.name), "", `About **${c.money(total)}**, if the last months go on.`, so > 0 && `${c.money(so)} so far, and about ${c.money(total - so)} still to come.`, `A usual month is ${c.money(usual.month)}, from ${usual.name}.`, flow === "saved" && !found.length && `Income ${c.money(c.usual("income").month)} less spending ${c.money(c.usual("spending").month)}.`, target && `That is ${total >= target.n ? "above" : "below"} ${c.money(target.n)} by ${c.money(Math.abs(total - target.n))}.`, flow === "spending" && !found.length && ["", "The biggest parts:", ...tops(c, usual).map(([k, n]) => `- **${clean(k)}:** ${c.money(n * (so ? 1 : months))}${so ? " a month" : ""}`)]);
  },
  what_if(c) {
    const { change, measure, someone, topic } = c.form;
    if (topic === "exchange_rate") return rateMoves(c);
    if (change === "clear") return PLANS.debt(c);
    if (someone) { const mine = c.usual("saved"), cash = own(c) ? sumOf(c.held("cash")) + sumOf(c.held("savings")) : 0; return lines(`${cap(someone)}'s income is kept in their own Daily, so I can't take it out of your family's money.`, "", c.head("What you could count on alone", mine.name), "", `- **Your income:** ${c.money(c.usual("income").month)} a month`, `- **Your spending:** ${c.money(c.usual("spending").month)} a month`, `- **Left:** ${c.money(mine.month)} a month`, `- **Ready cash and savings:** ${c.money(cash)}`, monthsGiven(c) > 1 && `\nOver ${long(monthsGiven(c))}, what is ${mine.month < 0 ? "missing" : "left"} comes to about ${c.money(Math.abs(mine.month) * monthsGiven(c))}.`); }
    const { found, lost } = c.things([...c.form.things, ...c.form.than_things]), wallets = found.flatMap((m) => m.wallets || []), { next: money, was } = prices(c);
    // A payment on a debt, or into something saved for, is about when it ends, not about what is left each month.
    if (own(c) && (wallets.some((w) => w.kind === "debt") || (["debt", "paid_off"].includes(measure) && !found.length && !lost.length))) return PLANS.debt(c);
    const target = c.form.amounts.some((x) => x.role === "target"), rate = c.amount(["rate"], ["percent"]), length = monthsGiven(c), months = length || 12;
    if (own(c) && (target || wallets.some((w) => w.goal > 0)) && (money || partOf(c) !== null)) return PLANS.goal(c);
    const times = c.form.amounts.find((a) => a.unit === "times"), pots = wallets.filter((w) => !HOLDS.cash(w)), gives = found.some((m) => !m.wallets), invests = !gives && (["invested", "saved", "savings", "investments"].includes(measure) || money?.role === "put" || (rate && money) || pots.length > 0);
    // An investment worth more or less: its value moves, no money does.
    if (pots.length && !gives && !money && ["worth", "investments"].includes(measure) && partOf(c) !== null && change !== "stop") {
      const now = sumOf(c.held("worth", found)), then = now * partOf(c), all = sumOf(c.held("worth"));
      if (lost.length) c.note(missing(c, lost));
      return lines(c.head(pots.map((w) => clean(w.name)).join(" and "), "if its value changed"), "", `It would be worth **${c.money(then)}**, ${c.money(Math.abs(then - now))} ${then >= now ? "more" : "less"} than ${c.money(now)} now.`, `Net worth would go from ${c.money(all)} to ${c.money(all + then - now)}. Nothing changes in what you can spend.`);
    }
    if (invests && money) {
      if (lost.length) c.note(missing(c, lost));
      const every = money.per || money.role === "put" || was || ["to", "more", "start"].includes(change) && !c.form.amounts.some((x) => x.role === "have"), put = every ? perMonth(money) : 0, have = c.amount(["have"]), there = pots.length ? sumOf(c.held("worth", found)) : 0, start = (have ? have.n : 0) + (every ? 0 : money.n), end = grown(start, put, rate?.n || 0, months), paid = start + put * months, old = was && grown(start, perMonth(was), rate?.n || 0, months);
      return lines(`${put ? `${c.money(put)} a month` : c.money(start)} for ${long(months)}${rate ? ` at ${rate.n}% a year` : ""}`, "", rate ? `About **${c.money(end)}**: ${c.money(paid)} put in and ${c.money(end - paid)} of growth.` : `**${c.money(end)}** put aside, with no growth counted.`, there > 0 && `With the ${c.money(there)} already in ${pots.map((w) => clean(w.name)).join(" and ")}, it would be ${c.money(grown(start + there, put, rate?.n || 0, months))}.`, old && `At ${c.money(perMonth(was))} a month it would be ${c.money(old)}, so this is **${c.money(Math.abs(end - old))} ${end >= old ? "more" : "less"}**.`, rate && "Investments go up and down, so this is a sum, not a promise.");
    }
    if (lost.length && !(money && ["stop", "start", "to", ""].includes(change))) return `${missing(c, lost)} So I can't say what changes. Name it as it is written there, or tell me what it costs a month.`;
    const flow = measure === "income" || c.form.things.some((t) => t.as === "source") ? "income" : measure === "invested" && !gives ? "invested" : "spending", moves = !gives && flow !== "income" && (flow === "invested" || pots.length > 0), usual = c.usual(flow, found), year = found.length && !usual.month ? c.usual(flow, found, { most: 12 }) : null, wrote = lost.length ? 0 : year ? year.month : usual.month, price = perMonth(money), saved = c.usual("saved").month, part = partOf(c);
    // "My gym at 100 goes up 10%": the part is of the amount they gave.
    const given = change === "stop" || (part !== null && change !== "to") ? money : was, base = given ? perMonth(given) : wrote;
    if (found.length && !base && (part !== null || times || change === "less")) return lines(c.head(c.title(flow, found), "a usual month"), "", "**Nothing was written down** for it in the last year, so I can't say what would change.", yearly(c, flow, found), "Tell me what it costs a month and I can.");
    let then;
    if (times) { const n = usual.rows.length || 1, each = money ? money.n : sumOf(usual.rows) / n, much = each * c.number(times) * A_MONTH[times.per || "month"]; then = change === "less" ? Math.max(0, base - much) : change === "more" || change === "start" ? base + much : much; }
    else if (part !== null) then = base * part;
    else if (change === "to") then = price;
    else if (money) then = change === "less" ? Math.max(0, base - price) : base + price;
    else return "Tell me what would change and by how much, such as “a quarter less on groceries” or “rent at 1,200 a month”, and I can work it out.";
    const gap = (then - base) * (flow === "income" ? 1 : -1), title = lost.length && !found.length ? cap(c.said(lost)) : c.title(flow, found), after = saved + gap, invest = !moves && gap > 0 && flow === "spending" && (rate || ["invested", "investments"].includes(measure));
    return lines(c.head(title, `if it ${change === "stop" ? "stopped" : "changed"}`), "", moves ? `**${c.money(Math.abs(gap))} ${gap >= 0 ? "less" : "more"}** put aside each month, **${c.money(Math.abs(gap) * months)}** in ${long(months)}. Moving money is not spending, so income less spending stays the same.` : `**${c.money(Math.abs(gap))} ${gap >= 0 ? "more" : "less"}** left each month, **${c.money(Math.abs(gap) * months)}** in ${long(months)}.`,
      invest && (rate ? `Invested each month at ${rate.n}% a year, that would be about **${c.money(grown(0, gap, rate.n, months))}** after ${long(months)}: ${c.money(gap * months)} put in and ${c.money(grown(0, gap, rate.n, months) - gap * months)} of growth. Investments go up and down, so this is a sum, not a promise.` : `Invested, that is ${c.money(gap * months)} put in after ${long(months)}. Tell me a yearly rate and I can add the growth.`),
      given && wrote > 0 && Math.abs(wrote - base) > 0.005 && `That goes by the ${c.money(base)} a month you gave. Daily has ${c.money(wrote)} a month written down for it.`, base > 0 && `- **Now:** ${c.money(base)} a month${given ? "" : `, from ${(year || usual).name}`}`, base > 0 && `- **Then:** ${c.money(then)} a month`, !moves && `- **Left each month:** ${c.money(saved)} now, ${c.money(after)} then`, !moves && after < 0 && saved >= 0 && "\nThen more would go out than comes in.", lost.length > 0 && `\n${missing(c, lost)} So only the amount you gave is used.`);
  },
  goal(c) {
    if (!own(c)) return NO_DAILY;
    const { topic, order } = c.form, goals = c.figures.wallets.filter((w) => w.goal > 0), { found, lost } = c.things([...c.form.things, ...c.form.than_things]), picked = [...new Set(found.flatMap((m) => m.wallets || []))], bal = c.figures.balancesOn(c.today), target = c.amount(["target", "price", "limit"]), { next: put, was } = topic === "retire" ? { next: c.amount(["put", "extra", "change"]) } : prices(c), rate = c.amount(["rate"], ["percent"])?.n || 0;
    const ages = ["now", "then"].map((r) => c.form.amounts.find((a) => a.role === r)).map((a) => (a ? c.number(a) : 0)), have = c.amount(["have"]);
    if (topic === "retire" || (ages[0] && ages[1])) {
      const years = ages[0] && ages[1] > ages[0] ? ages[1] - ages[0] : monthsGiven(c) / 12, spend = c.usual("spending").month, held = sumOf(c.held("savings")) + sumOf(c.held("investments")), save = put ? perMonth(put) : Math.max(0, c.usual("saved").month), enough = spend * 12 * 25;
      if (!years) return lines(c.head("Stopping work", `today, ${dayName(c.today)}`), "", `You have ${c.money(held)} in savings and investments, and spend ${c.money(spend)} a month.`, `A common rule is 25 years of spending: **${c.money(enough)}**. Tell me your age now and the age you want to stop, and I can work out the years.`);
      const then = grown(held, save, rate, years * 12);
      return lines(c.head("Stopping work", ages[1] ? `at ${ages[1]}, in ${long(years * 12)}` : `in ${long(years * 12)}`), "", `By then you could have about **${c.money(then)}**: ${c.money(held)} in savings and investments now, and ${c.money(save)} a month${rate ? ` at ${rate}% a year` : ", with no growth counted"}.`, `At today's spending of ${c.money(spend)} a month, that lasts about **${long(then / Math.max(1, spend))}**.`, `A common rule is 25 years of spending, ${c.money(enough)}, so it is ${then >= enough ? "enough" : `${c.money(enough - then)} short`}.`, then < enough && `To reach it: about ${c.money((enough - held) / (years * 12))} a month.`);
    }
    const about = (w) => { const held = bal.get(w.id) || 0, left = Math.max(0, w.goal - held), usual = paidIn(c, w); return { w, held, left, usual, text: (n) => c.money(n, w.currency) }; };
    const say = (g) => `- **${clean(g.w.name)}:** ${g.text(g.held)} of ${g.text(g.w.goal)} (${percent(g.held, g.w.goal)}), ${g.left ? `${g.text(g.left)} to go${g.usual > 0 ? `, about ${long(g.left / g.usual)} at the usual ${g.text(g.usual)} a month` : ""}` : "reached"}`;
    // No wallet named: the one with that very goal, or the only one saved in.
    onlyWallets(c, found);
    const near0 = (w) => Math.abs(c.figures.convert(w.goal, w.currency, c.unit) - (target?.n || -1)) < 1, savers = c.figures.wallets.filter((w) => w.kind === "savings"), guess = !picked.length && !lost.length && target && !c.form.amounts.some((a) => a.role === "have") ? [goals.filter(near0), savers].find((l) => l.length === 1)?.[0] : null;
    if (guess) c.note(`You named no wallet, so this counts what is in ${clean(guess.name)}.`);
    const single = picked.length === 1 ? picked[0] : guess, one = single ? about(single) : null, part = c.form.change ? partOf(c) : null, months = monthsGiven(c);
    if ((topic === "plan" || put || target || months || part !== null) && (one || target)) {
      const unit = one ? one.w.currency : c.unit, to = (a) => (a ? c.figures.convert(a.n, c.unit, unit) : 0), money = (n) => c.money(n, unit), goal = target ? to(target) : one.w.goal, held = have ? to(have) : one ? one.held : 0, left = Math.max(0, goal - held), extra = put && one && (put.role === "extra" || c.form.change === "more") && !was, every = put ? Math.max(0, (extra ? Math.max(0, one.usual) : c.form.change === "less" && one && !was ? Math.max(0, one.usual) : 0) + (c.form.change === "less" && one && !was ? -1 : 1) * c.figures.convert(perMonth(put), c.unit, unit)) : part !== null && one ? one.usual * part : 0, before = was ? c.figures.convert(perMonth(was), c.unit, unit) : one && one.usual > 0 && Math.abs(one.usual - every) > 0.005 ? one.usual : 0, name = one ? clean(one.w.name) : lost.length ? cap(c.said(lost)) : "Your goal";
      if (!goal) return `**${name}** has no goal set. Tell me how much you want to reach, or set it in Daily: open the wallet, then Goal.`;
      const head = c.head(name, `${money(goal)}${months ? ` in ${long(months)}` : ""}`), start = `You have ${money(held)}${one ? ` in ${name}` : ""}, so ${money(left)} is left.`, room = () => c.figures.convert(c.usual("saved").month, c.unit, unit);
      if (!left) return lines(head, "", `**You are there.** You have ${money(held)}.`);
      if (every && months) { const then = grown(held, every, rate, months); return lines(head, "", `With ${money(every)} a month you would have about **${money(then)}**, ${then >= goal ? `${money(then - goal)} more than you need` : `**${money(goal - then)} short**`}.`, start, `It takes ${money(left / months)} a month.`, before > 0 && `At ${money(before)} a month it would be ${money(grown(held, before, rate, months))}.`); }
      if (every) { const n = rate ? monthsTo(held, every, rate, goal) : left / every; return lines(head, "", `At ${money(every)} a month: **${long(n)}**, by **${monthIn(c, n)}**.`, before > 0 && (() => { const old = rate ? monthsTo(held, before, rate, goal) : left / before; return `At ${was ? "" : "the usual "}${money(before)} a month it takes ${long(old)}, by ${monthIn(c, old)}, so this is ${sooner(n, old)}.`; })(), start, rate > 0 && `With ${rate}% a year.`); }
      if (part === 0) return lines(head, "", "If nothing more is put in, it stays where it is and never gets there.", start);
      if (months) return lines(head, "", `**${money(left / months)} a month.**`, start, one?.usual > 0 && `You usually put in ${money(one.usual)} a month${one.usual >= left / months ? ", which is enough" : `, so ${money(left / months - one.usual)} more is needed`}.`, (() => { const n = room(); return n > 0 && `You usually have ${money(n)} left each month.`; })());
      const step = one?.usual > 0 ? one.usual : room();
      return lines(head, "", step > 0 ? `At ${one?.usual > 0 ? "the usual" : "all of what you usually have left,"} ${money(step)} a month: **${long(left / step)}**, by **${monthIn(c, left / step)}**.` : "Nothing is usually left over each month, so I can't say when.", start);
    }
    if (lost.length) return lines(missing(c, lost), "", goals.length ? ["Your goals are:", ...goals.map((w) => say(about(w)))] : "You have no goals yet. Open a savings wallet in Daily and set its goal.");
    if (one && !one.w.goal) return lines(`${clean(one.w.name)}, you, today`, "", `**${one.text(one.held)}** is in it. It has no goal set. Open the wallet in Daily to set one.`);
    const list = (picked.length ? picked.filter((w) => w.goal > 0) : goals).map(about);
    if (put) c.unread = [...(c.unread || []), `use “${put.said}” without knowing which goal it is for`];
    if (have && !(topic === "which" && list.some((g) => g.left > 0))) c.unread = [...(c.unread || []), `use “${have.said}” without knowing what it is for`];
    if (!list.length) return "You have no goals yet. Open a savings wallet in Daily and set its goal, and I can say how far it is.";
    const near = [...list].filter((g) => g.left > 0).sort((a, b) => b.held / b.w.goal - a.held / a.w.goal), far = order === "most", first = topic === "which" && near.length ? (far ? near.at(-1) : near[0]) : null, gift = have && first ? c.figures.convert(have.n, c.unit, first.w.currency) : 0;
    return lines(c.head(list.length === 1 ? clean(list[0].w.name) : "Your goals", `today, ${dayName(c.today)}`), "", first && `**${clean(first.w.name)}** is ${far ? "furthest from" : "nearest to"} its goal.${gift ? ` ${first.text(gift)} would ${gift >= first.left ? `finish it, with ${first.text(gift - first.left)} over` : `leave ${first.text(first.left - gift)} to go`}.` : ""}\n`, (first ? (far ? [...near].reverse() : near) : list).map(say), topic === "which" && list.length > 1 && (picked.length > 1 || c.form.also.includes("should") || !order) && whichFirst(c, list));
  },
  debt(c) {
    if (!own(c)) return NO_DAILY;
    const { topic, order, change } = c.form, { found, lost } = c.things([...c.form.things, ...c.form.than_things]), bal = c.figures.balancesOn(c.today), { next, was } = prices(c), onTop = next && !was && (next.role === "extra" || ["more", "less"].includes(change) || (change === "start" && next.role !== "put")), put = onTop ? null : next, extra = onTop ? next : null, part = change ? partOf(c) : null, length = monthsGiven(c), rate = c.amount(["rate"], ["percent"])?.n || 0, given = c.amount(["have", "target"]);
    if (given && (put || extra)) { const pay = perMonth(put || extra), n = payoff(given.n, pay, rate); return lines(`${c.money(given.n)} at ${c.money(pay)} a month${rate ? ` and ${rate}% a year` : ""}`, "", Number.isFinite(n) ? `**${long(n)}**, by **${monthIn(c, n)}**.${rate ? ` Interest would be about ${c.money(pay * n - given.n)}.` : " With no interest counted."}` : "That does not even cover the interest, so it would never be paid off."); }
    if (given && length && !found.length) { const r = rate / 1200, each = r ? (given.n * r) / (1 - (1 + r) ** -length) : given.n / length; return lines(`${c.money(given.n)} paid off in ${long(length)}${rate ? ` at ${rate}% a year` : ""}`, "", `**${c.money(each)} a month**${rate ? `, ${c.money(each * length - given.n)} of it interest` : ", with no interest counted"}.`); }
    const all = c.figures.wallets.filter((w) => w.kind === "debt" && (bal.get(w.id) || 0) < -0.004 && (!c.form.countries.length || c.form.countries.includes(c.figures.countryOf(w)))), named = [...new Set(found.flatMap((m) => m.wallets || []))].filter((w) => w.kind === "debt"), list = (named.length ? named : all).map((w) => ({ w, owed: Math.max(0, -(bal.get(w.id) || 0)), usual: paidIn(c, w), text: (n) => c.money(n, w.currency) })), inUnit = (d, n = d.owed) => c.figures.convert(n, d.w.currency, c.unit), total = list.reduce((n, d) => n + inUnit(d), 0);
    if (lost.length && !named.length) return lines(missing(c, lost), "", all.length ? ["What you owe:", ...list.map((d) => `- **${clean(d.w.name)}:** ${d.text(d.owed)}`)] : "You have no debts written down.");
    if (!list.length || total < 0.005) return `${c.head("Debts", `today, ${dayName(c.today)}`)}\n\n**You owe nothing** that is written down in Daily.`;
    list.sort((a, b) => (order === "least" || topic === "first" ? inUnit(a) - inUnit(b) : inUnit(b) - inUnit(a)));
    const head = c.head(list.length === 1 ? clean(list[0].w.name) : "Debts", `today, ${dayName(c.today)}`), end = (d, more = 0, pay = 0) => { const each = pay || d.usual + more, n = payoff(d.owed, each, rate); return Number.isFinite(n) ? `${long(n)}, by ${monthIn(c, n)}` : "never at this pace"; };
    onlyWallets(c, found);
    if (change === "clear") { const cash = sumOf(c.held("cash")), savings = sumOf(c.held("savings")), frees = list.reduce((n, d) => n + inUnit(d, d.usual), 0); return lines(head, "", `Paying it all off now takes **${c.money(total)}**.`, `- **Ready cash:** ${c.money(cash)} now, ${c.money(cash - total)} after`, `- **With savings:** ${c.money(cash + savings)} now, **${c.money(cash + savings - total)}** after`, frees > 0 && `It frees ${c.money(frees)} a month.`, cash + savings < total && "You do not have enough for that now."); }
    const pays = Boolean(put || extra || (part !== null && change !== "to"));
    if (!pays && length && topic !== "total" && c.time("", true)?.ahead !== false) return lines(c.head(list.length === 1 ? clean(list[0].w.name) : "Debts", `paid off in ${long(length)}`), "", list.map((d) => { const r = rate / 1200, each = r ? (d.owed * r) / (1 - (1 + r) ** -length) : d.owed / length; return `- **${clean(d.w.name)}:** **${d.text(each)}** a month for ${d.text(d.owed)}${d.usual > 0 ? `. The usual is ${d.text(d.usual)}, so ${each > d.usual ? `${d.text(each - d.usual)} more a month` : "that is already enough"}` : ""}`; }), "", !rate && "No interest is counted. Daily does not keep interest rates.");
    if (pays) {
      const d = list[0], inOwn = (x) => c.figures.convert(perMonth(x), c.unit, d.w.currency), now = was ? inOwn(was) : d.usual, pay = Math.max(0, put ? inOwn(put) : extra ? d.usual + (change === "less" ? -1 : 1) * inOwn(extra) : d.usual * part), old = payoff(d.owed, now, rate), then = payoff(d.owed, pay, rate), days = Number.isFinite(then) && Number.isFinite(old);
      return lines(c.head(clean(d.w.name), `${d.text(pay)} a month`), "", Number.isFinite(then) ? `Paid off in **${long(then)}**, by **${monthIn(c, then)}**.` : "That would never pay it off.", Number.isFinite(old) && now > 0 && Math.abs(now - pay) > 0.005 && `At ${was ? "" : "the usual "}${d.text(now)} a month it takes ${long(old)}, by ${monthIn(c, old)}${days ? `, so this is ${sooner(then, old)}` : ""}.`, days && rate > 0 && now > 0 && `Interest would be about ${d.text(Math.abs((now * old) - (pay * then)))} ${now * old >= pay * then ? "less" : "more"} in all.`, pay > now && now > 0 && `It takes ${d.text(pay - now)} more each month. You usually have ${c.money(c.usual("saved").month)} left.`, `${d.text(d.owed)} is still to pay.`, !rate && "No interest is counted. Daily does not keep interest rates.", list.length > 1 && `This puts it all on ${clean(d.w.name)}, the biggest of your ${list.length} debts.`);
    }
    if (given) {
      const d = list[0], lump = c.figures.convert(given.n, c.unit, d.w.currency), after = Math.max(0, d.owed - lump), old = payoff(d.owed, d.usual, rate), then = payoff(after, d.usual, rate);
      return lines(c.head(clean(d.w.name), `${d.text(lump)} paid at once`), "", after > 0 ? `**${d.text(after)}** would be left of ${d.text(d.owed)}.` : `**It would be paid off**, with ${d.text(lump - d.owed)} over.`, after > 0 && Number.isFinite(then) && `At the usual ${d.text(d.usual)} a month that takes ${long(then)}, by ${monthIn(c, then)}, ${sooner(then, old)}.`, list.length > 1 && `This puts it all on ${clean(d.w.name)}, the ${topic === "first" ? "smallest" : "biggest"} of your ${list.length} debts.`);
    }
    const goes = list.map((d) => `- **${clean(d.w.name)}:** ${d.text(d.owed)} left${d.usual > 0 ? `, ${d.text(d.usual)} a month, paid off in ${end(d)}` : ", with no regular payment"}`);
    if (topic === "first") return lines(head, "", `Start with **${clean(list[0].w.name)}**, the smallest: it is gone soonest, and its payment can then go to the next.`, "If one charges interest, pay that one first instead. Daily does not keep interest rates.", "", goes);
    if (list.length === 1) { const d = list[0], since = c.time(""), paid = since && !since.ahead ? c.value("paid_off", [{ kind: "wallet", as: "to", wallets: [d.w], fits: (r) => r.to === d.w.id }], since) : 0; return lines(head, "", `**${d.text(d.owed)}** still to pay.`, d.usual > 0 ? `At the usual ${d.text(d.usual)} a month it is paid off in **${end(d)}**.` : "There is no regular payment to go by.", paid > 0 && `Paid in ${since.name}: ${c.money(paid)}.`); }
    return lines(head, "", `**${c.money(total)}** in all.`, "", goes);
  },
  owed_to_me(c) {
    if (!own(c)) return NO_DAILY;
    const { found, lost } = c.things(), bal = c.figures.balancesOn(c.today), named = new Set(found.flatMap((m) => m.wallets || [])), list = c.figures.wallets.filter((w) => ["other", "debt"].includes(w.kind) && (bal.get(w.id) || 0) > 0.004 && (!named.size || named.has(w)));
    if (lost.length) c.notes.push(missing(c, lost));
    onlyWallets(c, found);
    if (!list.length) return `Money owed to you, today\n\nNothing is written down. To keep track of a loan you gave, make a wallet of the kind Other in Daily with the person's name, and move the money there.`;
    const total = list.reduce((n, w) => n + c.figures.convert(bal.get(w.id), w.currency, c.unit), 0);
    return lines(`Money owed to you, today, ${dayName(c.today)}`, "", `**${c.money(total)}**`, "", list.map((w) => { const back = c.value("moved", [{ kind: "wallet", as: "from", wallets: [w], fits: (r) => r.wallet === w.id }], daysOf({ period: "all" }, c.today)); return `- **${clean(w.name)}:** ${c.money(bal.get(w.id), w.currency)}${back > 0 ? `, ${c.money(back)} paid back so far` : ""}`; }));
  },
  afford(c) {
    if (!own(c)) return NO_DAILY;
    const two = prices(c), price = two.next || c.amount(["limit", "target", "have"]), left = c.usual("saved"), cash = sumOf(c.held("cash")), savings = sumOf(c.held("savings")), bills = c.figures.sums.upcoming(30).filter((x) => x.entry.type === "expense").reduce((n, x) => n + c.figures.convert(x.entry.amount, c.figures.sums.moneyOf(x.entry.wallet), c.unit), 0), { found } = c.things(), aside = c.usual("aside").month, what = found.length ? c.title("spending", found) : c.form.things.length ? cap(c.said(c.form.things)) : "Can you afford it";
    const facts = [`- **Ready cash:** ${c.money(cash)}`, bills > 0 && `- **Bills in the next 30 days:** ${c.money(bills)}`, `- **In savings:** ${c.money(savings)}`, `- **Usually left each month:** ${c.money(left.month)}`, aside > 0 && `- **Usually moved to savings, investments and debts:** ${c.money(aside)} a month`];
    // What is left goes to savings and debts first in most homes, so a yes must say when it comes out of that.
    const squeeze = (over) => over >= 0 && aside > 0 && over < aside && `You also usually move ${c.money(aside)} a month to savings, investments and debts. To keep all of that up, you would be ${c.money(aside - over)} a month short.`;
    if (!price) return lines(c.head(what, "without a price"), "", "How much would it cost? Tell me the amount and I can say. This is what you have:", "", facts);
    if (["day", "week", "month", "year"].includes(price.per)) { const each = perMonth(price), fixed = !two.was && c.form.change !== "start" ? onceAMonth(c, found) : 0, now = two.was ? perMonth(two.was) : c.form.change === "to" && found.length ? fixed || c.usual("spending", found).month : fixed;
      if (now > 0) { const gap = each - now, over = left.month - gap; return lines(c.head(what, `${c.money(each)} a month in place of ${c.money(now)}`), "", over >= 0 ? `**Yes.** It costs ${c.money(Math.abs(gap))} ${gap >= 0 ? "more" : "less"} each month than now. You usually have ${c.money(left.month)} left, so **${c.money(over)}** would remain.` : `**Not from what is usually left.** It costs ${c.money(gap)} more each month than now, and ${c.money(left.month)} is usually left: ${c.money(-over)} too little.`, squeeze(over), !two.was && c.form.change !== "to" && `If you would pay both, ${left.month >= each ? `${c.money(left.month - each)} would remain` : `it would be ${c.money(each - left.month)} too much`}.`, "", facts); }
      return lines(c.head(what, `${c.money(each)} a month`), "", left.month >= each ? `**Yes.** You usually have ${c.money(left.month)} left each month, so ${c.money(left.month - each)} would remain.` : `**Not from what is usually left.** You have ${c.money(left.month)} left in a usual month, ${c.money(each - left.month)} too little.`, squeeze(left.month - each), "", facts); }
    const later = c.time("", true), wait = later?.ahead ? monthsBetween(c.today, later.start).length - 1 : 0;
    if (wait > 0) { const then = cash + pace(c, "cash", []) * wait; return lines(c.head(what, `${c.money(price.n)} in ${monthName(later.start.slice(0, 7))}`), "", `**${then >= price.n ? "Yes" : then + savings >= price.n ? "Only with your savings" : "Not by then"}**, if the last months go on. You could have about ${c.money(then)} of ready cash by then, so ${then >= price.n ? `${c.money(then - price.n)} would be left` : `${c.money(price.n - then)} is missing`}.`, "", facts); }
    const free = cash - bills;
    return lines(c.head(what, c.money(price.n)), "", free >= price.n ? `**Yes.** After it and the bills of the next 30 days, about ${c.money(free - price.n)} of ready cash is left.` : cash + savings - bills >= price.n ? `**Only with your savings.** Ready cash is ${c.money(price.n - free)} short after bills. ${c.money(cash + savings - bills - price.n)} would be left in all.` : `**Not now.** You are ${c.money(price.n - (cash + savings - bills))} short, savings included.${left.month > 0 ? ` With ${c.money(left.month)} left each month, that takes about ${long((price.n - (cash + savings - bills)) / left.month)}.` : ""}`, "", facts);
  },
  runway(c) {
    if (!own(c)) return NO_DAILY;
    const { found, lost } = c.things(), pots = [...new Set(found.flatMap((m) => m.wallets || []))];
    if (lost.length) return missing(c, lost);
    onlyWallets(c, found);
    if (c.time("", true)?.ahead || (pots.length && pots.length === pots.filter(HOLDS.cash).length && !c.form.amounts.length && c.form.measure === "cash")) return PLANS.forecast(Object.assign(c, { form: { ...c.form, measure: c.form.things.length ? "" : "cash", when: c.form.when.period ? c.form.when : { period: "next_months", n: 3, from: "", to: "" } } }));
    const cash = sumOf(c.held("cash")), savings = sumOf(c.held("savings")), spend = c.usual("spending"), have = pots.length ? sumOf(c.held("worth", found)) : cash + savings, needs = spend.rows.filter((r) => NEEDED.test(`${r.name} ${r.group}`) || EVERYDAY.test(r.name)).reduce((n, r) => n + r.amount, 0) / Math.max(1, spend.months), title = pots.length ? `How long ${pots.map((w) => clean(w.name)).join(" and ")} would last` : "How long your money lasts", length = c.form.amounts.find((a) => a.unit === "months"), want = length ? c.number(length) : 0;
    if (!spend.month) return `${c.head("How long your money lasts", "today")}\n\nThere is no finished month of spending to go by yet.`;
    return lines(c.head(title, `today, ${dayName(c.today)}`), "", c.form.someone && `${cap(c.form.someone)}'s income is in their own Daily, so I can't take only that out. This is with no income at all.`, `**About ${(have / spend.month).toFixed(1).replace(/\.0$/, "")} months** with no income: ${c.money(have)} in ${pots.length ? pots.map((w) => clean(w.name)).join(" and ") : "ready cash and savings"}, and ${c.money(spend.month)} spent in a usual month.`, pots.some((w) => HOLDS.investments(w)) && "Investments have to be sold first, and their worth moves.", needs > 0 && needs < spend.month && `On needs alone, ${c.money(needs)} a month, it is about ${(have / needs).toFixed(1).replace(/\.0$/, "")} months.`, "", [...new Set(want ? [want] : [3, 6])].map((n) => `- **${n} months** is ${c.money(spend.month * n)}: ${have >= spend.month * n ? "you have it" : `${c.money(spend.month * n - have)} more to go`}`));
  },
  save_ideas(c) {
    const { found, lost } = c.things(), want = c.amount(null);
    if (lost.length) return lines(missing(c, lost), "", "Name a category or a shop as it is in Daily, or ask “where can I cut my spending?”.");
    if (!found.length) return { read: want ? `how can ${c.mine ? "I" : "our family"} save ${want.said} a month?` : c.mine ? "where can I cut my spending?" : "where can our family cut spending?", head: c.head("Where to save", "from the last months") };
    const usual = c.usual("spending", found), title = c.title("spending", found), shops = new Map(); for (const r of usual.rows) shops.set(r.note || r.name, (shops.get(r.note || r.name) || 0) + r.amount / usual.months);
    return lines(c.head(`Spending less on ${title}`, usual.name), "", `You usually spend **${c.money(usual.month)}** a month.`, want && `To save ${c.money(perMonth(want))} a month here, ${perMonth(want) <= usual.month ? `spend ${c.money(usual.month - perMonth(want))}: ${percent(perMonth(want), usual.month)} less` : "even nothing at all would not be enough"}.`, `- A tenth less saves ${c.money(usual.month * 0.1)} a month, ${c.money(usual.month * 1.2)} a year`, `- A quarter less saves ${c.money(usual.month * 0.25)} a month, ${c.money(usual.month * 3)} a year`, c.mine && shops.size > 1 && ["", "Where it goes, for each month:", ...[...shops].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => `- ${clean(k)}: ${c.money(n)}`)]);
  },
  bills(c) {
    if (!own(c)) return NO_DAILY;
    const asked = c.time("", true), { found, lost } = c.things();
    if (asked && !asked.ahead && asked.end < c.today) return DO.total(Object.assign(c, { form: { ...c.form, measure: "spending", ask: "total" } }));
    const end = asked?.ahead ? asked.full : addDays(c.today, 31), start = asked?.ahead ? asked.start : c.today, row = (x) => ({ ids: [x.entry.category], names: [c.figures.names.categories.find((k) => k.id === x.entry.category)?.name || ""], group: c.figures.names.groups.find((g) => g.id === c.figures.names.categories.find((k) => k.id === x.entry.category)?.group)?.name || "", note: x.entry.note || "", wallet: x.entry.wallet, to: x.entry.to || "" });
    const words = lost.map((t) => c.known.restore(t.said).toLowerCase()), over = c.amount(["over"]), under = c.amount(["under"]), inside = (x) => (!found.length && !lost.length) || found.some((m) => m.fits(row(x))) || words.some((w) => (x.entry.note || "").toLowerCase().includes(w)), worth = (x) => c.figures.convert(x.entry.amount, c.figures.sums.moneyOf(x.entry.wallet), c.unit);
    const all = c.figures.sums.upcoming(400).filter((x) => x.entry.type !== "income" && inside(x) && (!over || worth(x) > over.n) && (!under || worth(x) < under.n)), next = all.filter((x) => x.entry.date >= start && x.entry.date <= end), show = next.length || asked ? next : all.slice(0, 1), title = found.length || lost.length ? `${found.length && c.form.things.every((t) => t.as === "source") ? "Next" : "Bills for"} ${[...found.map((m) => m.label), ...(lost.length ? [c.said(lost)] : [])].join(" and ")}` : "Bills", sizes = over ? ` over ${c.money(over.n)}` : under ? ` under ${c.money(under.n)}` : "";
    const pattern = !show.length && found.length ? nextByPattern(c, found) : null;
    if (pattern) return lines(`${title}, you, by its pattern`, "", `About **${dayName(pattern.on)}**, ${c.money(pattern.amount)}.`, `It is not set to repeat, but it came ${pattern.gap === 1 ? "every month" : `every ${pattern.gap} months`} lately, last on ${dayName(pattern.last)}.`);
    if (!show.length) { const paid = found.length ? DO.last(c) : ""; return lines(`${title}${sizes}, you, ${dayName(start)} to ${dayName(end)}`, "", `No repeating bill${found.length || lost.length || sizes ? " like that" : ""} is written down for then.`, paid && `\nThe last payment:\n${paid.split("\n\n").at(-1)}`); }
    if (c.form.order === "most") show.sort((a, b) => worth(b) - worth(a));
    return lines(`${title}${sizes}, you, ${show === next ? `${dayName(start)} to ${dayName(end)}` : "next"}`, "", show.length > 1 && `**${c.money(show.reduce((n, x) => n + worth(x), 0))}** in ${show.length} payments.\n`, show.slice(0, 15).map((x) => `- ${dayName(x.entry.date)}: **${clean(x.entry.note || row(x).names[0])}**, ${c.money(x.entry.amount, c.figures.sums.moneyOf(x.entry.wallet))}`), show.length > 15 && `- …and ${show.length - 15} more`);
  },
  overview(c) {
    const period = c.time("this_year"), one = (m, p = period) => c.value(m, [], p), [income, spent, invested] = ["income", "spending", "invested"].map((m) => one(m)), last = justBefore(period), before = period.end < period.full ? named(last.start, [addDays(last.start, lengthOf(period) - 1), last.end].sort()[0]) : last, was = one("spending", before), rows = c.in(c.rows("spending"), period), sums = new Map(); for (const r of rows) sums.set(r.name, (sums.get(r.name) || 0) + r.amount);
    return lines(c.head("Summary", period), "", `- **Income:** ${c.money(income)}`, `- **Spending:** ${c.money(spent)}${was > 0 && before.start >= c.figures.first ? ` (${percent(Math.abs(spent - was), was)} ${spent >= was ? "more" : "less"} than ${before.name})` : ""}`, `- **Income less spending:** ${c.money(income - spent)}${income > 0 ? ` (${percent(income - spent, income)} of income)` : ""}`, invested > 0 && `- **Invested:** ${c.money(invested)}`, c.mine && !c.form.countries.length && `- **Net worth today:** ${c.money(sumOf(c.held("worth")))}`, "", income >= spent ? "You are spending less than comes in." : "**You are spending more than comes in.**", sums.size > 0 && ["", "Most went on:", ...[...sums].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => `- **${clean(k)}:** ${c.money(n)} (${percent(n, spent)})`)]);
  },
  gain(c) {
    if (!own(c)) return NO_DAILY;
    const period = c.time("this_year"), { found, lost } = c.things([...c.form.things, ...c.form.than_things]), start = addDays(period.start, -1);
    if (lost.length) return `${missing(c, lost)} Your investments are ${c.figures.wallets.filter((w) => GROWS.includes(w.kind)).map((w) => w.name).join(", ") || "none yet"}.`;
    const sums = c.figures.sums, put = (id) => sums.book.entries.filter((e) => e.date >= period.start && e.date <= period.end && sums.hasCounted(e)).reduce((n, e) => n + c.figures.convert(putInBy(sums.book, e, id, sums.arrived), sums.moneyOf(id), c.unit), 0), was = new Map(c.held("investments", found, start).map((x) => [x.wallet.id, x.amount]));
    onlyWallets(c, found);
    const each = c.held("investments", found, period.end).filter((x) => HOLDS.investments(x.wallet)).map((x) => ({ ...x, in: put(x.wallet.id), was: was.get(x.wallet.id) || 0 })).map((x) => ({ ...x, gain: x.amount - x.was - x.in })).sort((a, b) => (c.form.order === "least" ? a.gain - b.gain : b.gain - a.gain));
    if (!each.length) return `${c.head("Investments", period)}\n\nYou have no investment wallets in Daily yet.`;
    // No time was named, or all of it: since the start, from what each wallet says was put in, as Wallets shows it.
    if (wholeTime(c.form)) {
      const list = each.map((x) => x.wallet).filter((w) => HOLDS_CASH.includes(w.kind)), all = sums.investing(list), say = (n) => c.money(c.figures.convert(n, sums.currency, c.unit));
      if (!list.length) return null;
      const word = (x) => (x.gain === null ? "what you put in is not recorded, so I can't say its gain or loss" : x.gain === 0 ? "no gain or loss" : `a ${x.gain > 0 ? "gain" : "loss"} of`);
      const rows = list.map((w) => ({ w, ...all.each.get(w.id) })).sort((a, b) => ((b.percent ?? -Infinity) - (a.percent ?? -Infinity)) * (c.form.order === "least" ? -1 : 1)), known = rows.filter((x) => x.percent !== null), unit = (x) => (n) => c.money(n, x.w.currency);
      return lines(c.head(found.length ? c.title("worth", found) : "Investments", `today, ${dayName(c.today)}`), "", c.form.order && known.length > 1 && `**${clean(known[0].w.name)}** did ${c.form.order === "least" ? "worst" : "best"}${known.length < rows.length ? " of those with what you put in recorded" : ""}.`,
        `Worth **${say(all.worth)}** now. ${all.gain === null ? "What you put in is not recorded, so I can't say the gain or loss." : `You put in **${say(all.putIn)}**: ${word(all)}${all.gain ? ` **${say(Math.abs(all.gain))}**${all.percent === null ? "" : ` (${shareText(Math.abs(all.percent))} ${shareOf(all)})`}` : ""}.${knownText(all) ? ` ${knownText(all)}.` : ""}${all.cash ? ` **${say(all.cash)}** of it is cash, not invested.` : ""}`}`, "",
        rows.map((x) => `- **${clean(x.w.name)}:** worth ${unit(x)(x.worth)}, ${x.putIn === null ? "" : `${unit(x)(x.putIn)} put in, `}${word(x)}${x.gain ? ` ${unit(x)(Math.abs(x.gain))}` : ""}`), all.known < all.count && "\nOpen a wallet in Daily and choose **Add what you put in**.");
    }
    const total = each.reduce((n, x) => n + x.gain, 0), say = (n) => `${n < 0 ? "down" : "up"} **${c.money(Math.abs(n))}**`;
    if (each.every((x) => Math.abs(x.gain) < 0.005)) return lines(c.head(found.length ? c.title("worth", found) : "Investments", period), "", `**No gain or loss is written down** for that time. Daily knows of one only once you add it, so I can't say how they did. Now worth ${c.money(sumOf(each))}.`, "", each.map((x) => `- **${clean(x.name)}:** ${c.money(x.in)} put in, worth ${c.money(x.amount)}`));
    return lines(c.head(found.length ? c.title("worth", found) : "Investments", period), "", c.form.order && each.length > 1 ? `**${clean(each[0].name)}** did ${c.form.order === "least" ? "worst" : "best"}: ${say(each[0].gain)}.` : `In all ${say(total)}, now worth ${c.money(sumOf(each))}.`, "", each.map((x) => `- **${clean(x.name)}:** ${say(x.gain)}${x.was + Math.max(0, x.in) > 0 ? ` (${percent(Math.abs(x.gain), x.was + Math.max(0, x.in))})` : ""}, ${c.money(x.in)} put in, worth ${c.money(x.amount)}`), "", "This goes by what is written in Daily. A gain counts once it is added there.");
  },
};
function monthsTo(have, put, rate, goal) { let n = 0; while (n < 1200 && grown(have, put, rate, n) < goal) n += 1; return n; }
function tops(c, usual, most = 5) { const sums = new Map(); for (const r of usual.rows) sums.set(r.name, (sums.get(r.name) || 0) + r.amount / Math.max(1, usual.months)); return [...sums].sort((a, b) => b[1] - a[1]).slice(0, most); }
/** What a thing that is not paid every month last came to. */
function yearly(c, flow, found) {
  const last = c.rows(flow, found).filter((r) => r.date <= c.today).sort((a, b) => (a.date < b.date ? -1 : 1)).at(-1);
  return last ? `The last one was ${c.mine ? `on ${dayName(last.date)}` : `in ${monthName(last.month || last.date.slice(0, 7))}`}: ${c.money(last.amount)}.` : null;
}
/** When something comes next, if the last four came the same number of months apart and near the same day. */
function nextByPattern(c, found) {
  const byMonth = new Map(); for (const r of [...c.rows("spending", found), ...c.rows("income", found)].filter((x) => x.date <= c.today).sort((a, b) => (a.date < b.date ? -1 : 1))) byMonth.set(r.month, byMonth.has(r.month) ? null : r);
  const last = [...byMonth.values()].slice(-4);
  if (last.length < 4 || last.includes(null)) return null;
  const gaps = last.slice(1).map((r, i) => monthsBetween(last[i].date, r.date).length - 1), days = last.map((r) => Number(r.date.slice(8))), at = last.at(-1);
  if (new Set(gaps).size > 1 || Math.max(...days) - Math.min(...days) > 4) return null;
  const on = addMonths(at.date, gaps[0]);
  return on >= c.today ? { on, amount: at.amount, gap: gaps[0], last: at.date } : null;
}
/** A cost paid once a month, such as rent, that a new price would take the place of. 0 when it is not one. */
function onceAMonth(c, found) {
  if (!found.length || found.some((m) => m.wallets)) return 0;
  const { rows, months } = c.usual("spending", found), each = new Set(rows.map((r) => r.month));
  if (months < 2 || each.size !== months || rows.length !== months) return 0;
  return [...rows].sort((a, b) => (a.date < b.date ? -1 : 1)).at(-1).amount;
}
/** Two goals side by side: what speaks for each, in figures. Never which one to choose. */
function whichFirst(c, list) {
  const spend = c.usual("spending").month, safe = list.find((g) => /\b(?:emergency|rainy|safety|buffer)\b/i.test(g.w.name)), held = safe && c.figures.convert(safe.held, safe.w.currency, c.unit), quick = list.filter((g) => g.left > 0 && g.usual > 0).sort((a, b) => a.left / a.usual - b.left / b.usual)[0];
  return ["", "Which comes first is yours to decide. To weigh it up:", safe && spend > 0 && `- ${clean(safe.w.name)} covers about ${(held / spend).toFixed(1).replace(/\.0$/, "")} months of your usual spending (${c.money(spend)}). Many people keep three to six months before saving for other things.`, quick && `- ${clean(quick.w.name)} is reached soonest at the usual pace, and what goes into it is then free for the other.`];
}
/** One money falls or rises against another: what an amount, or what is usually sent, comes to then. */
function rateMoves(c) {
  const { change, currency, countries } = c.form, part = partOf(c), homes = [...new Set(c.figures.homes.map(currencyOf))], moves = currency || homes[0], others = [...new Set(countries.map(currencyOf))].filter((x) => x !== moves), against = others.length ? others : homes.filter((x) => x !== moves), convert = c.figures.convert, { found, lost } = c.things();
  if (part === null || part <= 0 || !against.length) return part === null ? "By how much does it change? Tell me a percent, such as 10%." : null;
  c.form = { ...c.form, countries: [], currency: "" }; c.pickUnit();
  const a = c.form.amounts.find((x) => x.unit === "money"), given = a ? c.worth(a) : null, code = given?.code || moves, n = given ? convert(given.n, c.unit, code) : 1, show = (x, m) => c.money(x, m), dear = code !== moves;
  if (lost.length || found.length) c.note("The sum is only about the money itself, whoever it goes to.");
  const out = against.filter((x) => !dear || x === code).map((to) => {
    if (!dear) { const now = convert(n, moves, to), then = now * part; return `- **${show(n, moves)}** is ${show(now, to)} now, and would be **${show(then, to)}**: ${show(Math.abs(now - then), to)} ${then < now ? "less" : "more"}`; }
    const now = convert(n, to, moves), then = now / part; return `- **${show(n, to)}** costs ${show(now, moves)} now, and would cost **${show(then, moves)}**: ${show(Math.abs(now - then), moves)} ${then < now ? "less" : "more"}`;
  });
  if (!out.length) return null;
  return lines(`${moves} ${change === "to" ? "at" : change === "less" ? "down" : "up"} ${percent(change === "to" ? part : Math.abs(1 - part), 1)} against ${against.join(" and ")}`, "", out, "", "This goes by today's usual rate. A bank or an exchange shop gives a little less.");
}
