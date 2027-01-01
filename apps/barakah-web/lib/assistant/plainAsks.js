/**
 * Everyday questions about the asker's own budgets, wallets and transactions that a plain total would answer wrongly:
 * "which budget did we do best on", "Monzo at the end of October", "everything over 200 in December". Each one is worked
 * out from their own Daily, or put in the words the usual steps know. Pure sums on one book: nothing is sent anywhere.
 */
import { endsToday } from "./familyMonths.js";
import { categoryOf, dailySums, GROWS, openWallets } from "../../src/daily/book.js";
import { countryName, MONEY } from "../../src/countries.js";
import { MEANS, takeDay, takeSpan } from "./dailyWords.js";
import { holds, MONTH_NAMES, naming } from "./insights.js";
import { amountsSaid } from "./amountSaid.js";
import { walletsIn } from "./walletSaid.js";
import { readAskedMore } from "./askedMore.js";
import { readOwnAsk } from "./ownAsks.js";
import { tokens } from "./writeParse.js";

const clean = (name) => String(name || "").replace(/[*_`\n[\]<>]/g, " ").trim().slice(0, 60);
const day = (iso) => `${MONTH_NAMES[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8))}, ${iso.slice(0, 4)}`;
const before = (iso) => new Date(Date.parse(`${iso}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
const lastOf = (month) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10);
const back = (month, n) => { const at = Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 - n; return `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, "0")}`; };
const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);
const MONTHS = MONTH_NAMES.map((m) => m.toLowerCase());

/** The spending categories some words name, by their own names or the everyday words for them. */
export function categoriesSaid(text, book) {
  const said = String(text).toLowerCase().replace(/\b(?:eat(?:ing|en|s)?|ate|dining|dine[ds]?) out\b|\btake-?aways?\b|\btakeouts?\b/g, " restaurant ").replace(/\bschool fees?\b/g, " education ");
  const words = tokens(said), spends = (c) => book.groups.find((g) => g.id === c.group)?.type === "expense";
  const all = book.categories.filter((c) => spends(c) && !c.archived), own = all.filter((c) => { const name = naming(c.name); return name.length && name.every((w) => holds(said, [w])); });
  return own.length ? own : all.filter((c) => (MEANS[c.id] || "").split(" ").some((w) => w && words.includes(w)));
}

/**
 * @param {string} asked
 * @param {{ book: object, sums: object, rates: object, today: string, money: (currency: string, n: number) => string }} own
 * @returns {null | { answer: string, choices?: string[] } | { ask: string }} `ask` is the same question in words the usual steps know
 */
