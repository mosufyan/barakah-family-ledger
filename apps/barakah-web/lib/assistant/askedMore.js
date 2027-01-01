/**
 * What people ask of their own Daily that no total answers: what one visit costs, which of two shops took more, why one month
 * was cheaper than another, whether a price went up, if they could live on an amount, and how to be done sooner.
 * Each rule here reads the whole question. One with anything more in it is left to the other steps, so that no part is dropped unsaid.
 */
import { categoryOf, openWallets } from "../../src/daily/book.js";
import { amountsSaid } from "./amountSaid.js";
import { monthsOf, takeSpan } from "./dailyWords.js";
import { endsToday } from "./familyMonths.js";
import { holds, MONTH_NAMES, monthBack, monthName, naming } from "./insights.js";
import { typical, usualMonth } from "./usualMonth.js";
import { walletsIn } from "./walletSaid.js";

const clean = (name) => String(name || "").replace(/[*_`\n[\]<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);
const day = (iso) => `${Number(iso.slice(8))} ${MONTH_NAMES[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const times = (n) => `${n} ${n === 1 ? "time" : "times"}`;
const lasts = (n) => (n < 24 ? `${n} ${n === 1 ? "month" : "months"}` : `${Math.floor(n / 12)} years${n % 12 ? ` and ${n % 12} ${n % 12 === 1 ? "month" : "months"}` : ""}`);
const MONTH = `(${MONTH_NAMES.join("|").toLowerCase()})(?: (20\\d\\d))?`;
const THING = "(?:the |my |our )?([\\p{L}\\p{N}][\\p{L}\\p{N}'& .-]{0,40}?)";
/** How many months one is after the other. */
const apart = (a, b) => (Number(a.slice(0, 4)) - Number(b.slice(0, 4))) * 12 + Number(a.slice(5, 7)) - Number(b.slice(5, 7));
const whole = (source) => new RegExp(`^\\W*(?:so |and |ok |please )*${source}\\W*$`, "u");

const VISIT = [
  whole(`(?:how much|what) (?:do|did|does|have) (?:i|we) (?:usually |normally |typically )?(?:spend|spent|pay|paid)(?: on average)?(?: each| every| per| a)? ?(?:time|visit|trip)(?: that)?(?: (?:i|we) (?:go|went|shop|shopped|visit|visited|buy|bought|eat|ate|order|ordered))?(?: (?:to|at|from|in))? ${THING}(?: on average)?`),
  whole(`(?:how much|what)(?: is|'s| was) (?:my|our|the) (?:average|usual|typical) ${THING} (?:visit|trip|shop|order|purchase|payment|transaction)`),
  whole(`(?:(?:what|how much)(?: is|'s| was) )?(?:my |our |the )?average (?:spend(?:ing)?|cost|amount|price)(?: per| of an?| of each| for each| for an?| each) (?:visit|trip|shop|order|purchase) (?:to|at|from|in) ${THING}`),
];
const EITHER = [
  whole(`(?:do|did|have|am) (?:i|we) (?:spend|spent|spending|pay|paid) more (?:money )?(?:at|on|in|to|for|with) ${THING} (?:or|than) (?:at |on |in |to |for |with )?${THING}`),
  whole(`(?:which|what|who)(?: shop| store| one| place)? (?:costs?|cost|takes?|took|gets?|got|eats?|ate) (?:me |us |of )?(?:the )?more(?: of (?:my|our) money| money)?,? ${THING} or ${THING}`),
  whole(`(?:what|which|where) (?:do|did) (?:i|we) spend (?:the )?more(?: money)?(?: on| at)?,? ${THING} or ${THING}`),
];
/** A place, a second thing or a limit inside the name: read by the steps that know those. */
const JOINED = /\b(?:in|or|and|at|on|from|than|not|with|without|except)\b/;
/** What is a different basket every time, so that its amounts are never one price. */
const BASKETS = /grocer|supermarket|restaurant|food|dining|eating|coffee|shopping|cloth|fuel|petrol|gas\b|gift|travel|health|pharmac/i;
/** Two times, "in October than in November", are not two things to buy. */
const A_TIME = new RegExp(`\\b(?:${MONTH_NAMES.join("|")}|20\\d\\d|this|last|next|past|today|yesterday|now|before|usual\\w*|normal\\w*|weeks?|months?|years?|quarters?|weekends?|weekdays?|winter|spring|summer|autumn|ramadan|eid)\\b`, "i");
/** Shops and brands. One that is not in the book is not found: its whole category is never given in its place. */
const BRANDS = /\b(?:walmart|costco|kroger|doordash|zomato|swiggy|starbucks|uber|lyft|ola|netflix|spotify)\b/;
/** Words that name nothing by themselves, in a question about a goal or a debt. */
const SAYS_NOTHING = new Set("a an the my our this that of for to in into on it and or with be up off have has get go reach hit fill finish complete meet save saving savings saved put pay paying paid clear settle rid done goal goals target fund funds pot account wallet bank money balance debt debts loan loans card credit total about around more extra another dollar dollars bucks usd rupee rupees rs inr euro euros eur pound pounds gbp dirham dirhams aed riyal riyals sar ringgit myr lakh lakhs crore k thousand hundred".split(" "));
/** What was said beyond those words and these names. Anything here means the question was only half read. */
const leftOver = (text, names) => (text.match(/\p{L}[\p{L}'-]*/gu) || []).filter((word) => !SAYS_NOTHING.has(word) && !holds(names.join(" "), [word]));
const MONEY_WORD = "(?:dollars?|bucks|usd|rupees?|rs|inr|euros?|eur|pounds?|quid|gbp|dirhams?|aed|riyals?|sar|ringgits?|myr|k|lakhs?|lacs?|thousand|hundred)";
const A_DATE = new RegExp(`^(?:the )?(?:end of )?(?:(\\d{1,2})(?:st|nd|rd|th)? (?:of )?)?${`(${MONTH_NAMES.join("|").toLowerCase()})`}(?: (\\d{1,2})(?:st|nd|rd|th)?)?(?:,? (?:of )?(20\\d\\d|this year|next year))?$`);
/** The last whole month there is to save in before a date: "June", "June 1, 2028", "December next year". "" when it is not read to its last word. */
function lastMonthTo(words, today) {
  const year = Number(today.slice(0, 4)), ends = words.match(/^(?:the )?end of (?:(20\d\d)|(this|the|next) year)$/);
  if (ends) return `${ends[1] || year + (ends[2] === "next" ? 1 : 0)}-12`;
  const m = words.match(A_DATE);
  if (!m || (m[1] && m[3])) return "";
  const at = String(MONTH_NAMES.findIndex((x) => x.toLowerCase() === m[2]) + 1).padStart(2, "0"), on = Number(m[1] || m[3] || 31);
  const said = m[4] === "next year" ? year + 1 : m[4] === "this year" ? year : Number(m[4]) || (`${year}-${at}` > today.slice(0, 7) ? year : year + 1);
  return on < 25 ? monthBack(`${said}-${at}`, 1) : `${said}-${at}`;
}
const WHY = [
  whole(`why (?:was|is|were) ${MONTH} (?:so much |much |a lot )?(?:cheaper|dearer|more expensive|less expensive|higher|lower|more|less|better|worse) than ${MONTH}`),
  whole(`why (?:did|have) (?:i|we) (?:spend|spent) (?:so much |much |a lot )?(?:less|more)(?: money)? in ${MONTH} than (?:in )?${MONTH}`),
  whole(`(?:what(?:'s| is| was) the difference|what changed) between ${MONTH} and ${MONTH}`),
];
const PRICE = [
  whole(`(?:has|have|did|is|are) ${THING} (?:gone up|go up|risen|increased?|put up|put their price up|become more expensive|become dearer|got(?:ten)? (?:more expensive|dearer)|get (?:more expensive|dearer))(?: in price| in cost)?`),
  whole(`(?:has|did) the (?:price|cost) of ${THING} (?:go|gone|went)? ?(?:up|risen|rise|increased?|changed?)`),
];
const WAY = [
  whole("(?:is|has) (?:my|our) spending (?:going |gone |been going |getting )?(?:up or down|down or up|higher or lower|lower or higher|better or worse|worse or better)"),
  whole("am i spending (?:more or less|less or more) (?:money )?(?:than (?:before|i (?:used to|did|was))|lately|now|these days|recently)?"),
];
const LIVE = whole(`(?:could|can|would|will) (?:i|we) (?:be able to )?(?:live|manage|survive|get by|cope)(?: comfortably)? (?:on|with|off) (?:just |only |about |around )?(\\p{Sc}? ?\\d[\\d,.]*(?: ?${MONEY_WORD}){0,2}) (?:a|per|each|every) month`);
const SOONER = whole("(?:how (?:can|could|do|would|should) (?:i|we)|what (?:would|will) (?:it take|help me|help us)|(?:is there )?(?:a|any) way|ways|help me) ?(?:to )?(.+?) (?:faster|quicker|sooner|earlier|more quickly|early)");
const SOONER_DOES = /\b(?:reach|get to|hit|fill|finish|complete|meet|save for|save up for|pay|clear|pay off|settle|get rid of|be done with)\b/;
const NEEDS = whole("(?:how much (?:do|must|should|would|will) (?:i|we) (?:need to |have to )?|what (?:must|should|do|would) (?:i|we) (?:need to |have to )?)(?:save|put aside|set aside|put away|put in)(?: (?:each|every|a|per) month| monthly)? (?:to (?:have|get|reach|hit)|for) (.+?) by (.+?)");
const FIRST = whole(`(?:(?:which|what) (?:one |debt |loan )?should (?:i|we) (?:pay|clear|pay off)(?: off| down)? first,? |should (?:i|we) (?:pay|clear|pay off|settle)(?: off| down)? )${THING} or ${THING}(?: first)?`);

/**
 * @param {string} asked
 * @param {{ book: object, sums: object, today: string, money: (currency: string, n: number) => string, categories: (text: string, book: object) => object[] }} own
 * @returns {null | { answer: string, whole: true }} `whole` says that every word of the question was used
 */
export function readAskedMore(asked, { book, sums, today, money, categories }) {
  const said = String(asked || "").toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").trim(), unit = sums.currency;
  const show = (n) => money(unit, n), line = (name, words) => `- **${clean(name)}:** ${words}`, answer = (words) => ({ answer: words, whole: true });
  const match = (list, text) => { for (const one of list) { const m = text.match(one); if (m) return m; } return null; };
  // The time is taken out first, and read on its own.
  const time = takeSpan(said, book, today), text = (time.assumed ? said : time.rest).replace(/\s+/g, " ").replace(/\s+([,?.!])/g, "$1").trim();
  const span = time.assumed ? { start: `${today.slice(0, 4)}-01-01`, end: today, name: "this year" } : { ...time.span, name: time.name };
  const out = (e) => e.type === "expense" && sums.hasCounted(e), within = (e) => e.date >= span.start && e.date <= span.end;
  /** What some words name: a category by its own name, then what was written on a transaction, then an everyday word for a category. */
  const named = (words) => {
    const want = naming(words);
    if (!want.length) return null;
    const own = book.categories.find((c) => { const name = naming(c.name); return name.length === want.length && holds(c.name, want); });
    if (own) return { name: clean(own.name), category: true, fits: (e) => e.category === own.id };
    const noted = book.entries.filter((e) => out(e) && holds(e.note || "", want));
    if (noted.length) return { name: clean(noted.find((e) => naming(e.note).length === want.length)?.note || words.replace(/^./u, (c) => c.toUpperCase())), category: false, fits: (e) => holds(e.note || "", want) };
    // "Costco in India", "Kroger or Reliance": more than one thing was said, so an everyday word in it is not enough.
    const cats = JOINED.test(words) || BRANDS.test(words) ? [] : categories(words, book);
    return cats.length ? { name: cats.map((c) => clean(c.name)).join(" and "), category: true, fits: (e) => cats.some((c) => c.id === e.category) } : null;
  };
  const missing = (words) => answer(`I couldn't find “${clean(words).replace(/^./u, (c) => c.toUpperCase())}” in your Daily, so there is nothing to work out. It may be under another name. Ask “show my latest transactions” to see the names.`);

  // ---- One visit ----
  const visit = match(VISIT, text);
  if (visit) {
    const shop = named(visit[1]);
    if (!shop) return JOINED.test(visit[1]) ? null : missing(visit[1]);
    const rows = book.entries.filter((e) => out(e) && within(e) && shop.fits(e)), all = sum(rows, sums.worth);
    if (!rows.length) return answer(`There is nothing for ${shop.name} in your Daily ${span.name}.`);
    const each = rows.map(sums.worth).sort((a, b) => a - b);
    return answer(`**${show(all / rows.length)}** each time on average at ${shop.name} ${span.name}: ${show(all)} over ${times(rows.length)}.${rows.length > 1 ? `\n${line("Smallest", show(each[0]))}\n${line("Largest", show(each.at(-1)))}` : ""}`);
  }

  // ---- One or the other ----
  const either = match(EITHER, text);
  if (either && !either.slice(1, 3).some((words) => A_TIME.test(words))) {
    const two = [either[1], either[2]].map((words) => ({ words, thing: named(words) })), lost = two.filter((x) => !x.thing);
    if (lost.length === 2 || lost.some((x) => JOINED.test(x.words))) return null;
    // "More than my budget", "more than I should": not a second shop.
    if (lost.length && /\bthan\b/.test(either[0])) return null;
    if (lost.length) return missing(lost[0].words);
    const [a, b] = two.map(({ thing }) => { const rows = book.entries.filter((e) => out(e) && within(e) && thing.fits(e)); return { name: thing.name, rows, n: rows.length, all: sum(rows, sums.worth) }; });
    if (a.name === b.name) return null;
    const both = a.rows.some((e) => b.rows.includes(e)), inner = a.n <= b.n ? a : b, outer = inner === a ? b : a;
    const [more, less] = a.all >= b.all ? [a, b] : [b, a], gap = more.all - less.all;
    return answer(`${gap < 0.005 ? `The same on both ${span.name}` : `**${more.name}**, by **${show(gap)}** ${span.name}`}:\n${[more, less].map((x) => line(x.name, `${show(x.all)}, ${times(x.n)}`)).join("\n")}${both ? `\n\n_${inner.name} is counted in ${outer.name} as well._` : ""}`);
  }

  // ---- Why one month was not like another ----
  const why = match(WHY, said);
  if (why) {
    const at = (name, year) => { const n = MONTH_NAMES.findIndex((m) => m.toLowerCase() === name) + 1; return `${year || Number(today.slice(0, 4)) - (n > Number(today.slice(5, 7)) ? 1 : 0)}-${String(n).padStart(2, "0")}`; };
    // A bare month beside one with a year is the one nearest to it: "December 2025 than November" is November 2025.
    const near = (name, other) => [-1, 0, 1].map((n) => at(name, Number(other.slice(0, 4)) + n)).filter((m) => m <= today.slice(0, 7)).sort((p, q) => Math.abs(apart(p, other)) - Math.abs(apart(q, other)))[0];
    const one = why[2] || !why[4] ? at(why[1], why[2]) : near(why[1], at(why[3], why[4])), two = why[4] || !why[2] ? at(why[3], why[4]) : near(why[3], one);
    const by = (month) => { const all = new Map(); for (const e of book.entries) if (out(e) && e.date.startsWith(month)) { const name = clean(categoryOf(book, e.category)?.name || "Other"); all.set(name, (all.get(name) || 0) + sums.worth(e)); } return all; };
    const [a, b] = [by(one), by(two)], [x, y] = [a, b].map((m) => sum([...m.values()], (n) => n));
    if (!a.size || !b.size) return answer(`There is no spending in your Daily in ${[[one, a], [two, b]].filter(([, m]) => !m.size).map(([m]) => monthName(m)).join(" or ")}, so I can't compare the two.`);
    const moved = [...new Set([...a.keys(), ...b.keys()])].map((name) => ({ name, now: a.get(name) || 0, then: b.get(name) || 0 })).map((c) => ({ ...c, by: c.now - c.then })).filter((c) => Math.abs(c.by) > 0.004).sort((p, q) => Math.abs(q.by) - Math.abs(p.by));
    const going = [one, two].find((m) => m === today.slice(0, 7)), running = going && !endsToday(today) ? `\n\n_${monthName(going)} is not over yet._` : "";
    return answer(`${Math.abs(x - y) < 0.005 ? `You spent the same in both, **${show(x)}** in ${monthName(one)} and in ${monthName(two)}.` : `You spent **${show(Math.abs(x - y))} ${x < y ? "less" : "more"}** in ${monthName(one)} (${show(x)}) than in ${monthName(two)} (${show(y)}).`}${moved.length ? `\n\n### What changed\n${moved.slice(0, 5).map((c) => line(c.name, `${show(Math.abs(c.by))} ${c.by < 0 ? "less" : "more"}, ${show(c.now)} after ${show(c.then)}`)).join("\n")}` : ""}${running}`);
  }

  // ---- A price ----
  const price = time.assumed && match(PRICE, text);
  if (price && !/^(?:spending|expenses?|costs?|income|salary|savings?|investments?|net worth|balance|debts?|budget|zakat|it|that|this|everything|prices?)$/.test(price[1]) && !/\b(?:we|our|us)\b/.test(said)) {
    const thing = named(price[1]);
    // "Has my index fund gone up" may be a wallet or a category: only a price asked for by name is said to be missing.
    if (!thing) return /\bprices?\b|\bin cost\b/.test(price[0]) && !JOINED.test(price[1]) ? missing(price[1]) : null;
    // Only one thing bought again and again has a price. A category is a total, and is answered as one.
    if (thing.category) return null;
    const fits = book.entries.filter((e) => out(e) && thing.fits(e) && e.amount > 0), want = naming(price[1]), exact = fits.filter((e) => naming(e.note).length === want.length);
    if (!fits.length) return null;
    // "Apple" when there is Apple Music and Apple TV: two prices are never read as one that moved.
    const kinds = [...new Map(fits.map((e) => [naming(e.note).sort().join(" "), clean(e.note)])).values()];
    if (!exact.length && kinds.length > 1) return answer(`More than one thing is called that in your Daily: ${kinds.slice(0, 5).map((k) => `**${k}**`).join(", ")}. Ask me about one of them.`);
    const rows = (exact.length ? exact : fits).sort((a, b) => (a.date < b.date ? -1 : 1)), code = book.wallets.find((w) => w.id === rows.at(-1).wallet)?.currency || unit;
    const same = rows.filter((e) => (book.wallets.find((w) => w.id === e.wallet)?.currency || unit) === code), [first, last] = [same[0], same.at(-1)];
    if (same.length < 2) return answer(`${thing.name} is in your Daily once, ${money(code, last.amount)} on ${day(last.date)}, so I can't say whether its price changed.`);
    const changes = same.filter((e, i) => i && Math.abs(e.amount - same[i - 1].amount) > 0.004).length, by = last.amount - first.amount, seen = `${money(code, first.amount)} on ${day(first.date)} and ${money(code, last.amount)} on ${day(last.date)}`;
    // A shop is a different basket each time, which is not a price.
    const basket = same.some((e) => BASKETS.test(categoryOf(book, e.category)?.name || ""));
    if (changes && (basket || (changes > 3 && changes > same.length / 3))) return answer(`${thing.name} is a different amount nearly every time, so there is no one price to follow. It was ${seen}, and **${money(code, sum(same, (e) => e.amount) / same.length)}** on average over ${times(same.length)}.`);
    return answer(Math.abs(by) < 0.005 ? `No. ${thing.name} is the same price as it was: **${seen}**, paid ${times(same.length)}.` : `${by > 0 ? "Yes" : /\bchanged?\b/.test(price[0]) ? "Yes, it went down" : "No, it went down"}. ${thing.name} went from **${money(code, first.amount)}** on ${day(first.date)} to **${money(code, last.amount)}** on ${day(last.date)}, **${money(code, Math.abs(by))}** (${Math.round((Math.abs(by) / first.amount) * 1000) / 10}%) ${by > 0 ? "more" : "less"}.`);
  }

  const now = today.slice(0, 7), end = endsToday(today) ? now : monthBack(now, 1), months = monthsOf(sums), begun = months.spent.reduce((a, x) => (x.month < a ? x.month : a), now);

  // ---- Up or down ----
  if (match(WAY, said)) {
    const [late, early] = [[2, 1, 0], [5, 4, 3]].map((list) => list.map((n) => monthBack(end, n)));
    if (early[0] < begun) return answer("I need six whole months of spending to say which way it goes, and your Daily does not have them yet.");
    const mean = (list) => sum(months.spent.filter((x) => list.includes(x.month)), (x) => x.amount) / 3, [a, b] = [mean(late), mean(early)], gap = Math.abs(a - b), names = (list) => `${monthName(list[0])} to ${monthName(list[2])}`;
    return answer(`${gap < b * 0.02 ? "Your spending is about the same" : `Your spending is going **${a > b ? "up" : "down"}**, by **${show(gap)}** a month`}:\n${line(names(late), `${show(a)} a month`)}\n${line(names(early), `${show(b)} a month`)}`);
  }

  const usual = usualMonth({ ...months, today, single: true }), basis = usual.months.length ? `_A usual month is the average of your last ${usual.months.length} whole months${usual.odd ? ", without one that was unlike the rest" : ""}._` : "";

  // ---- Living on an amount ----
  const live = said.match(LIVE);
  if (live) {
    const [amount] = amountsSaid(`${live[1]} a month`, unit, (n, from, to) => sums.convert(n, from, to));
    if (!usual.months.length || !(usual.out > 0) || !Number.isFinite(amount?.monthly)) return null;
    const spare = amount.monthly - usual.out, by = new Map();
    for (const x of usual.spent.rows) by.set(x.name, (by.get(x.name) || 0) + x.amount / usual.spent.count);
    const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, n]) => line(name, show(n))).join("\n");
    return answer(`${spare >= 0 ? `**Yes.** You usually spend ${show(usual.out)} a month, so **${show(spare)}** would be left.` : `**Not the way you spend now.** You usually spend ${show(usual.out)} a month, **${show(-spare)}** more than that.`}\n\n### Where a usual month goes\n${top}\n\n${basis}`);
  }

  const open = openWallets(book), held = sums.balances(), has = (w) => held.get(w.id) || 0;
  /** What goes into a wallet in a usual month, and what goes out of it again, in its own money. */
  const flow = (w) => {
    const inAMonth = (of) => typical(usual.months.map((month) => sum(book.entries.filter((e) => sums.hasCounted(e) && e.date.startsWith(month)), of))).mean;
    return { put: inAMonth((e) => (e.type === "transfer" && e.to === w.id ? sums.arrived(e) : e.type === "income" && e.wallet === w.id ? e.amount : 0)), took: inAMonth((e) => (e.type !== "income" && e.wallet === w.id ? e.amount : 0)) };
  };
  const into = (w) => { const { put, took } = flow(w); return put - took; };
  const inUnit = (w, n) => sums.convert(n, w.currency, unit);
  /** Left in a usual month after what already goes to savings, investments and debts. */
  const moved = () => sum(open.filter((w) => !["spending", "cash"].includes(w.kind)), (w) => Math.max(0, inUnit(w, into(w)))), free = () => usual.left - moved();

  // ---- Done sooner ----
  const sooner = said.match(SOONER);
  if (sooner && SOONER_DOES.test(sooner[1]) && !/\d/.test(sooner[1])) {
    const fit = walletsIn(sooner[1], open).filter((w) => (w.kind === "debt" ? has(w) < -0.004 : w.goal > 0));
    // "My goal" and "my loans" name none of them: the only one there is, or a question of which.
    const meant = fit.length ? fit : open.filter((w) => (/\bgoals?\b/.test(sooner[1]) ? w.kind !== "debt" && w.goal > 0 && has(w) < w.goal : /\b(?:debts?|loans?)\b/.test(sooner[1]) ? w.kind === "debt" && has(w) < -0.004 : false));
    if (!meant.length || leftOver(sooner[1], meant.map((w) => w.name)).length) return null;
    if (meant.length > 1) return answer(`Which one do you mean? Ask me about one of these:\n${meant.slice(0, 6).map((w) => `- “How can I ${w.kind === "debt" ? "pay off" : "reach"} ${clean(w.name)} faster?”`).join("\n")}`);
    const [w] = meant, debt = w.kind === "debt", togo = debt ? -has(w) : w.goal - has(w), pays = into(w), one = (n) => money(w.currency, n), name = clean(w.name);
    if (togo <= 0) return answer(`**${name}** has reached its goal of ${one(w.goal)} already.`);
    const spare = free(), count = (each) => Math.ceil(Math.round((togo / each) * 1e6) / 1e6), when = (each) => `done in ${lasts(count(each))}, by ${monthName(monthBack(now, -count(each)))}`;
    const first = `**${name}** has **${one(togo)}** ${debt ? "left to pay" : "to go"}.`, note = debt ? "\n\n_Barakah doesn't keep the interest rate of a loan, so none is counted here._" : "";
    const room = spare > 0 ? `About ${show(spare)} is left in a usual month after everything you already put aside.` : "Nothing is left in a usual month after what you already put aside, so more for this has to come from spending less.";
    const { put, took } = flow(w), spent = debt && took > 0 ? `\n\n_About ${one(took)} of new spending goes on it in a usual month, and is taken off here._` : "";
    if (!(pays > 0) && put > 0) return answer(`${first} You usually ${debt ? "pay" : "put in"} ${one(put)} a month, and ${one(took)} a month ${debt ? "of new spending goes on it" : "comes out again"}, so it is not getting any closer. Only what is more than **${one(took)}** a month brings it nearer.${note}`);
    if (!(pays > 0)) return answer(`${first} Nothing is usually ${debt ? "paid to it" : "put in it"} each month, so any steady amount helps.${spare > 0 ? ` ${room}` : ""}${note}`);
    const steps = [1.5, 2].map((n) => pays * n).filter((each) => inUnit(w, each - pays) <= Math.max(spare, 0) || spare <= 0);
    const most = spare > 0 ? pays + Math.floor(sums.convert(spare, unit, w.currency)) : 0;
    if (most > (steps.at(-1) || pays) && count(most) < count(steps.at(-1) || pays)) steps.push(most);
    return answer(`${first} Putting more in each month is what brings it closer:\n${line(`${one(pays)}, as now`, when(pays))}\n${steps.map((each) => line(one(each), when(each))).join("\n")}\n\n${room}${spent}${note}`);
  }

  // ---- A goal by a month ----
  const needs = said.match(NEEDS);
  if (needs) {
    const pots = walletsIn(needs[1], open).filter((w) => w.kind !== "debt"), until = lastMonthTo(needs[2], today), [amount] = amountsSaid(needs[1], pots[0]?.currency || unit, (n, from, to) => sums.convert(n, from, to));
    // A goal with no wallet named is worked out by the usual steps, from nothing saved.
    // Every word has to be read, and a wallet with no goal has to be called by its whole name: "a city break" is not City checking.
    if (pots.length === 1 && (leftOver(needs[1], [pots[0].name]).length || (!(pots[0].goal > 0) && !holds(needs[1], naming(pots[0].name))))) return null;
    if (pots.length !== 1 || !until || until <= now || (amount && !Number.isFinite(amount.amount)) || !(amount || pots[0].goal > 0)) return null;
    const [w] = pots, one = (n) => money(w.currency, n), goal = amount ? amount.amount + (/\b(?:more|extra|another)\b/.test(needs[1]) ? Math.max(0, has(w)) : 0) : w.goal, togo = goal - has(w), n = (Number(until.slice(0, 4)) - Number(now.slice(0, 4))) * 12 + Number(until.slice(5)) - Number(now.slice(5));
    if (togo <= 0) return answer(`**${clean(w.name)}** holds ${one(has(w))} already, so ${one(goal)} is reached.`);
    const each = Math.ceil(togo / n), pays = Math.max(0, into(w)), more = each - pays, spare = free();
    return answer(`Put **${one(each)}** a month into **${clean(w.name)}** to have ${one(goal)} by the end of ${monthName(until)}.\n${line("In it today", one(has(w)))}\n${line("To go", `${one(togo)} in ${lasts(n)}`)}${pays > 0 ? `\n${line("You usually put in", `${one(pays)} a month`)}` : ""}\n\n${more <= 0 ? "You are on the way already: what you usually put in is enough." : inUnit(w, more) <= spare ? `**This fits.** About ${show(spare)} is left in a usual month after everything you already put aside, and this takes ${one(more)} more.` : `**This is more than is usually left.** It takes ${one(more)} more a month, and about ${show(Math.max(0, spare))} is left in a usual month.`}`);
  }

  // ---- Which debt first ----
  const order = said.match(FIRST);
  if (order) {
    const owed = open.filter((w) => w.kind === "debt" && has(w) < -0.004), two = [order[1], order[2]].map((words) => walletsIn(words, owed));
    if (two.some((x) => x.length !== 1) || two[0][0] === two[1][0]) return null;
    const list = two.map(([w]) => w), small = [...list].sort((a, b) => inUnit(b, has(b)) - inUnit(a, has(a)))[0];
    return answer(`Pay the one with the **higher interest rate** first, and keep up the usual payment on the other. That costs you least. Barakah doesn't keep interest rates, so look on each statement.\n${list.map((w) => { const pays = flow(w).put; return line(w.name, `${money(w.currency, -has(w))} owed${pays > 0 ? `, ${money(w.currency, pays)} a month paid now` : ", no payment in a usual month"}`); }).join("\n")}\n\nIf the rates are about the same, or there is no interest, clear **${clean(small.name)}** first. It is the smaller one, so it is gone soonest.`);
  }
  return null;
}
