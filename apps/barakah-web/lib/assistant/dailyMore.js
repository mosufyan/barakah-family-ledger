/**
 * More that a person asks of their own Daily: where most of it goes, what repeats, what is due next,
 * how one thing could cost less, and what they will have by a date. All worked out here from their own book.
 */
import { categoryOf, GROWS, moneyText, walletOf } from "../../src/daily/book.js";
import { daysBetween, monthLength } from "../../src/daily/day.js";
import { spanName } from "../../src/daily/report.js";
import { MONTH_NAMES, monthBack, monthName, monthShort, NEEDED } from "./insights.js";
import { amountSaid, amountsSaid } from "./amountSaid.js";
import { usualMonth } from "./usualMonth.js";
import { xyChart } from "./yearChart.js";

const TOP = /\b(?:top|biggest|largest|highest|main)\b(?:\s+[\w']+){0,3}\s+categor(?:y|ies)\b|\b(?:which|what) categor(?:y|ies)\b.*\b(?:most|biggest|highest|largest|top)\b|\bwhat do i spend (?:the )?most on\b|\bwhere (?:does|did|do|is) (?:most of )?my money (?:go|going)\b/i;
const REPEATS = /\b(?:repeating|recurring|regular|repeated) (?:\w+ )?(?:transactions?|payments?|bills?|expenses?|costs?|charges?)\b|\bwhat (?:repeats|bills do i (?:have|pay))\b/i;
const NEXT = /\bwhen(?:'s| is| are| will)? (?:my |the )?(?:next )?(.+?)(?: (?:payments?|bills?))?(?: (?:next )?(?:due|be due|coming))?\s*[?.!]*$/i;
const LESS = /\b(?:spend less|save(?: some| more)?(?: money)?|cut (?:back|down)|cut|reduce|lower|bring down)\b(?: (?:my|the|our))?(?: (?:spending|costs?|bills?|expenses))?(?: (?:on|for))?(?: (?:my|the))? (.+?)(?: (?:costs?|bills?|spending|expenses))?\s*[?.!]*$/i;
const BY = new RegExp(`\\bhow much (?:money )?(?:will|would|could) i have\\b.*?\\bby\\b(?: the)?(?: end of)? (?:(${MONTH_NAMES.join("|")}),? )?(20\\d\\d)\\b`, "i");
const EACH = /\bhow much (?:can|could|should) i (?:save|put aside|set aside)(?: (?:each|every|a|per) month| monthly)?\s*[?.!]*$/i;

const GROWN = /\bhow (?:are|have|is|did) my investments? (?:doing|going|performing|performed|done|grown?)\b|\bhow (?:much|well) (?:have|has|did|are|is) my (?:investments?|portfolio|stocks?|funds?) (?:grown?|gained?|made|earned|returned|doing|done)\b|\b(?:returns?|growth|gains?|profit) (?:on|of|from|in) my (?:investments?|portfolio|stocks?|funds?|index funds?)\b/i;

const THAN = /\bmore (?:money )?on (.+?) than (?:on )?(?:my |the )?(.+?)(?= (?:this|last|in|so far)\b|\s*[?.!]*$)/i;
const SHARE = /\b(?:rent|mortgage|emi)\b (?:is|of|costs?)(?: about| around)? \D{0,3}\d.*\b(?:too much|income|salary|ok(?:ay)?|high)\b/i;
const STRETCH = /\b(?:have|got|only) (?:only )?\D{0,3}\d[\d,]*(?: \w+)? left\b.*\b\d{1,2} days?\b/i;
const WEEKDAY = /\b(?:which|what) days?(?: of the week)?\b.*\b(?:spen[dt]|expensive|most|least)\b|\b(?:spen[dt]\w*)\b.*\b(?:by|each|per) (?:day of the week|weekday)\b|\bweekends?\b.*\bweekdays?\b|\bweekdays?\b.*\bweekends?\b/i;
const WALLETS = /\b(?:spen[dt]\w*|expens\w*)\b.*\b(?:by|per|from each|in each|for each|across) (?:my )?wallets?\b|\bwhich wallet\b.*\bspen[dt]\b/i;
const MIX = /\b(?:split|mix|divided|breakdown|share)\b.*\b(?:wallets?|stocks?|gold|cash|savings?|investments?|net worth)\b.*\b(?:and|vs|versus|or)\b|\bhow much is in my savings and investments\b/i;
const CAR = /\bcan i (?:actually |really )?afford\b.*\b(?:a|per|each|every) (?:month|week|year)\b|\bcan i (?:actually |really )?afford\b.*\bmonthly\b|\bis (?:a |an |my )?\p{Sc}?\s?\d[\d,]*(?: (?:dollars?|rupees?))? (?:a month |for )?(?:rent|mortgage|emi) too (?:much|high)\b/iu;
const SHORT = /\b(?:any|which|what) months?\b.*\b(?:spen[dt]|spending) (?:was |were )?more than (?:i |my )?(?:earn(?:ed)?|made|make|income|came in|got)\b|\b(?:spen[dt]|spending) more than (?:i |my )?(?:earn(?:ed)?|made|make|income|came in|got)\b.*\b(?:any|which|what) months?\b/i;
const GREW = /\b(?:which|what) (?:\w+ )?categor(?:y|ies)\b.*\b(?:grew|grown|grow|went up|gone up|increased?|rose|risen|crept up|explain)\b/i;
const DEARER = /\bif (?:my |the |our )?([\p{L}][\p{L} ]*?) (?:go(?:es)?|went) up (?:by )?(?:about )?(?:\p{Sc} ?)?\d/iu;
/** What a usual month costs, with no time, country or kind of spending said: the one rule answers it. An "average" keeps its own months. */
const USUALLY = /^\W*(?:(?:how much|what) (?:do|does|would) i (?:usually|normally|typically) spend(?: (?:in|on|for|during))?(?: (?:a|an|each|every|per|one))? month(?:ly)?|(?:how much|what) do i spend (?:in|during|on) an? (?:usual|normal|typical|ordinary) month|(?:what(?:'s|’s| is) )?my (?:usual|normal|typical) (?:month|monthly (?:spending|expenses|costs?)|spending (?:a|per|each) month))\W*$/i;
const NO_ONCE = /\bone[- ]?(?:offs?|times?)\b|\bbig (?:one|purchase)s?\b/i;
const ORDER = /\b(?:which|what) (?:debt|loan|card|credit card)s?\b.*\bfirst\b|\bpay(?:ing)? (?:off|down) .*\b(?:or|before|versus|vs)\b.*\b(?:sav\w+|invest\w*)\b|\b(?:save|invest) .*\b(?:or|before|versus|vs)\b.*\bpay(?:ing)? (?:off|down)\b/i;

/** Which of these a question is, if any. */
export function asksMore(message) {
  const said = String(message || "");
  if (/\bzakat\b/i.test(said) || /\b(?:add|delete|remove|change|edit)\b/i.test(said)) return "";
  if (GREW.test(said)) return "grew";
  if (ORDER.test(said)) return "order";
  if (THAN.test(said) && !/\b(?:last|this|next|usual|before|normal|i (?:earn|make|get))\b|\b20\d\d\b/i.test(said.match(THAN).slice(1, 3).join(" "))) return "than";
  if (/\b(?:usual\w*|most|least|weekends?|by|each|per)\b/i.test(said) && WEEKDAY.test(said) && !/\b(?:which|what) days?\b(?! of the week| do| did).*\bmonth\b/i.test(said)) return "weekday";
  if (WALLETS.test(said)) return "wallets";
  if (MIX.test(said) && !/\b(?:spen[dt]\w*|expens\w*|budget|needs?|family|our)\b/i.test(said)) return "mix";
  if (SHARE.test(said)) return "share";
  if (STRETCH.test(said)) return "stretch";
  if (GROWN.test(said)) return "grown";
  if (TOP.test(said) && !/\b(?:how (?:can|do|could|should)|spend less|save|cut)\b/i.test(said)) return "top";
  if (REPEATS.test(said)) return "repeats";
  if (/\bnext\b.*\b(?:payments?|bills?|due)\b|\b(?:payments?|bills?|rent)\b.*\bdue\b/i.test(said) && NEXT.test(said)) return "next";
  if (BY.test(said)) return "by";
  if (EACH.test(said) && !/\d/.test(said)) return "each";
  if (CAR.test(said) && /\d/.test(said)) return "bear";
  if (DEARER.test(said) && !/\b(?:income|salary|pay|rate)\b/i.test(said.match(DEARER)[1])) return "dearer";
  if (SHORT.test(said)) return "short";
  if (USUALLY.test(said)) return "usual";
  if (NO_ONCE.test(said) && /\b(?:average|usual|usually|normal|normally|typical)\b/i.test(said)) return "usual";
  if (/\b(?:how (?:can|do|could|should|to)|ways?|tips|help|ideas|can (?:i|we))\b/i.test(said) && !/\d{2,}|\bhow much\b|\b(?:each|every|a|per) (?:month|year)\b/i.test(said) && !/^(?:costs?|expenses?|spending|bills?|money|things?|everything)\b/i.test(said.match(LESS)?.[1] || "") && LESS.test(said)) return "less";
  return "";
}

const safe = (name) => String(name || "Other").replace(/[*"`\n[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40) || "Other";
const OFTEN = { day: ["every day", 365 / 12], weekday: ["every weekday", 261 / 12], week: ["every week", 52 / 12], week2: ["every second week", 26 / 12], week4: ["every fourth week", 13 / 12], month: ["every month", 1], month2: ["every second month", 1 / 2], month3: ["every third month", 1 / 3], month6: ["every six months", 1 / 6], year: ["every year", 1 / 12] };
const day = (d) => spanName({ start: d, end: d });

/** What seems to repeat though nobody set it to: the same thing in each of the last three whole months, once a month, for about the same. */
function seen(book, sums, today) {
  const months = [3, 2, 1].map((n) => monthBack(today.slice(0, 7), n));
  const by = new Map();
  for (const e of book.entries) {
    if (e.type !== "expense" || e.bill || !sums.hasCounted(e) || !(months.includes(e.date.slice(0, 7)) || e.date.slice(0, 7) === today.slice(0, 7))) continue;
    const name = e.note?.trim() || categoryOf(book, e.category)?.name || "Other", key = `${e.category} ${name.toLowerCase()}`;
    by.set(key, { name, list: [...(by.get(key)?.list || []), e] });
  }
  return [...by.values()].flatMap(({ name, list }) => {
    const past = months.map((m) => list.filter((e) => e.date.startsWith(m)));
    if (past.some((x) => x.length !== 1)) return [];
    const worth = past.map(([e]) => sums.worth(e)), each = worth.reduce((a, b) => a + b, 0) / 3;
    if (!(each > 0) || Math.max(...worth) > each * 1.25 || Math.min(...worth) < each * 0.75) return [];
    // The same day of the month, or the last day of a shorter one.
    const latest = list.reduce((a, e) => (e.date > a ? e.date : a), ""), on = Number(past[2][0].date.slice(8)), after = monthBack(latest.slice(0, 7), -1);
    const next = `${after}-${String(Math.min(on, monthLength(Number(after.slice(0, 4)), Number(after.slice(5))))).padStart(2, "0")}`;
    return [{ name: safe(name), each, a: each, often: "about once a month", next, sure: false, category: list[0].category }];
  });
}

function repeating(book, sums, today) {
  const set = book.bills.filter((b) => b.type === "expense").map((b) => {
    const [often, times] = OFTEN[b.repeats] || ["", 1], worth = sums.convert(b.amount, walletOf(book, b.wallet)?.currency ?? sums.currency, sums.currency);
    return { name: safe(b.note?.trim() || categoryOf(book, b.category)?.name), each: worth, a: worth * times, often, next: b.next, sure: true, category: b.category };
  });
  const names = new Set(set.map((x) => x.name.toLowerCase()));
  return [...set, ...seen(book, sums, today).filter((x) => !names.has(x.name.toLowerCase()))].sort((x, y) => y.a - x.a);
}

/**
 * @param {string} text the question, with any country taken out
 * @param {{ book: object, sums: object, today: string, place: string, money: (n: number) => string, months: object,
 *   answer: (words: string) => object, takeSpan: Function, whatAbout: Function, pie: Function }} given
 */
export function readMore(text, { book, sums, today, place, money, months, answer, takeSpan, whatAbout, pie }) {
  const kind = asksMore(text);
  const convert = (n, from, to) => sums.convert(n, from, to);
  /** An amount in other money, or for a week or a year, is shown as it was said too. */
  const asSaid = (x) => (x.code !== sums.currency || (x.each && x.each !== "month") ? `\n_${moneyText(x.code, x.said)}${x.each && x.each !== "month" ? ` a ${x.each}` : ""} is about ${money(x.monthly)}${x.each && x.each !== "month" ? " a month" : ""}${x.code !== sums.currency ? " at today's rate" : ""}._` : "");
  const unclear = (x) => (!x || !Number.isFinite(x.monthly) ? answer(`How much is it in ${sums.currency}? Ask again with the amount, for example “450 a month”.`) : x.many ? answer("I see more than one amount there. Ask again with the one to work out, or with their total, for example “450 a month”.") : null);
  if (!kind) return null;
  const usual = usualMonth({ ...months, today, single: true });
  const whole = (n) => money(Math.round(n)).replace(/[.,]00(?![\d.,])/, "");

  if (kind === "grew") {
    // This year so far beside the same months a year before, so a year that is not over is not made to look small.
    const year = Number(today.slice(0, 4)), one = Number(text.match(/\b(20\d\d)\b/)?.[1]) || year - 1, base = one < year ? one : year - 1;
    const upTo = today.slice(5, 7), of = (y) => { const by = new Map(); for (const x of months.spent) if (x.month >= `${y}-01` && x.month <= `${y}-${upTo}`) by.set(safe(x.name), (by.get(safe(x.name)) || 0) + x.amount); return by; };
    const [was, is] = [of(base), of(year)];
    if (!was.size || !is.size) return answer(`I need spending in both ${base} and ${year} to compare them.`);
    const up = [...new Set([...was.keys(), ...is.keys()])].map((name) => ({ name, a: was.get(name) || 0, b: is.get(name) || 0 })).filter((x) => x.b - x.a > 0.004).sort((x, y) => (y.b - y.a) - (x.b - x.a));
    const until = `January to ${MONTH_NAMES[Number(upTo) - 1]}`;
    if (!up.length) return answer(`Nothing went up${place}: no category cost more in ${year} than in ${base}, ${until}.`);
    const top = up.slice(0, 5), chart = xyChart({ title: "How much more", years: top.map((x) => x.name.slice(0, 12)), yLabel: sums.currency, series: [{ values: top.map((x) => x.b - x.a) }] });
    return answer(`**${top[0].name}** went up the most${place}: **${money(top[0].b - top[0].a)}** more in ${year} than in ${base}, ${until}.\n${top.map((x) => `- **${x.name}:** ${money(x.a)} to ${money(x.b)}, ${money(x.b - x.a)} more${x.a > 0 ? ` (${Math.round(((x.b - x.a) / x.a) * 100)}%)` : ""}`).join("\n")}\n_This month is not over, so it may still go up._\n\n${chart}`);
  }
  if (kind === "dearer") {
    const base = usual.months;
    const wanted = text.match(DEARER)[1].trim(), { category, group, about } = whatAbout(book, `spend on ${wanted}`, "expense", "on");
    const named = new Set([category?.name, ...(group ? book.categories.filter((c) => c.group === group.id).map((c) => c.name) : [])].filter(Boolean));
    const now = usual.spent.rows.filter((x) => named.has(x.name)).reduce((a, x) => a + x.amount, 0) / usual.spent.count, spends = usual.out, earns = usual.came;
    if (!base.length || !about || !(now > 0)) return answer(`I found nothing for “${safe(wanted)}” in your last 6 months, so I can't work out what a rise would do.`);
    const part = text.match(/up (?:by )?(?:about )?\D{0,2}(\d[\d,]*(?:\.\d+)?)\s*(?:%|per\s?cent\b)/i), [by] = part ? [] : amountsSaid(text.slice(text.search(/\bup\b/i)), sums.currency, convert);
    if (!part && unclear(by)) return unclear(by);
    const more = part ? (now * Number(part[1].replace(/,/g, ""))) / 100 : by.monthly;
    const left = earns - spends;
    return answer(`${safe(wanted)[0].toUpperCase()}${safe(wanted).slice(1)} would cost about **${money(more)}** more a month, or ${money(more * 12)} a year: ${money(now)} now, ${money(now + more)} then.\nYou would have about **${money(left - more)}** left in a usual month instead of ${money(left)}.${part ? "" : asSaid(by)}\n\n${xyChart({ title: "Left each month", years: ["Now", "After"], yLabel: sums.currency, series: [{ values: [left, left - more] }] })}`);
  }
  if (kind === "short") {
    const { span, name } = /\b(?:years?|20\d\d|last|past|this)\b/i.test(text) ? takeSpan(text, book, today) : takeSpan("this year", book, today);
    const at = [...new Set([...months.earned, ...months.spent].map((x) => x.month))].filter((m) => m >= span.start.slice(0, 7) && m <= span.end.slice(0, 7)).sort();
    const of = (rows, m) => rows.filter((x) => x.month === m).reduce((a, x) => a + x.amount, 0);
    const over = at.filter((m) => of(months.spent, m) > of(months.earned, m) + 0.004);
    if (!at.length) return answer(`There is nothing in your Daily ${name}.`);
    return answer(`${over.length ? `Yes, in **${over.length}** of ${at.length} months ${name}${place} you spent more than you earned:\n${over.map((m) => `- **${monthName(m)}:** ${money(of(months.spent, m) - of(months.earned, m))} more, ${money(of(months.spent, m))} spent and ${money(of(months.earned, m))} earned`).join("\n")}` : `No. In every month ${name}${place} you earned at least what you spent.`}${at.length > 1 ? `\n\n${xyChart({ title: "Spent and earned", years: at.map(monthShort), yLabel: sums.currency, series: [{ values: at.map((m) => of(months.spent, m)) }, { kind: "line", values: at.map((m) => of(months.earned, m)) }] })}\n\n_Bars show spending; the line shows income._` : ""}`);
  }
  if (kind === "bear") {
    // One more payment each month, or a rent, beside what usually comes in and goes out.
    const one = amountSaid(text, sums.currency, convert);
    if (unclear(one)) return unclear(one);
    const each = one.monthly;
    const { came, left } = usual;
    if (!(came > 0) || !(each > 0)) return answer("I need at least one whole month with income in Daily to work that out.");
    if (/\b(?:rent|mortgage|emi)\b/i.test(text) && /\btoo (?:much|high)\b/i.test(text)) {
      const part = (each / came) * 100;
      return answer(`${part > 30 ? "It is on the high side" : "It looks fine"}: **${money(each)}** is **${part.toFixed(1)}%** of the ${whole(came)} you usually earn a month. A common guide is to keep a home under 30%, which is ${whole(came * 0.3)}.${asSaid(one)}${pie("Of a usual month's income", [{ name: "This", amount: Math.min(each, came) }, { name: "Everything else", amount: Math.max(0, came - each) }])}`);
    }
    return answer(`${left >= each ? "Yes" : "Not from what is left now"}. In a usual month you have about **${whole(left)}** left${place}: ${whole(came)} comes in and ${whole(came - left)} goes out.\n${left >= each ? `Paying **${money(each)}** a month leaves about **${whole(left - each)}**, or ${whole(each * 12)} less in a year.` : `**${money(each)}** a month is ${whole(each - left)} more than that.`}${asSaid(one)}\n\n${xyChart({ title: "Left over in a usual month", years: ["Now", "After"], yLabel: sums.currency, series: [{ values: [Math.max(0, left), Math.max(0, left - each)] }] })}`);
  }
  if (kind === "usual") {
    const base = usual.months, { once, odd } = usual.spent;
    if (!base.length || !(usual.out > 0)) return answer("I need at least one whole month in Daily to say what is usual.");
    const of = (m) => months.spent.filter((x) => x.month === m && !once.has(x)).reduce((a, x) => a + x.amount, 0);
    return answer(`You usually spend about **${money(usual.out)}** a month${place}, over the last ${base.length === 1 ? "whole month" : `${base.length} whole months`}.${odd ? ` ${monthName(odd)} was unlike the rest, so it is left out.` : ""}${once.size ? `\n\n### Left out as one-time\n${[...once].slice(0, 5).map((x) => `- **${safe(x.note || x.name)}:** ${money(x.amount)}`).join("\n")}` : "\nI found no large one-time purchases to leave out."}${base.length > 1 ? `\n\n${xyChart({ title: "Month by month, without one-time purchases", years: base.map(monthShort), yLabel: sums.currency, series: [{ values: base.map(of) }] })}` : ""}`);
  }
  if (kind === "top") {
    const { span, name } = takeSpan(text, book, today);
    const slices = sums.slices(sums.entriesIn(span).filter(sums.hasCounted), "expense").flatMap((g) => g.parts).sort((a, b) => b.amount - a.amount).filter((x) => x.amount > 0);
    const total = slices.reduce((n, x) => n + x.amount, 0);
    if (!slices.length) return answer(`You spent nothing in Daily ${name}${place}.`);
    const most = Math.min(12, Math.max(1, Number(text.match(/\btop (\d{1,2})\b/i)?.[1]) || 5));
    return answer(`You spent the most on **${safe(slices[0].name)}** in Daily ${name}${place}: **${money(slices[0].amount)}**, ${((slices[0].amount / total) * 100).toFixed(1)}% of ${money(total)}.\n${slices.slice(0, most).map((x, i) => `${i + 1}. **${safe(x.name)}:** ${money(x.amount)}, ${((x.amount / total) * 100).toFixed(1)}%`).join("\n")}${pie("Where your Daily money went", slices)}`);
  }

  if (kind === "order") {
    const rates = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(?:%|percent\b)/g)].map((m) => Number(m[1])).filter((n) => n < 200).sort((a, b) => b - a);
    const all = sums.balances(), owed = book.wallets.filter((w) => w.kind === "debt" && Math.abs(all.get(w.id) || 0) > 0.004).map((w) => ({ name: safe(w.name), n: Math.abs(sums.convert(all.get(w.id), w.currency, sums.currency)) })).sort((a, b) => a.n - b.n);
    return answer(`${rates.length > 1 && rates[0] > rates[1] ? `Pay the **${rates[0]}%** one first, then the ${rates[1]}% one.` : "Pay the debt with the **highest interest** first."} It costs you the most each month.\n\n1. Pay the smallest amount due on every debt, so none is late.\n2. Keep about one month of spending ready, so a surprise doesn't become new debt.\n3. Put everything extra on the one with the highest interest. When it is gone, move that money to the next.\n4. Then build 3 to 6 months of spending, and invest after that.${owed.length ? `\n\n### What you owe in Daily\n${owed.map((x) => `- **${x.name}:** ${money(x.n)}`).join("\n")}` : ""}\n\n_This is a general rule. Barakah doesn't know your interest rates unless you say them. Ask “How long to pay off $8,000 at 22% paying $300 a month?” to see a plan._`);
  }

  if (kind === "than") {
    const { span, name, rest } = takeSpan(text, book, today), [, a, b] = rest.match(THAN) || text.match(THAN);
    const list = sums.entriesIn(span).filter((e) => e.type === "expense" && sums.hasCounted(e));
    const [x, y] = [a, b].map((thing) => { const about = whatAbout(book, `on ${thing}`, "expense"); return { label: about.label, n: list.filter(about.fits).reduce((n, e) => n + sums.worth(e), 0) }; });
    // A thing that is nowhere in these records is not a thing that cost nothing.
    const none = [x, y].filter((z) => !(z.n > 0));
    if (none.length) return answer(`I found nothing for ${none.map((z) => `“${safe(z.label).replace(/[“”]/g, "")}”`).join(" or ")} in Daily ${name}${place}, so there is nothing to compare. It may be under another name.${none.length === 1 ? `\n- ${[x, y].find((z) => z.n > 0).label}: **${money([x, y].find((z) => z.n > 0).n)}**` : ""}`);
    const gap = x.n - y.n;
    return answer(`${gap > 0.004 ? "Yes" : gap < -0.004 ? "No" : "The same"}. In Daily ${name}${place}:\n- ${x.label}: **${money(x.n)}**\n- ${y.label}: **${money(y.n)}**${Math.abs(gap) > 0.004 ? `\n\nYou spent ${money(Math.abs(gap))} more on ${gap > 0 ? x.label : y.label}.` : ""}${pie(`${safe(x.label)} and ${safe(y.label)}`.slice(0, 40), [{ name: x.label, amount: x.n }, { name: y.label, amount: y.n }].filter((s) => s.amount > 0))}`);
  }
  if (kind === "weekday") {
    const looked = takeSpan(text, book, today), now = today.slice(0, 7), short = looked.assumed;
    const first = book.entries.reduce((a, e) => (e.date < a ? e.date : a), today);
    const from = short ? `${monthBack(now, 6)}-01` : looked.span.start, end = short ? today : looked.span.end < today ? looked.span.end : today, start = from > first ? from : first;
    // Rent falls on whatever day it is due, so what repeats says nothing about habits.
    const fixed = new Set(repeating(book, sums, today).map((x) => x.name.toLowerCase()));
    const list = sums.entriesIn({ start, end }).filter((e) => e.type === "expense" && sums.hasCounted(e) && !fixed.has(safe(e.note?.trim() || categoryOf(book, e.category)?.name).toLowerCase()));
    // One sofa would make its day look dear for months, so a single large purchase is left out.
    const sum = list.reduce((n, e) => n + sums.worth(e), 0), large = list.length > 7 ? list.filter((e) => sums.worth(e) > sum * 0.2) : [];
    for (const e of large) list.splice(list.indexOf(e), 1);
    if (!list.length) return answer(`There is not enough in your Daily${place} to see a pattern by day yet.`);
    const names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], at = (d) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7;
    const days = daysBetween(start, end) + 1, times = names.map((_, i) => Math.floor(days / 7) + ((i - at(start) + 7) % 7 < days % 7 ? 1 : 0));
    const spent = names.map((_, i) => list.filter((e) => at(e.date) === i).reduce((n, e) => n + sums.worth(e), 0)), each = spent.map((n, i) => n / Math.max(1, times[i]));
    const span = `${day(start)} to ${day(end)}`, chart = `\n\n${xyChart({ title: "A usual day", years: names.map((n) => n.slice(0, 3)), yLabel: sums.currency, series: [{ values: each.map((n) => Math.round(n * 100) / 100) }] })}`;
    const note = `\n\n_From ${span}, without payments that repeat, such as rent${large.length ? `, and ${large.length === 1 ? "one large purchase" : `${large.length} large purchases`}` : ""}._`;
    if (/\bweekends?\b/i.test(text)) {
      const mean = (ids) => ids.reduce((n, i) => n + spent[i], 0) / Math.max(1, ids.reduce((n, i) => n + times[i], 0)), [week, end2] = [mean([0, 1, 2, 3, 4]), mean([5, 6])];
      return answer(`You spend about **${money(end2)}** on a weekend day${place} and **${money(week)}** on a weekday, so ${Math.abs(end2 - week) < 0.01 ? "both are the same" : `${end2 > week ? "weekends" : "weekdays"} cost ${money(Math.abs(end2 - week))} more a day`}.${chart}${note}`);
    }
    const low = /\b(?:least|lowest|cheapest)\b/i.test(text), pick = each.indexOf(low ? Math.min(...each) : Math.max(...each));
    return answer(`You spend the ${low ? "least" : "most"} on **${names[pick]}s**${place}: about **${money(each[pick])}** a day.\n${names.map((n, i) => `- ${n}: ${money(each[i])}`).join("\n")}${chart}${note}`);
  }
  if (kind === "wallets") {
    const { span, name } = takeSpan(text, book, today), by = new Map();
    for (const e of sums.entriesIn(span)) if (e.type === "expense" && sums.hasCounted(e)) by.set(e.wallet, (by.get(e.wallet) || 0) + sums.worth(e));
    const list = [...by].map(([id, amount]) => ({ name: safe(walletOf(book, id)?.name), amount })).filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount);
    if (!list.length) return answer(`You spent nothing in Daily ${name}${place}.`);
    return answer(`You spent **${money(list.reduce((n, x) => n + x.amount, 0))}** in Daily ${name}${place}, by wallet:\n${list.map((x) => `- **${x.name}:** ${money(x.amount)}`).join("\n")}${pie("Spent from each wallet", list)}`);
  }
  if (kind === "mix") {
    const all = sums.balances(), of = (w) => (GROWS.includes(w.kind) ? "Investments" : w.kind === "savings" ? "Savings" : w.kind === "debt" ? "" : "Cash and spending"), by = new Map();
    for (const w of book.wallets) if (of(w)) by.set(of(w), (by.get(of(w)) || 0) + sums.convert(all.get(w.id) || 0, w.currency, sums.currency));
    const list = [...by].map(([name, amount]) => ({ name, amount })).filter((x) => x.amount > 0.004).sort((a, b) => b.amount - a.amount), total = list.reduce((n, x) => n + x.amount, 0);
    const below = [...by].filter(([, amount]) => amount < -0.004), net = total + below.reduce((n, [, amount]) => n + amount, 0);
    if (!list.length) return answer(below.length ? `Your wallets${place} are **${money(-net)}** below zero in all.` : `Your Daily wallets${place} hold nothing yet.`);
    return answer(`Your wallets${place} hold **${money(net)}** today${below.length ? `, after ${below.map(([name, amount]) => `${name} at ${money(amount)}`).join(" and ")}` : ""}:\n${list.map((x) => `- **${x.name}:** ${money(x.amount)}, ${((x.amount / total) * 100).toFixed(1)}%`).join("\n")}${/\bgold\b/i.test(text) ? "\n\nGold is kept on the Zakat page. Ask “how much gold do we have?”." : ""}${pie("What your wallets hold", list)}`);
  }
  if (kind === "stretch") {
    const one = amountSaid(text, sums.currency, convert);
    if (unclear(one)) return unclear(one);
    const left = one.amount, days = Number(text.match(/\b(\d{1,2}) days?\b/i)[1]);
    return answer(`${money(left)} for ${days} days is **${money(left / Math.max(1, days))}** a day, or about ${money((left / Math.max(1, days)) * 7)} a week.\n\n- Pay the bills due in these days first, and share out what is left.\n- Buy groceries once, from a list, and cook at home.\n- Leave anything that can wait for the next income.`);
  }

  if (kind === "grown") {
    const all = sums.balances(), held = book.wallets.filter((w) => GROWS.includes(w.kind) && (!w.archived || all.get(w.id)));
    if (!held.length) return answer(`Your Daily${place} has no wallet for investments yet. Add one of the kind Investments or Retirement, and I can follow it.`);
    const worth = (w) => sums.convert(all.get(w.id) || 0, w.currency, sums.currency), total = held.reduce((n, w) => n + worth(w), 0);
    const year = today.slice(0, 4), put = months.invested.filter((x) => x.month.startsWith(year)), sum = put.reduce((n, x) => n + x.amount, 0);
    const at = Array.from({ length: Number(today.slice(5, 7)) }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
    return answer(`Your investment wallets${place} hold **${money(total)}** today:\n${held.map((w) => `- **${safe(w.name)}:** ${money(worth(w))}`).join("\n")}\n\nYou put in **${money(sum)}** in ${year}, about ${money(sum / at.length)} a month.${at.length > 1 && sum ? `\n\n${xyChart({ title: "Put in each month", years: at.map(monthShort), yLabel: sums.currency, series: [{ values: at.map((m) => Math.max(0, put.filter((x) => x.month === m).reduce((n, x) => n + x.amount, 0))) }] })}` : ""}\n\n_Daily follows what you put in and take out, not market prices, so it can't say what they gained or lost._`);
  }

  if (kind === "repeats" || kind === "next") {
    const all = repeating(book, sums, today);
    if (kind === "next") {
      const about = whatAbout(book, `on ${text.match(NEXT)?.[1].replace(/\b(?:my|the|next)\b/gi, " ").trim() || ""}`, "expense");
      const fits = all.filter((x) => !about.about || about.fits({ type: "expense", category: x.category, note: x.name })).filter((x) => x.next > today).sort((x, y) => (x.next < y.next ? -1 : 1));
      if (!fits.length) return answer(`I can't tell when ${about.about ? `${about.label} is` : "a payment is"} next${place}. Set it to repeat in Daily and I will know its day.`);
      const [one] = fits, days = daysBetween(today, one.next);
      return answer(`${one.sure ? "" : "Probably "}**${day(one.next)}**${days > 0 ? `, in ${days} day${days === 1 ? "" : "s"}` : ""}: ${one.name}, ${one.sure ? "" : "about "}**${money(one.each)}**.${one.sure ? "" : "\n\n_It isn't set to repeat in Daily. This is from the day you paid it in the last three months._"}`);
    }
    if (!all.length) return answer(`Nothing repeats in your Daily${place} yet, and I found nothing you paid once in each of the last three months.`);
    const a = all.reduce((n, x) => n + x.a, 0);
    const lines = (list) => list.map((x) => `- **${x.name}:** ${money(x.each)} ${x.often}, ${x.next < today ? "expected" : "next"} ${day(x.next)}`).join("\n");
    const [set, found] = [all.filter((x) => x.sure), all.filter((x) => !x.sure)];
    return answer(`Your repeating payments${place} come to about **${money(a)}** a month, or ${money(a * 12)} a year.${set.length ? `\n\n### Set to repeat\n${lines(set)}` : ""}${found.length ? `\n\n### Paid once a month lately\n${lines(found.slice(0, 12))}` : ""}${pie("What repeats each month", all.map((x) => ({ name: x.name, amount: x.a })))}`);
  }

  const now = today.slice(0, 7);
  const base = usual.months;
  const TOO_NEW = "I need at least one whole month in your Daily for this. Ask me again next month.";

  if (kind === "share") {
    // The amount after "rent" is the rent; the larger other one is the income.
    const all = amountsSaid(text, sums.currency, convert), at = text.search(/\b(?:rent|mortgage|emi)\b/i);
    if (all.some((x) => !Number.isFinite(x.monthly))) return unclear(null);
    const paid = all.find((x) => x.at > at), others = all.filter((x) => x !== paid), said = others.length ? others.reduce((a, x) => (x.monthly > a.monthly ? x : a)) : null;
    const rent = paid?.monthly, income = said ? said.monthly : usual.came;
    if (!rent || !(income > 0)) return null;
    // 90,000 beside a rent of 1,500 is nearly always a year's pay.
    if (said && (rent > income || (rent / income < 0.05 && !said.each))) return answer(`Is ${money(said.amount)} for a month or for a year? Ask again with “a month” or “a year” after each amount.`);
    const share = rent / income;
    return answer(`${money(rent)} is **${(share * 100).toFixed(1)}%** of ${said ? "the" : "your usual"} ${money(income)} a month.${asSaid(paid)}${said ? asSaid(said) : ""}\n\n${share > 0.4 ? "That is high." : share > 0.3 ? "That is a little high." : "That is within the usual guide."} A common guide is up to 30% of income for housing, which here is ${money(income * 0.3)}. ${share > 0.3 ? `Yours is ${money(rent - income * 0.3)} above it.` : ""}`.trim());
  }

  if (kind === "less") {
    const about = whatAbout(book, `on ${text.match(LESS)[1]}`, "expense");
    if (!about.about || about.noted) return null;
    const list = book.entries.filter((e) => e.type === "expense" && sums.hasCounted(e) && base.includes(e.date.slice(0, 7)) && about.fits(e));
    if (!base.length) return answer(TOO_NEW);
    if (!list.length) return answer(`There is nothing for ${about.label} in your Daily${place} in the last ${base.length} months, so there is nothing to cut.`);
    const by = base.map((m) => list.filter((e) => e.date.startsWith(m)).reduce((n, e) => n + sums.worth(e), 0));
    const total = by.reduce((n, x) => n + x, 0), each = total / base.length, count = list.length / base.length, one = total / list.length, low = Math.min(...by.filter((x) => x > 0));
    const needed = NEEDED.test(safe(about.label));
    const places = new Map();
    for (const e of list) if (e.note?.trim()) places.set(e.note.trim(), (places.get(e.note.trim()) || 0) + sums.worth(e));
    const top = [...places].sort((a, b) => b[1] - a[1]).slice(0, 3);
    const ideas = [
      count >= 3 ? `One in four fewer purchases saves about **${whole(each * 0.25)}** a month. You buy about ${Math.round(count)} times a month, ${money(one)} each.` : "",
      low < each * 0.95 ? `Keep every month at your lowest, ${money(low)} in ${monthName(base[by.indexOf(low)])}, and save about **${whole(each - low)}** a month.` : "",
      top.length > 1 || (top.length && top[0][1] < total) ? `Start where most of it goes: ${top.map(([n, x]) => `${safe(n)}, ${money(x)}`).join("; ")}.` : "",
      count < 3 ? "It is one or two payments a month, so compare prices or ask for a lower one. That lowers every month after it." : "",
    ].filter(Boolean);
    return answer(`You spend about **${money(each)}** a month on ${about.label}${place}, ${money(total)} in the last ${base.length === 1 ? "month" : `${base.length} months`}. A tenth less saves **${whole(each * 1.2)}** a year${needed ? ", though this is something you need" : ""}.\n\n### Ways to spend less\n${ideas.map((x) => `- ${x}`).join("\n")}${base.length > 1 ? `\n\n${xyChart({ title: "Now, and with a tenth less", years: base.map(monthShort), yLabel: sums.currency, series: [{ values: by }, { kind: "line", values: by.map(() => each * 0.9) }] })}\n\n_Bars show each month; the line shows a tenth less than usual._` : ""}`);
  }

  // What is usually left, by the one rule in usualMonth.js.
  if (!base.length) return answer(TOO_NEW);
  const { came, out, left, once, odd } = usual;
  const how = `_From the average of your last ${base.length === 1 ? "whole month" : `${base.length} whole months`}${once.size ? ", without one-time purchases" : ""}${odd ? `${once.size ? " and" : ","} without one month that was unlike the rest` : ""}._`;
  if (kind === "each") {
    if (left <= 0) return answer(`Nothing is left over in a usual month${place}: ${money(came)} comes in and ${money(out)} goes out. Saving starts with spending ${money(-left)} less.\n\n${how}`);
    return answer(`You could save up to **${whole(left)}** a month${place}: about ${whole(came)} comes in and ${whole(out)} goes out. That is ${whole(left * 12)} a year.\n\nA safer amount to fix is **${whole(left * 0.8)}** a month, which leaves ${whole(left * 0.2)} for surprises.\n\n${xyChart({ title: "Left over each month", years: base.map(monthShort), yLabel: sums.currency, series: [{ values: base.map((m) => months.earned.filter((x) => x.month === m).reduce((n, x) => n + x.amount, 0) - months.spent.filter((x) => x.month === m).reduce((n, x) => n + x.amount, 0)) }] })}\n\n${how}`);
  }
  const [, name, year] = text.match(BY);
  const until = `${year}-${String(name ? MONTH_NAMES.findIndex((x) => x.toLowerCase() === name.toLowerCase()) + 1 : 12).padStart(2, "0")}`;
  const apart = (Number(until.slice(0, 4)) - Number(now.slice(0, 4))) * 12 + Number(until.slice(5)) - Number(now.slice(5));
  if (apart <= 0) return answer(`Say a later month, such as “by ${monthName(monthBack(now, -12))}”.`);
  if (apart > 600) return answer("That is more than 50 years away. Ask me about a shorter time.");
  const has = sums.netWorth(), at = (k) => has + left * k;
  const points = [...new Set([0, 1, 2, 3, 4, 5, 6].map((k) => Math.round((apart * k) / 6)))];
  return answer(`You would have about **${whole(at(apart))}**${place} by the end of ${monthName(until)}: ${whole(has)} today, and about ${whole(left)} ${left < 0 ? "a month going out more than comes in" : "left each month"} for ${apart} month${apart === 1 ? "" : "s"}.\n\n${xyChart({ title: "What you would have", years: points.map((k) => monthShort(monthBack(now, -k))), yLabel: sums.currency, series: [{ values: points.map((k) => Math.max(0, at(k))) }] })}\n\n${how.slice(0, -1)} It leaves out any gain or loss on investments._`);
}