export function readPlainAsk(asked, { book, sums, rates, today, money }) {
  const text = String(asked || "").toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").trim(), unit = sums.currency;
  const month = today.slice(0, 7), show = (n) => money(unit, n), line = (name, words) => `- **${clean(name)}:** ${words}`;
  const counted = book.entries.filter((e) => sums.hasCounted(e)), titled = (e) => clean(e.note || categoryOf(book, e.category)?.name || "Other");
  const span = takeSpan(text, book, today), during = (e) => e.date >= span.span.start && e.date <= span.span.end;

  const allRead = readAskedMore(asked, { book, sums, today, money, categories: categoriesSaid });
  if (allRead) return allRead;
  const more = readOwnAsk(asked, { book, sums, rates, today, money, categories: categoriesSaid });
  if (more) return more;

  // ---- Budgets, which are always for a month ----
  if (/\bbudgets?\b|\b(?:gone |went |go |going |are |were |was |am )over\b.*\bon\b|\bhow (?:far|much) over\b|^\W*(?:are|am|is|were|was|have|has|did) .*\bover\b.*\bon\b|\bafford to\b/.test(text)) {
    const countries = [...new Set(book.budget.sections.map((s) => s.country || ""))];
    const places = countries.map((c) => ({ c, own: c ? dailySums(book, rates, today, c) : sums })).map((x) => ({ ...x, unit: x.c && x.own.currency ? x.own.currency : unit }));
    const lines = book.budget.sections.flatMap((s) => { const at = places.find((p) => p.c === (s.country || "")); return s.lines.map((l) => ({ ...l, at, name: categoryOf(book, l.category)?.name || "Other" })); });
    const inPlace = (l) => (countries.length > 1 && l.at.c ? `, ${countryName(l.at.c)}` : "");
    /** One line over some whole months: what went out and what was planned. */
    const over = (l, from, to) => {
      const spent = sum(l.at.own.entriesIn({ start: `${from}-01`, end: lastOf(to) }).filter((e) => e.type === "expense" && !e.off && e.category === l.category && l.at.own.hasCounted(e)), (e) => l.at.own.worth(e));
      const many = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5)) - Number(from.slice(5)) + 1;
      return { spent, planned: l.amount * many, many, left: l.amount * many - spent };
    };
    const lists = /^\W*(?:what are|whats|what's) (?:my|our|the) (?:monthly )?budgets\W*$|\b(?:what|which|list|show)\b.*\bbudgets\b.*\b(?:have|set|got|there|made)\b|^\W*(?:please )?(?:list|show)(?: me)? (?:all )?(?:of )?(?:my|our|the) budgets\W*$/.test(text), totals = /\b(?:total|sum|add(?:ed)? up|altogether|together|combined)\b.*\bbudgets\b|\bbudgets\b.*\b(?:total|altogether|together|combined|add up|in all)\b/.test(text);
    if ((lists || totals) && !/\b(?:suggest|recommend|should|over|under|left)\b/.test(text)) {
      if (!lines.length) return { answer: "You have not set any budget yet. Say “suggest a budget”, or set one, such as “set groceries budget to 400”.", choices: ["Suggest a budget"] };
      const each = places.map((p) => ({ p, lines: lines.filter((l) => l.at === p) })).filter((x) => x.lines.length);
      const whole = sum(each, (x) => sums.convert(sum(x.lines, (l) => l.amount), x.p.unit, unit));
      return { answer: `Your budgets come to **${show(whole)}** a month${each.length > 1 ? `: ${each.map((x) => `${money(x.p.unit, sum(x.lines, (l) => l.amount))} in ${countryName(x.p.c)}`).join(" and ")}` : ""}.\n${lines.map((l) => line(`${l.name}${inPlace(l)}`, money(l.at.unit, l.amount))).join("\n")}` };
    }
    const first = counted.reduce((a, e) => (e.date < a ? e.date : a), today).slice(0, 7);
    // "This year" is the months of it that have come.
    const named = !span.assumed && !/\b(?:week|today|yesterday|now)\b/.test(text), long = /\bfor the year\b|\ball year\b|\bso far\b/.test(text);
    let from = named ? span.span.start.slice(0, 7) : month, to = named ? span.span.end.slice(0, 7) : month;
    if (long) [from, to] = [`${today.slice(0, 4)}-01`, month];
    if (to > month) to = month;
    if (from < first) from = first;
    const when = long || (named && /this year/.test(span.name)) ? "this year" : named ? span.name : "this month";
    if (lines.length && from <= to && /\b(?:which|what)\b.*\bbudgets?\b.*\b(?:best|worst|most|least|closest)\b|\b(?:best|worst)\b.*\bbudgets?\b/.test(text)) {
      const ranked = lines.map((l) => ({ l, r: over(l, from, to) })).filter((x) => x.r.planned > 0).sort((a, b) => b.r.left / b.r.planned - a.r.left / a.r.planned);
      if (/\bworst\b/.test(text)) ranked.reverse();
      const [top] = ranked;
      const said = ({ l, r }) => `${money(l.at.unit, r.spent)} of ${money(l.at.unit, r.planned)}, ${r.left < 0 ? `${money(l.at.unit, -r.left)} over` : `${money(l.at.unit, r.left)} under`}`;
      if (top) return { answer: `**${clean(top.l.name)}${inPlace(top.l)}** did ${/\bworst\b/.test(text) ? "worst" : "best"} against its budget ${when}: ${said(top)}.\n${ranked.map((x) => line(`${x.l.name}${inPlace(x.l)}`, said(x))).join("\n")}\n\n_Each budget is for a month, so ${when} counts it ${top.r.many} ${top.r.many === 1 ? "time" : "times"}._` };
    }
    const cats = categoriesSaid(text, book), about = lines.filter((l) => cats.some((c) => c.id === l.category));
    const asksOver = /\bover\b|\bwithin\b|\bafford\b|\bleft\b|\bgone\b|\bremaining\b|\bstill\b|\bused\b/.test(text) && !/\b(?:raise|set|change|increase|reduce|cut|lower|by \D{0,3}\d|if|will|next)\b/.test(text);
    if (asksOver && about.length && from <= to && (named || long || places.length > 1 || /\bweek\b|\btoday\b|\bstill\b|\bgone\b/.test(text))) {
      const parts = about.map((l) => ({ l, r: over(l, from, to) }));
      const said = ({ l, r }) => `**${clean(l.name)}${inPlace(l)}**, ${when}: ${r.left < -0.004 ? `**${money(l.at.unit, -r.left)} over** the budget` : `**${money(l.at.unit, r.left)}** left`}. You spent ${money(l.at.unit, r.spent)} of ${money(l.at.unit, r.planned)}${r.many > 1 ? `, ${r.many} months of ${money(l.at.unit, l.amount)}` : ""}.`;
      const over1 = parts.filter((x) => x.r.left < -0.004).length, start = /^\W*(?:have|has|are|were|was|did|am) (?:we|i)\b.*\bover\b/.test(text) ? (over1 === parts.length ? "Yes. " : over1 ? "" : "No. ") : "";
      return { answer: `${start}${parts.map(said).join("\n")}${/\bweek\b|\btoday\b/.test(text) ? "\n\n_A budget is for the whole month, so this is what is left until it ends._" : ""}` };
    }
    if (asksOver && cats.length && !about.length && /\bover\b/.test(text) && (named || long)) return { answer: `You have no budget for ${cats.map((c) => clean(c.name)).join(" or ")}, so there is nothing to be over. ${lines.length ? `Your budgets are for ${[...new Set(lines.map((l) => clean(l.name)))].join(", ")}.` : "You have not set any budget yet."}`, choices: [`Suggest a budget for ${clean(cats[0].name)}`] };
  }

  // ---- Wallets ----
  const open = openWallets(book), at = (date = today) => dailySums(book, rates, date, "").balances(), held = at();
  const both = (w, n = held.get(w.id) || 0) => `${money(w.currency, n)}${w.currency === unit ? "" : ` (${show(sums.convert(n, w.currency, unit))})`}`;
  const inOne = (w, n = held.get(w.id) || 0) => sums.convert(n, w.currency, unit);
  const withoutTime = text.replace(new RegExp(`\\b(?:${MONTHS.join("|")})\\b|\\b20\\d\\d\\b|\\b(?:last|past|next) (?:\\d+ )?(?:days?|weeks?|months?|years?)\\b|\\b(?:days?|weeks?|months?|years?|weekends?)\\b`, "g"), " ");
  // The "day" of "the day before yesterday" is no part of Rainy day fund, unless the whole name was said.
  const inFull = open.filter((w) => / /.test(clean(w.name)) && ` ${text} `.includes(` ${clean(w.name).toLowerCase()} `));
  const named = inFull.length === 1 ? inFull : walletsIn(withoutTime, open), one = named.length === 1 ? named[0] : null;
  const code = [...text.matchAll(/\b(rupees?|inr|dollars?|usd|pounds?|sterling|gbp|euros?|eur|dirhams?|aed|riyals?|sar)\b(?= (?:accounts?|wallets?|balances?)\b)/g)].map((m) => ({ rup: "INR", inr: "INR", dol: "USD", usd: "USD", pou: "GBP", ste: "GBP", gbp: "GBP", eur: "EUR", dir: "AED", aed: "AED", riy: "SAR", sar: "SAR" })[m[1].slice(0, 3)])[0];
  if (code && !/\b(?:spen[dt]\w*|earn\w*|into|from|move|transfer|add)\b/.test(text)) {
    const list = open.filter((w) => w.currency === code);
    if (!list.length) return { answer: `None of your wallets keeps ${MONEY.get(code)?.name ?? code}s.` };
    return { answer: `Your ${MONEY.get(code)?.name ?? code} wallets hold **${money(code, sum(list, (w) => held.get(w.id) || 0))}** today:\n${list.map((w) => line(w.name, money(w.currency, held.get(w.id) || 0))).join("\n")}` };
  }
  if (/\b(?:balances? (?:of|in|on) (?:all|each|every)(?: of)?(?: (?:my|our|the))? (?:accounts?|wallets?)|(?:all|each) (?:(?:my|our|the) )?(?:accounts?|wallets?)'? balances?)\b/.test(text)) return { ask: "what is in my wallets?" };
  const rank = /\b(?:which|what)\b.*\b(?:account|wallet)\b.*\b(least|lowest|smallest|most|highest|biggest|largest)\b/.exec(text)?.[1];
  if (rank && !/\b(?:spen[dt]\w*|paid|use[ds]?|debt|owe)\b/.test(text)) {
    const low = /least|lowest|smallest/.test(rank), list = open.filter((w) => !["debt", "other"].includes(w.kind)).sort((a, b) => (inOne(a) - inOne(b)) * (low ? 1 : -1));
    if (list.length) return { answer: `**${clean(list[0].name)}** has the ${low ? "least" : "most"} in it: **${both(list[0])}**.\n${list.slice(0, 5).map((w) => line(w.name, both(w))).join("\n")}` };
  }
  const debts = open.filter((w) => w.kind === "debt" && (held.get(w.id) || 0) < -0.004);
  if (/\bhow many (?:loans?|debts?)\b/.test(text)) return { answer: debts.length ? `You have **${debts.length}** ${debts.length === 1 ? "debt" : "debts"} in Daily:\n${debts.map((w) => line(w.name, `${both(w, -held.get(w.id))} owed`)).join("\n")}` : "Your Daily has no loan or debt with anything owed on it." };
  const owing = /\b(smallest|least|lowest|biggest|largest|most|highest)\b.*\b(?:owe|debt|loan)\b/.exec(text)?.[1];
  if (owing && debts.length && !/\b(?:interest|first|pay off)\b/.test(text)) {
    const low = /smallest|least|lowest/.test(owing), list = [...debts].sort((a, b) => (inOne(b) - inOne(a)) * (low ? 1 : -1));
    return { answer: `The ${low ? "smallest" : "biggest"} thing you owe is **${clean(list[0].name)}**, **${both(list[0], -held.get(list[0].id))}**.\n${list.map((w) => line(w.name, `${both(w, -held.get(w.id))} owed`)).join("\n")}` };
  }
  if (/\b(?:own|have|worth|assets?)\b.*\b(?:before|without|not counting|excluding|ignoring)\b.*\b(?:debts?|loans?|owe)\b/.test(text)) {
    const list = open.filter((w) => w.inNetWorth && w.kind !== "debt" && Math.abs(held.get(w.id) || 0) > 0.004);
    if (list.length) return { answer: `Before any debts, what you own in Daily comes to **${show(sum(list, (w) => inOne(w)))}** today:\n${list.map((w) => line(w.name, both(w))).join("\n")}` };
  }
  if (one) {
    const now = held.get(one.id) || 0, name = clean(one.name), debt = one.kind === "debt";
    if (/\bowes? (?:me|us)\b/.test(text) && !debt) return { answer: Math.abs(now) < 0.005 ? `No. Nothing is recorded as still owed by **${name}**: that wallet is at ${money(one.currency, 0)}.` : `Your wallet **${name}** holds **${both(one)}**. If you keep it for what ${name} owes you, that is what is left.` };
    const take = /\b(?:can|could) (?:i|we)\b.*\b(?:take|move|spend|withdraw|use|pull)\b.*\d/.test(text) && /\b(?:without|below|zero|overdrawn|negative|enough)\b/.test(text) ? amountsSaid(text, one.currency, sums.convert).filter((x) => x.amount > 0)[0]?.amount : 0;
    if (take > 0) return { answer: `${now >= take ? "Yes" : "No"}. **${name}** holds ${money(one.currency, now)}, so taking out ${money(one.currency, take)} would leave **${money(one.currency, now - take)}**.` };
    const months = Number(text.match(/\bin (\d+) months?\b/)?.[1]);
    if (debt && months > 0 && /\b(?:clear|pay(?! for\b)|settle|finish)\b/.test(text)) return { answer: `**${name}** has ${money(one.currency, -now)} left to pay. Over ${months} months that is **${money(one.currency, -now / months)}** a month, with no interest added.` };
    if (debt && /^\W*(?:have|did|has) (?:i|we)\b.*\b(?:paid|pay|cleared?|settled?)\b/.test(text) && !/\bhow much\b/.test(text)) return { answer: now < -0.004 ? `Not yet. **${name}** still has **${money(one.currency, -now)}** left to pay.` : `Yes. Nothing is left to pay on **${name}**.` };
    // A day that has gone: "at the end of October", "on 3 March".
    const end = text.match(new RegExp(`\\b(?:end of|start of|beginning of) (?:(${MONTHS.join("|")})(?: (20\\d\\d))?|(last month|last year))\\b`));
    const on = end ? (() => {
      const m = end[3] === "last month" ? back(month, 1) : end[3] ? `${Number(today.slice(0, 4)) - 1}-12` : ((n) => `${end[2] || (`${today.slice(0, 4)}-${n}` > month ? Number(today.slice(0, 4)) - 1 : today.slice(0, 4))}-${n}`)(String(MONTHS.indexOf(end[1]) + 1).padStart(2, "0"));
      return /^end/.test(end[0]) ? lastOf(m) : `${m}-01`;
    })() : takeDay(text, today).day;
    if (on && on < today && /\b(?:balance|in|have|had|hold|held|was|were)\b/.test(text) && !/\b(?:spen[dt]\w*|paid|went|came|into|from|since|bought|move[d]?|transfer\w*|add|grow|grew|grown|if|will)\b/.test(text)) {
      const then = at(on).get(one.id) || 0;
      return { answer: `On ${day(on)}, **${name}** held **${both(one, then)}**. It holds ${money(one.currency, now)} today.` };
    }
    const flow = /\b(?:came|come|comes|coming|paid|went|gone|going|put|received|added)\b.*\b(into|in to|out of|from)\b|\b(?:what|how much)\b.*\b(out of|into)\b/.exec(text), into = /\b(?:came|come|comes|coming|went|gone|put|paid|received|added)\b.{0,12}\b(?:into|in to|in)\b/.test(text), out = !into && /\b(?:out of|left|leave|taken from|went from|spent from)\b/.test(text);
    if ((flow || into) && (into || out) && !GROWS.includes(one.kind) && !debt && /^\W*(?:what|how much|show|list)\b/.test(text) && !/\b(?:will|if|should|need|goal)\b/.test(text)) {
      const rows = counted.filter(during).filter((e) => (into ? (e.type === "income" && e.wallet === one.id) || (e.type === "transfer" && e.to === one.id) : e.wallet === one.id && e.type !== "income"));
      const worth = (e) => (e.type === "transfer" && into ? e.toAmount ?? sums.convert(e.amount, book.wallets.find((w) => w.id === e.wallet)?.currency || one.currency, one.currency) : e.amount);
      const income = rows.filter((e) => e.type === "income"), moved = rows.filter((e) => e.type === "transfer");
      return { answer: rows.length ? `**${money(one.currency, sum(rows, worth))}** ${into ? "came into" : "went out of"} **${name}** ${span.name}${into && moved.length ? `, ${income.length ? `${money(one.currency, sum(income, worth))} of it income` : "all of it moved from your other wallets"}` : ""}:\n${rows.sort((a, b) => worth(b) - worth(a)).slice(0, 10).map((e) => line(e.type === "transfer" && !e.note ? "Transfer" : titled(e), `${money(one.currency, worth(e))}, ${day(e.date)}`)).join("\n")}${rows.length > 10 ? `\nAnd ${rows.length - 10} more.` : ""}` : `Nothing ${into ? "came into" : "went out of"} **${name}** ${span.name}.` };
    }
    if (!GROWS.includes(one.kind) && /\b(?:how much|by how much|what)\b.*\b(?:drop(?:ped)?|f[ae]ll|f[ae]llen|go(?:ne)? (?:up|down)|went (?:up|down)|come down|came down|shr[iau]nk|reduced?|change[d]?|paid off|pay off|grow|grew|grown|rise|rose)\b/.test(text) && !/\b(?:will|if|need|should|a month)\b/.test(text)) {
      const start = at(before(span.span.start)).get(one.id) || 0, stop = at(span.span.end < today ? span.span.end : today).get(one.id) || 0, moved = stop - start;
      if (debt) return { answer: `**${name}** went ${moved >= 0 ? "down" : "up"} by **${money(one.currency, Math.abs(moved))}** ${span.name}: from ${money(one.currency, -start)} to ${money(one.currency, -stop)} left to pay.` };
      return { answer: `**${name}** went ${moved >= 0 ? "up" : "down"} by **${money(one.currency, Math.abs(moved))}** ${span.name}: from ${money(one.currency, start)} to ${money(one.currency, stop)}.` };
    }
  }

  // ---- All the wallets together ----
  const holding = open.filter((w) => GROWS.includes(w.kind) && inOne(w) > 0.004).sort((a, b) => inOne(b) - inOne(a)), share = (n, all) => `${((n / all) * 100).toFixed(1)}%`;
  if (holding.length && !/\b(?:put|add|made?|earn\w*|grow\w*|grew|gain\w*|return\w*|should|if|will|20\d\d|year|month)\b/.test(text) && (/\b(?:which|what)\b.*\binvestments?\b.*\b(?:biggest|largest|highest|most)\b|\b(?:biggest|largest) investments?\b/.test(text) || /\b(?:split|share|mix|breakdown|spread) of (?:my |our |the )?investments\b|\binvestments?\b.*\b(?:split|divided|spread)\b/.test(text))) {
    const all = sum(holding, (w) => inOne(w));
    return { answer: `Your biggest investment is **${clean(holding[0].name)}**, ${share(inOne(holding[0]), all)} of the **${show(all)}** you hold today:\n${holding.map((w) => line(w.name, `${both(w)}, ${share(inOne(w), all)}`)).join("\n")}` };
  }
  const goals = open.filter((w) => w.goal > 0);
  if (goals.length && /\bgoals?\b/.test(text) && /\b(?:furthest|farthest|behind|closest|nearest|least|most)\b/.test(text)) {
    const near = /\b(?:closest|nearest|most)\b/.test(text), list = goals.map((w) => ({ w, part: (held.get(w.id) || 0) / w.goal })).sort((a, b) => (a.part - b.part) * (near ? -1 : 1));
    return { answer: `**${clean(list[0].w.name)}** is ${near ? "nearest to" : "furthest from"} its target: ${Math.round(list[0].part * 100)}% there.\n${list.map(({ w, part }) => line(w.name, `${money(w.currency, held.get(w.id) || 0)} of ${money(w.currency, w.goal)}, ${Math.round(part * 100)}%`)).join("\n")}` };
  }
  // "How long until the Hajj fund is full if I save 250 a month".
  const aim = one?.goal > 0 && /\b(?:when|how long|how many months)\b/.test(text) && text.match(/\d.*\b(?:a|per|each|every) (week|month)\b/);
  if (aim) {
    const put = amountsSaid(text, one.currency, sums.convert).filter((x) => x.amount > 0), left = one.goal - (held.get(one.id) || 0);
    if (put.length === 1) {
      const times = Math.ceil(left / put[0].amount - 1e-9), months = aim[1] === "week" ? Math.ceil((times * 7) / 30.4375) : times, m = back(month, -months);
      return { answer: left <= 0 ? `**${clean(one.name)}** has already reached its target of ${money(one.currency, one.goal)}.` : `**${clean(one.name)}** has **${money(one.currency, left)}** to go: ${money(one.currency, held.get(one.id) || 0)} of ${money(one.currency, one.goal)}. At ${money(one.currency, put[0].amount)} a ${aim[1]} that takes **${times} ${aim[1]}${times === 1 ? "" : "s"}**, to about ${MONTH_NAMES[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}.` };
    }
  }
  const twice = /\b(?:invest(?:ed|ing)?|investments?)\b/.test(text) && /\b(?:more|less|compare\w*|than|versus|vs)\b/.test(text) ? [...new Set(text.replace(/\bthis year\b/g, today.slice(0, 4)).replace(/\blast year\b/g, String(Number(today.slice(0, 4)) - 1)).match(/\b20\d\d\b/g) || [])].sort() : [];
  if (twice.length === 1 && /\bthan (?:in )?(?:last year|20\d\d)\b/.test(text) && twice[0] !== today.slice(0, 4)) twice.push(today.slice(0, 4));
  if (twice.length === 2) {
    const grows = (id) => GROWS.includes(book.wallets.find((w) => w.id === id)?.kind), put = twice.map((y) => sum(counted.filter((e) => e.type === "transfer" && e.date.startsWith(y)), (e) => (grows(e.to) ? sums.worth(e) : 0) - (grows(e.wallet) ? sums.worth(e) : 0))), gap = put[1] - put[0];
    return { answer: `You put into investments:\n${twice.map((y, i) => line(y, show(put[i]))).join("\n")}\n- **Difference:** ${Math.abs(gap) < 0.005 ? "none" : `${show(Math.abs(gap))} ${gap > 0 ? "more" : "less"} in ${twice[1]}`}` };
  }
  const every = book.wallets.filter((w) => w.kind === "debt"), whole = !span.assumed || !/\bmonth\b/.test(text) ? (span.assumed ? { start: `${today.slice(0, 4)}-01-01`, end: today, name: "this year" } : { ...span.span, name: span.name }) : { ...span.span, name: span.name };
  if (!one && /\b(?:pa(?:y|id|ying) (?:off|back|down)|debt (?:re)?payments?|repayments?)\b/.test(text) && /^\W*how much\b/.test(text) && !/\b(?:left|still|to go|need|should|if|will|have to|afford)\b|\d+ (?:months|years)/.test(text)) {
    const rows = counted.filter((e) => e.type === "transfer" && every.some((w) => w.id === e.to) && !every.some((w) => w.id === e.wallet) && e.date >= whole.start && e.date <= whole.end), by = every.map((w) => [w, sum(rows.filter((e) => e.to === w.id), (e) => sums.worth(e))]).filter(([, n]) => n > 0);
    if (every.length) return { answer: by.length ? `You paid **${show(sum(by, ([, n]) => n))}** off what you owe ${whole.name}:\n${by.map(([w, n]) => line(w.name, show(n))).join("\n")}` : `Nothing was paid off your debts ${whole.name}.` };
  }
  if (/\bdebts?\b.*\b(?:more|less|bigger|smaller|higher|lower) than\b.*\bsavings?\b|\bsavings?\b.*\b(?:more|less|bigger|smaller|higher|lower) than\b.*\bdebts?\b/.test(text)) {
    const owed = sum(debts, (w) => -inOne(w)), saved = sum(open.filter((w) => w.kind === "savings"), (w) => inOne(w)), gap = saved - owed;
    return { answer: `You owe **${show(owed)}** and have **${show(saved)}** in savings wallets, so your ${gap >= 0 ? "savings are" : "debt is"} ${show(Math.abs(gap))} more.` };
  }
  if (/\bnet ?worth\b/.test(text) && !/\b(?:will|if|next|by (?:month|year|20\d\d)|zakat)\b/.test(text)) {
    const places = [...new Set(book.wallets.map((w) => w.country))].filter(Boolean);
    if (places.length > 1 && /\b(?:each|every|per|by) country\b/.test(text)) {
      const per = places.map((c) => [c, sum(book.wallets.filter((w) => w.country === c && w.inNetWorth), (w) => inOne(w))]).sort((a, b) => b[1] - a[1]);
      return { answer: `Your net worth is **${show(sums.netWorth())}** today:\n${per.map(([c, n]) => line(countryName(c), show(n))).join("\n")}` };
    }
    if (/\b(?:chang\w+|go(?:ne)? (?:up|down)|went (?:up|down)|gr[eo]wn?|increased?|decreased?|r[io]sen?|f[ae]ll(?:en)?|drop(?:ped)?|more|less)\b/.test(text)) {
      const end = whole.end < today ? whole.end : today, first = counted.reduce((a, e) => (e.date < a ? e.date : a), today);
      if (whole.start > first && whole.start <= today) {
        const [then, now] = [dailySums(book, rates, before(whole.start), "").netWorth(), dailySums(book, rates, end, "").netWorth()], gap = now - then;
        return { answer: `Your net worth went ${gap >= 0 ? "up" : "down"} by **${show(Math.abs(gap))}** ${whole.name}: from ${show(then)} on ${day(before(whole.start))} to ${show(now)}${end === today ? " today" : ` on ${day(end)}`}.` };
      }
    }
  }
  // "What is 2 lakh rupees in pounds", at today's rate.
  const into = text.match(/^\W*(?:what(?:'s| is)|how much is)\b(.*\d.*?)\b(?:in|to|as) (?:british |us |indian )?(pounds?|gbp|dollars?|usd|rupees?|inr|euros?|eur|dirhams?|aed|riyals?|sar)\W*$/);
  const target = into && { p: "GBP", g: "GBP", d: /^dir/.test(into[2]) ? "AED" : "USD", u: "USD", r: /^ri/.test(into[2]) ? "SAR" : "INR", i: "INR", e: "EUR", a: "AED", s: "SAR" }[into[2][0]];
  // Dollars and rupees have the family's own rate for the year, so those keep their usual answer.
  if (target && !(/^(?:USD|INR)$/.test(target) && /\$|\bdollars?\b|\busd\b|₹|\brupees?\b|\binr\b/.test(into[1])) && (target === "USD" || rates[target] > 0) && !/\b(?:my|our|balance|budget|spent|earned)\b/.test(into[1])) {
    const said = amountsSaid(into[1], unit, (n, from, to) => ((from === "USD" || rates[from] > 0) && (to === "USD" || rates[to] > 0) ? sums.convert(n, from, to) : NaN)).filter((x) => x.amount > 0);
    if (said.length === 1 && Number.isFinite(said[0].amount)) return { answer: `That is about **${money(target, sums.convert(said[0].amount, unit, target))}** at the rate Barakah has today.` };
  }

  // ---- What was spent ----
  const spentRows = counted.filter((e) => e.type === "expense" && e.date >= whole.start && e.date <= whole.end), noShop = (e) => /^(?:rent|mortgage|housing|education|school|tax|insurance|travel|holidays?|trip|zakat|charity|giving|gifts?|electricity|utilities|repairs?|health)/i.test(`${e.category}`) || /^(?:rent|mortgage|education|holidays?|travel)/i.test(categoryOf(book, e.category)?.name || "");
  if (/\b(?:which|what) (?:shop|store|place|payee)s?\b.*\bmost\b/.test(text) && !/\b(?:often|times)\b/.test(text)) {
    const by = new Map();
    for (const e of spentRows) if (e.note && !noShop(e)) { const key = clean(e.note).toLowerCase(), x = by.get(key) || { name: clean(e.note), n: 0 }; x.n += sums.worth(e); by.set(key, x); }
    const top = [...by.values()].sort((a, b) => b.n - a.n).slice(0, 5);
    if (top.length) return { answer: `By the names on your transactions, the most went to **${top[0].name}** ${whole.name}: **${show(top[0].n)}**.\n${top.map((x) => line(x.name, show(x.n))).join("\n")}` };
  }
  if (/\b(?:smallest|lowest|least)\b.*\bcategor(?:y|ies)\b|\bcategor(?:y|ies)\b.*\b(?:smallest|lowest|least)\b/.test(text) && !/\b(?:income|budget)\b/.test(text)) {
    const by = new Map();
    for (const e of spentRows) by.set(e.category, (by.get(e.category) || 0) + sums.worth(e));
    const low = [...by].sort((a, b) => a[1] - b[1]).slice(0, 5);
    if (low.length) return { answer: `Your smallest category in Daily ${whole.name} was **${clean(categoryOf(book, low[0][0])?.name || "Other")}**, **${show(low[0][1])}**.\n${low.map(([id, n]) => line(categoryOf(book, id)?.name || "Other", show(n))).join("\n")}` };
  }
  const away = /\b(?:percent\w*|share|part|proportion)\b.*\bspen\w+\b.*\bin (india|the uk|uk|the usa|usa|america|uae|pakistan)\b/.exec(text)?.[1], home = away && ({ india: "IN", uk: "GB", usa: "US", america: "US", uae: "AE", pakistan: "PK" })[away.replace("the ", "")];
  if (home) {
    const there = sum(spentRows.filter((e) => book.wallets.find((w) => w.id === e.wallet)?.country === home), (e) => sums.worth(e)), all = sum(spentRows, (e) => sums.worth(e));
    if (all > 0) return { answer: `**${share(there, all)}** of your spending ${whole.name} was in ${countryName(home)}: ${show(there)} of ${show(all)}.` };
  }
  const two = /\baverage month\b/.test(text) && [...new Set(text.match(/\b20\d\d\b/g) || [])].sort();
  if (two?.length === 2) {
    const rows = two.map((y) => { const of = counted.filter((e) => e.date.startsWith(y)), first = counted.reduce((a, e) => (e.date < a ? e.date : a), today).slice(0, 7), n = Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, "0")}`).filter((m) => m >= first && m <= month).length || 1; return { y, out: sum(of.filter((e) => e.type === "expense"), (e) => sums.worth(e)) / n, came: sum(of.filter((e) => e.type === "income"), (e) => sums.worth(e)) / n }; });
    return { answer: `An average month:\n${rows.map((r) => line(r.y, `${show(r.out)} spent, ${show(r.came)} earned`)).join("\n")}\n- **Difference:** ${show(Math.abs(rows[1].out - rows[0].out))} ${rows[1].out >= rows[0].out ? "more" : "less"} spent a month in ${two[1]}` };
  }
  // "Everything over 200 in December": single transactions, by their size.
  const limit = text.match(/\b(?:over|above|more than|bigger than|at least|under|below|less than|smaller than)\b (?=\D{0,3}\d)/);
  if (limit && !span.assumed && /^\W*(?:please )?(?:show|list|find|what|which|give)\b.*\b(?:everything|all|anything|transactions?|purchases?|payments?|expenses|things|spending)\b/.test(text) && !/\b(?:budget|categor\w*|months?(?= (?:did|when|over))|days?|save|if|than (?:last|this))\b/.test(text)) {
    const most = amountsSaid(text.slice(limit.index), unit, sums.convert)[0], low = /under|below|less|smaller/.test(limit[0]);
    if (most?.amount > 0) {
      const rows = counted.filter((e) => e.type === "expense" && during(e) && (low ? sums.worth(e) < most.amount : /at least/.test(limit[0]) ? sums.worth(e) >= most.amount : sums.worth(e) > most.amount)).sort((a, b) => sums.worth(b) - sums.worth(a));
      return { answer: rows.length ? `**${rows.length}** ${rows.length === 1 ? "expense" : "expenses"} ${low ? "under" : /at least/.test(limit[0]) ? "of at least" : "over"} ${show(most.amount)} ${span.name}, ${show(sum(rows, (e) => sums.worth(e)))} in all:\n${rows.slice(0, 20).map((e) => line(titled(e), `${show(sums.worth(e))}, ${day(e.date)}`)).join("\n")}${rows.length > 20 ? `\nAnd ${rows.length - 20} more.` : ""}` : `You have no expense ${low ? "under" : "over"} ${show(most.amount)} ${span.name}.` };
    }
  }
  const cats = categoriesSaid(text, book), spentIn = (start, end) => sum(counted.filter((e) => e.type === "expense" && e.date >= start && e.date <= end && (!cats.length || cats.some((c) => c.id === e.category))), (e) => sums.worth(e));
  const kind = cats.map((c) => clean(c.name)).join(" and ");
  // "Average weekly grocery bill": by the week, never the month's figure.
  if ((/\b(?:average|usual|usually|typical|typically|normal)\b/.test(text) || /^\W*how much (?:do|did) (?:i|we) spend (?:a|per|each|every) week\b/.test(text)) && /\bweekly\b|\b(?:a|per|each|every) week\b/.test(text) && !/\b(?:income|earn\w*|save[ds]?|saving|weekends?|days?|budget)\b/.test(text) && (cats.length || /\b(?:spen[dt]\w*|spending|expenses?|costs?)\b/.test(text))) {
    const first = counted.reduce((a, e) => (e.date < a ? e.date : a), today), whole = span.assumed ? `${today.slice(0, 4)}-01-01` : span.span.start, start = whole > first ? whole : first, end = span.assumed || span.span.end > today ? today : span.span.end;
    const weeks = Math.max(1, ((Date.parse(end) - Date.parse(start)) / 86400000 + 1) / 7), all = spentIn(start, end);
    return { answer: `You spend about **${show(all / weeks)}** a week${kind ? ` on ${kind}` : ""}: ${show(all)} over the ${Math.round(weeks)} weeks from ${day(start)} to ${day(end)}.` };
  }
  // "The last 3 months versus the 3 before".
  const runs = text.match(/\b(?:last|past) (\d{1,2}|three|six|two) months\b.*\b(?:versus|vs\.?|against|compared (?:to|with)|than)\b.*\b(?:the )?(?:(\d{1,2}|three|six|two)(?: months)? before|previous (\d{1,2}|three|six|two))\b/);
  if (runs && !/\b(?:income|earn\w*|sav\w*|invest\w*)\b/.test(text)) {
    const n = ({ two: 2, three: 3, six: 6 })[runs[1]] || Number(runs[1]);
    if (n > 0 && n <= 24) {
      const names = (a, b) => `${MONTH_NAMES[Number(a.slice(5)) - 1]} ${a.slice(0, 4)} to ${MONTH_NAMES[Number(b.slice(5)) - 1]} ${b.slice(0, 4)}`, end = endsToday(today) ? month : back(month, 1), now = [back(end, n - 1), end], then = [back(end, 2 * n - 1), back(end, n)];
      const [x, y] = [now, then].map(([a, b]) => spentIn(`${a}-01`, lastOf(b)));
      return { answer: `${kind || "Your spending"} in Daily:\n- **${names(...now)}:** ${show(x)}\n- **${names(...then)}:** ${show(y)}\n- **Difference:** ${Math.abs(x - y) < 0.005 ? "none" : `${show(Math.abs(x - y))} ${x > y ? "more" : "less"} in the last ${n} months`}` };
    }
  }
  // "What if we only ate out twice a month": what one time usually costs.
  const only = text.match(/\b(?:if|suppose)\b.*\b(once|twice|(\d+|two|three|four|five) times?) (?:a|per|each) month\b/);
  if (only && cats.length) {
    const n = only[1] === "once" ? 1 : only[1] === "twice" ? 2 : ({ two: 2, three: 3, four: 4, five: 5 })[only[2]] || Number(only[2]), [from, to] = [back(month, 6), back(month, 1)];
    const list = counted.filter((e) => e.type === "expense" && cats.some((c) => c.id === e.category) && e.date >= `${from}-01` && e.date <= lastOf(to)), all = sum(list, (e) => sums.worth(e)), each = list.length ? all / list.length : 0;
    if (list.length) return { answer: `${kind} costs you about ${show(each)} a time, and you paid for it about ${Math.round((list.length / 6) * 10) / 10} times a month over the last 6 whole months, ${show(all / 6)} a month. At ${n} ${n === 1 ? "time" : "times"} a month it would be about **${show(each * n)}**, **${show(Math.abs(all / 6 - each * n))} a month ${all / 6 >= each * n ? "less" : "more"}**.` };
  }
  return null;
}

const LOOKS_BACK = /\b(?:did|was|were|spen[dt]|spending|earned|earn|had|went|costs?|got|gave|paid|bought|compare|total)\b/i;
const PLANS = /\b(?:should|will|need|going to|afford|can|could|want|would|next|plan\w*|add|log|record|remind|set)\b/i;
const SEASONS = { winter: 12, spring: 3, summer: 6, autumn: 9, fall: 9 };
/** "Last winter" and "in autumn" as their days, which the answer then shows. Each is the last one that began, and "last" the last one that is over. */
export function inSeason(said, today) {
  // Only when looking back: "save for summer" and "add 50 for summer" are about what is still to come, or a name for it.
  if (!LOOKS_BACK.test(said) || PLANS.test(said) || /\d/.test(said.replace(/\b20\d\d\b/g, ""))) return said;
  return said.replace(/\b(?:(?:in|during|over) )?(?:(the|this|last|past) )?(winter|spring|summer|autumn|(?<=\b(?:in|during|over|this|last) (?:the )?)fall)(?: (?:of )?(20\d\d))?(?=\W*$)/i, (all, which, name, year) => {
    if (!/^(?:in|during|over|this|last|past)\b/i.test(all)) return all;
    const from = SEASONS[name.toLowerCase()], begins = (y) => `${y}-${String(from).padStart(2, "0")}-01`, ends = (y) => lastOf(back(`${y}-${String(from).padStart(2, "0")}`, -2));
    let y = Number(year) || Number(today.slice(0, 4));
    if (!year && begins(y) > today) y -= 1;
    if (!year && /\b(?:last|past)\b/i.test(all) && ends(y) >= today) y -= 1;
    if (begins(y) > today) return all;
    const written = (iso) => `${Number(iso.slice(8))} ${MONTH_NAMES[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
    return `from ${written(begins(y))} to ${written(ends(y) > today ? today : ends(y))}`;
  });
}

/** The same question, in words the usual steps know. Said for anyone, with or without a Daily. */
export function sayPlainly(asked, today = "") {
  const year = "(?: (?:this|last) year| (?:in )?20\\d\\d)?";
  const said = String(asked || "").replace(/^\W*(?:so |well |ok |um |uh |hey )*(?:basically |honestly |actually )*(?:i (?:was|am|'m) (?:just )?wondering|i was thinking)\b[\s,]*(?:like\b[\s,]*)?(?:if |about )?/i, "");
  // "More in October than in November": the last ones that began, so that two months are never read as a month and a shop.
  const lately = (m) => `${m} ${Number(today.slice(0, 4)) - (MONTHS.indexOf(m.toLowerCase()) + 1 > Number(today.slice(5, 7)) ? 1 : 0)}`;
  const text = today ? said.replace(new RegExp(`^(\\W*did (?:i|we) .*\\b(?:more|less)\\b.* in )(${MONTHS.join("|")}) than (?:in )?(${MONTHS.join("|")})(?=\\W*$)`, "i"), (_all, first, a, b) => `${first}${lately(a)} than in ${lately(b)}`) : said;
  const swaps = [
    // Everyday words for spending, and a limit kept "every month" is how many months went over it.
    [/^(\W*(?:how much|what) (?:money )?(?:did|have|do) (?:i|we)) (?:blow|blown|splash(?:ed)?(?: out)?|cough(?:ed)? up|fork(?:ed)? out|drop(?:ped)?|burn(?:ed|t)?(?: through)?) (?:on|for|at) /i, "$1 spend on "],
    [/^\W*(?:did|have) (i|we) (?:stay(?:ed)?|ke(?:ep|pt)|stuck?|stick|be|been) (?:under|within|to|inside|below) (?:my |our |the )?(.+?) (?:limit|budget) (?:every|each) (?:single )?month\W*$/i, "how many months did $1 go over my $2 limit?"],
    [/^(\W*how much did) (?:everyone|everybody|all of us)(?: (?:together|in the (?:family|household|house)))? (?=spend|earn|save|invest)/i, "$1 our family "],
    [/^(\W*(?:how much|what) (?:money )?(?:did|have) (?:i|we)) (?:burn(?:ed|t)?|go(?:ne)?|r[au]n|got) through (?=(?:in|last|this|during)\b)/i, "$1 spend "],
    // "Compare my October and November": two months of their own, each the last one that began.
    [new RegExp(`^\\W*compare (my|our) (${MONTHS.join("|")}) (?:and|with|to|against|vs\\.?) (?:my |our )?(${MONTHS.join("|")})\\W*$`, "i"), (_all, whose, a, b) => `compare ${whose} spending in ${lately(a)} and ${lately(b)}`],
    // "Since we came back from holiday in July" is since July.
    [new RegExp(`\\bsince (?:i|we|the|my|our) [^\\d?]{3,60}? in (${MONTHS.join("|")})\\b`, "i"), "since $1"],
    [/^\W*what (?:sorts? of |kinds? of |else |all )?(?:things? |stuff )?(?:can|could|do) you (?:actually |really )?(?:do|help)(?: (?:for|with) (?:me|us))?\W*$/i, "what can you help me with?"],
    // The rent is so much a month, never the year's total.
    [/^\W*how much (?:is|are) (?:the|our|my) (rent|mortgage|school fees|tuition|internet|broadband|phone bills?|nursery|childcare)\W*$/i, "how much do we spend on $1 a month?"],
    [/^\W*(?:how much|what) (?:was|were) (our|my|the) (.+?) (?:bills?|costs?|spending) (?:over|during|in) (.+?)\W*$/i, (_all, who, thing, when) => `how much did ${/my/i.test(who) ? "I" : "we"} spend on ${thing.replace(/^electric$/i, "electricity")} in ${when}?`],
    [/^\W*(?:are we|is (?:our|my|the) family) overspending\W*$/i, "did our family spend more than we earned this year?"], [/^\W*am i overspending\W*$/i, "did I spend more than I earned in the last 6 months?"],
    // Money that leaks away asks where to cut, not how records are kept.
    [/^.*\bleak\w*\b.*$|^\W*(?:we|i)(?:'re| are| am| r|'m) (?:just )?(?:bleeding|burning(?: through)?) (?:money|cash)\b.*$/i, "where can I cut spending?"],
    [/^\W*(?:list|show)(?: me)? (?:all )?(?:the |our |my )?(\p{L}+) bills\W*$|^\W*(\p{L}+) bills,? (?:please )?list (?:them|all)\W*$/iu, (_all, a, b) => `show my ${a || b} transactions this year in Daily`],
    [/^\W*(?:spent|spending) on (.+?) (?:betw\w{2,4}|from) (?=.*\d.*\b(?:and|to|till|until)\b)/i, "how much did I spend on $1 between "],
    [/^\W*(?:please )?give (\p{Sc}?\s?\d[\d,.]*(?: ?(?!to\b)[a-z]+)?) to (charity|sadaqah|the mosque|the masjid)\b(?!.*\b(?:if|each|every|per|will|would)\b|.*\?)/iu, "add $1 for $2"],
    [/^\W*(?:the |my )?(\p{L}[\p{L}'& ]{1,30}?) one(?: (?:from|on) (?:last week|yesterday|today|this week|last month|this month))? (?:was|is) (?:actually |really )?(\p{L}[\p{L} ]{1,30}?),? (?:and )?not \p{L}[\p{L} ]*\W*$/iu, "change the category of $1 to $2"],
    [/^(\W*(?:i |we )?(?:just )?borrowed \D{0,3}\d[\d,.]*(?: [a-z]+)?) off (?:of )?/i, "$1 from "],
    [/^\W*(?:if|suppose) (?:i|we) (?:give|pay|gave|paid) (.*?\d[\d,.]*(?: (?!zakat)[a-z]+)?) (?:of |in |for |as )?zakat (?:each|every|a|per) month\b.*\benough\b.*$/i, "is $1 a month enough for our zakat?"],
    [/^.*\bhow much (?:gold|silver)\b.*\bzakat\b.*$/i, "what is nisab?"],
    [/^\W*(?:which|what) (?:(?:two|three|four|five|\d) )?things? (?:should|could|can) (we|i) (?:stop|quit|cut) (?:buying|spending on|getting)\b.*$/i, "where can $1 cut spending?"],
    [/^\W*(?:please )?(?:show|give)(?: me| us)? (?:the|our) (?:family(?:'s)?|household(?:'s)?) (?:figures|numbers|totals?)\b(?: in (?:pounds|dollars|rupees|euros))?/i, "summarise our family's year"],
    [/\b(what|how much) (?:are|were) (we|i) (?:wasting|blowing|burning) (?:money )?on (?:take-?aways?|takeouts?)\b/i, "how much did $2 spend on eating out"],
    [/\bhow many (?:pounds|dollars|rupees|quid|bucks) more\b/i, "how much more"],
    [/\bshell(?:ed)? out\b/i, "spend"], [/\b(?:knocked|chipped|cleared|shaved) off\b/i, "paid off"],
    [/^\W*what (?:limit|cap) (?:have|did|has) (i|we) (?:put|set|got|have) (?:on|for) /i, (_all, who) => `what is ${/i/i.test(who) ? "my" : "our"} budget for `],
    [/^\W*how much (\p{L}+) money (?:is|have (?:i|we) got|do (?:i|we) have) left\b/iu, "how much is left in my $1 budget"],
    [/^\W*(?:total|all) (?:the )?(?:loans?|debts?) (?:we|i) (?:still )?have(?: left)?\W*$/i, "how much do I owe?"],
    [/^\W*how much (?:is|have (?:i|we) got|do (?:i|we) have) left (?:of|on|to pay on) (?:the |my |our )?(.+?(?:loan|debt|mortgage|credit card))\W*$/i, "how much do I owe on $1?"],
    [/\b(did|do) (we|i) eat out (less|more)\b/i, "$1 $2 spend $3 on eating out"], [/\b(this|last) (month|year) compared (?:to|with) (this|last)(?: \2)?\b/i, "$1 $2 than $3 $2"],
    [/^\W*(?:which|what) months? did (we|i) (?:earn|make|get) less than (?:we|i) (?:spent|spend)\b/i, "in which months did $1 spend more than $1 earned"],
    [new RegExp(`^.*\\b(?:of|from) (?:everything|all|what) (we|i) (?:earned|made|got)(${year}).*\\b(?:left|remains?|remaining)\\b.*$`, "i"), "how much did $1 save$2?"],
    [/^\W*(?:show (?:me )?)?(?:the )?(uk|usa|us|india|uae) only (?:figures|numbers|totals?) (?:for|in) (20\d\d|this year|last year)\b.*$/i, "income and spending in $1 in $2"],
    [/^(\W*(?:how much|what)) (on|for|to) (.+?) so far\W*$/i, "$1 did I spend $2 $3 this year?"],
  ];
  return swaps.reduce((said, [from, to]) => said.replace(from, to), text).replace(/ {2,}/g, " ").trim();
}
