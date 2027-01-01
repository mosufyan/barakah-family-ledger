/**
 * The months a question about Family is about: one, a run of them that may cross a year, or two times side by side.
 * Months are "2026-03". Pure: words in, months out. Family keeps a total a month, so nothing here is finer than that.
 */
import { holds, monthName, naming, plainWords } from "./insights.js";

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const NAME = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const YEAR = String.raw`20\d\d|(?:of )?(?:this|last) year`;
/** A month, and its year when that is said. */
const ONE = String.raw`(${NAME})\b(?:,?\s+(?:of |in )?(${YEAR})\b)?`;
const RANGE = new RegExp(String.raw`\b(?:from |between )?${ONE}\s*(?:to|through|thru|till|until|up to|and|-|–)\s*(?:the end of )?${ONE}`);
const SINCE = new RegExp(String.raw`\bsince\s+(?:the start of )?${ONE}`);
const SIDE = new RegExp(String.raw`\b(before|after|until|till|up to)\s+(?:the end of )?${ONE}(?!\s+\d)`);
/** The last day of a month: the month is over with it. */
export const endsToday = (today) => new Date(Date.parse(`${today}T00:00:00Z`) + 864e5).getUTCDate() === 1;
const SINGLE = new RegExp(String.raw`\b${ONE}`, "g");
/** "May" is also an ordinary word, so it needs a little help. */
const MAY = /\b(?:in|during|for|of|since|than|vs\.?|versus|and|to|with|against|from|between)\s+may\b|\bmay\s+(?:20\d\d|this year|last year)\b|^\s*may\b\s*[?.!,]*$/;
const SEASONS = { spring: [3, 5], summer: [6, 8], autumn: [9, 11] };

const key = (year, month) => `${year}-${String(month).padStart(2, "0")}`;
export const monthAfter = (month, n) => { const at = Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 + n; return key(Math.floor(at / 12), (at % 12) + 1); };
const numberOf = (word) => MONTHS.findIndex((m) => m.startsWith(word.slice(0, 3))) + 1;
const yearOf = (said, today) => (/this/.test(said || "") ? Number(today.slice(0, 4)) : /last/.test(said || "") ? Number(today.slice(0, 4)) - 1 : Number(said) || 0);
/** A month said without its year is the latest one that has begun. */
const latest = (month, today) => Number(today.slice(0, 4)) - (month > Number(today.slice(5, 7)) ? 1 : 0);
const named = (month) => `${MONTHS[Number(month.slice(5)) - 1].replace(/^./, (c) => c.toUpperCase())} ${month.slice(0, 4)}`;

function span(start, end) {
  const [first, last] = [named(start), named(end)];
  return { start, end, name: start === end ? first : `${start.slice(0, 4) === end.slice(0, 4) ? first.slice(0, -5) : first} to ${last}` };
}

/** How many months it covers. */
export const monthsIn = ({ start, end }) => (Number(end.slice(0, 4)) - Number(start.slice(0, 4))) * 12 + Number(end.slice(5)) - Number(start.slice(5)) + 1;

/** The run of months named in some words, or null. `today` is "2026-12-16". */
export function spanIn(text, today) {
  const now = today.slice(0, 7);
  if (/\bnext\b/.test(text)) return null;
  const few = text.match(/\b(?:last|past|previous|recent) (\d{1,2}) months\b/);
  // The last months are the finished ones. The running month counts from its last day on.
  if (few && Number(few[1]) > 0) { const last = monthAfter(now, endsToday(today) ? 0 : -1); return span(monthAfter(last, 1 - Number(few[1])), last); }
  const side = !/\b(?:will|would|save|need|afford|reach|goal|budget|by|have to|should|due|if)\b/.test(text) && text.match(SIDE);
  if (side) {
    const month = numberOf(side[2]), at = key(yearOf(side[3], today) || latest(month, today), month), jan = `${at.slice(0, 4)}-01`;
    const [start, end] = side[1] === "after" ? [monthAfter(at, 1), now] : [jan, side[1] === "before" ? monthAfter(at, -1) : at];
    return start > end ? null : span(start, end);
  }
  // Since the summer is from September: the summer itself is over.
  if (/\b(?:since|after) (?:the )?summer\b(?! (?:start|began))/.test(text)) { const year = Number(now.slice(0, 4)) - (Number(now.slice(5)) > 8 ? 0 : 1); return span(key(year, 9), now); }
  const since = text.match(SINCE);
  if (since) {
    const month = numberOf(since[1]), start = key(yearOf(since[2], today) || latest(month, today), month);
    return start > now ? null : span(start, now);
  }
  const run = text.match(RANGE);
  if (run) {
    const [a, b] = [numberOf(run[1]), numberOf(run[3])];
    const [y1, y2] = [yearOf(run[2], today), yearOf(run[4], today)];
    const last = y2 || (y1 ? y1 + (b < a ? 1 : 0) : latest(b, today));
    const [start, end] = [key(y1 || (a > b ? last - 1 : last), a), key(last, b)];
    if (start <= end) return span(start, end);
  }
  if (/\b(?:this|the current) month\b/.test(text)) return span(now, now);
  if (/\b(?:last|previous) month\b/.test(text)) return span(monthAfter(now, -1), monthAfter(now, -1));
  const one = [...text.matchAll(SINGLE)].find((m) => m[1] !== "may" || MAY.test(text));
  const year = yearOf(text.match(/\b20\d\d\b|\b(?:this|last) year\b/)?.[0], today);
  if (one) { const month = numberOf(one[1]), at = key(yearOf(one[2], today) || year || latest(month, today), month); return span(at, at); }
  const season = text.match(/\b(?:in|during|over|this|last|the) (?:the )?(spring|summer|autumn)\b/)?.[1];
  if (season) { const [from, to] = SEASONS[season], y = year || latest(from, today); return span(key(y, from), key(y, to)); }
  return null;
}

const SPLITS = [/\b(?:vs\.?|versus|than|compared (?:to|with)|against|as opposed to)(?!\w)/g, /\bwith\b/g, /\band\b/g, /\bto\b/g, /\bor\b/g];
const COMPARES = /\bcompar\w*|\bdifferen\w*|\bor\b/;
/**
 * Two times side by side: "March vs April", "more in May 2026 than in January 2024", "April and July".
 * "Between April and July" is one run of months, unless the two are to be compared.
 */
export function sidesIn(text, today) {
  const compares = COMPARES.test(text);
  for (const [i, split] of SPLITS.entries()) {
    if (i && !compares && !(i === 2 && !/\bbetween\b/.test(text))) continue;
    for (const at of text.matchAll(split)) {
      const [left, right] = [text.slice(0, at.index), text.slice(at.index + at[0].length)];
      const said = (t) => t.match(/\b20\d\d\b|\b(?:this|last) year\b/)?.[0];
      const month = (t) => { const s = spanIn(t, today); return s && !/\bsince\b/.test(t) ? s : null; };
      let [a, b] = [month(left), month(right)];
      if (a && !b && said(right)) {
        // "More in March this year than last year": the same months of the other year.
        const move = (yearOf(said(right), today) - Number(a.end.slice(0, 4))) * 12;
        b = move ? span(monthAfter(a.start, move), monthAfter(a.end, move)) : null;
      }
      if (!a || !b) continue;
      const relative = /\b(?:this|last|previous|current) month\b|\b(?:last|past) \d+ months\b/;
      // A year said once is meant for both.
      if (said(right) && !said(left) && !relative.test(left)) a = month(`${left} ${said(right)}`) || a;
      if (said(left) && !said(right) && !relative.test(right)) b = month(`${right} ${said(left)}`) || b;
      if (a.name !== b.name) return { a, b };
    }
  }
  return null;
}

/* ---------- Questions about Family that need more than one total ---------- */

const GIVING = /\b(?:zakat|sadaqah?|charit\w*|mosque|masjid|donat\w*|fitrah|fidya|qurbani|kaffarah|waqf|giving)\b/i;
const add = (rows) => rows.reduce((s, r) => s + r.amount, 0);
const within = (rows, a, b) => rows.filter((r) => r.month >= a && r.month <= b);
const byName = (rows) => { const all = new Map(); for (const r of rows) all.set(r.name, (all.get(r.name) || 0) + r.amount); return all; };
const LINK = /\b(?:is|are|was|were|has|have|had|been|be|our|my|the|we|i|us|family|household|getting|gotten|got|become|becoming|going|gone|spending|spend|spent|costs?|bills?|habit|lately|recently|these days|now|this|last|year|month|really|just|a|bit|much|out of (?:hand|control)|worse|better|creeping up|improving|on|for|than|and|or|so|it|at)\b/gi;

/**
 * @param {string} said
 * @param {{ spent: Array<{ month: string, name: string, amount: number }>, earned: Array<{ month: string, amount: number }>, today: string,
 *   money: (n: number) => string, mine?: boolean, place?: string }} rows a total a month for each category, from Family or one person's Daily
 * @returns {{ answer: string, choices?: string[] } | null} null when it is not one of these
 */
export function moreThanATotal(said, { spent, earned, today, money, mine = false, place = "" }) {
  const text = String(said || "").toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").trim();
  const now = today.slice(0, 7), year = today.slice(0, 4), names = [...new Set(spent.map((r) => r.name))];
  const [our, did] = mine ? ["your", "did I"] : ["your family's", "did we"];
  if (!spent.length) return null;
  /** The categories some words name. */
  const cats = (phrase) => { const words = naming(phrase), like = words.length ? names.filter((n) => holds(n, words)) : [], same = like.filter((n) => naming(n).length === words.length); return same.length ? same : like; };
  /** Every category said anywhere in a sentence, a word or two at a time. */
  const allCats = (phrase) => [...new Set(plainWords(phrase).flatMap((w, i, all) => [`${w} ${all[i + 1] || ""}`.trim(), w]).flatMap((p) => { const words = naming(p); return words.length === p.split(" ").length ? cats(p) : []; }))];
  const of = (list) => (list.length ? spent.filter((r) => list.includes(r.name)) : spent);
  // "Compared with last year" is what it is held against, not the time that is meant.
  const meant = text.replace(/\b(?:compared (?:to|with)|than|against|vs\.?|versus|from) (?:in )?(?:last year|the year before|20\d\d|last month|the month before)\b/g, " ");
  const span = spanIn(meant, today), yearSaid = yearOf(meant.match(/\b20\d\d\b|\b(?:this|last) year\b/)?.[0], today);
  const period = span ? span : yearSaid ? { start: `${yearSaid}-01`, end: `${yearSaid}-12`, name: String(yearSaid) } : { start: `${year}-01`, end: now, name: year };
  const pct = (a, b) => `${Math.round((Math.abs(a - b) / b) * 100)}%`;
  const line = (name, words) => `- **${name}:** ${words}`;
  const joined = (list) => (list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0]);

  // ---- Months that cost more than they brought in ----
  if (/\b(?:which|what|any|in which|how many) months?\b.*\b(?:spen[dt]|spending) (?:was |were )?more than (?:we |i |our |my )?(?:earn(?:ed)?|made|make|income|got)\b/.test(text)) {
    const of = (rows, m) => rows.filter((r) => r.month === m).reduce((n, r) => n + r.amount, 0), months = [...new Set([...spent, ...earned].map((r) => r.month))].filter((m) => m >= period.start && m <= period.end && m <= now).sort();
    // Income typed in for a whole year has no month, so nothing can be said month by month.
    if (months.length && months.filter((m) => of(earned, m) > 0).length * 2 >= months.length) {
      const short = months.map((m) => ({ m, less: of(spent, m) - of(earned, m) })).filter((x) => x.less > 0.004);
      return { answer: short.length ? `In **${short.length}** ${short.length === 1 ? "month" : "months"} of ${period.name}, ${mine ? "you" : "your family"} spent more than came in:\n${short.map((x) => line(monthName(x.m), `${money(x.less)} more`)).join("\n")}` : `None. In every month of ${period.name}, more came in than went out.` };
    }
    return { answer: `I can't tell month by month: not enough of ${our} income in ${period.name} has a month beside it.` };
  }

  // ---- Getting worse, or better ----
  if (/\b(?:getting|gotten|got|become|becoming|going) (?:a lot |much |any |even |steadily )?(?:worse|better|out of (?:hand|control))\b|\bcreeping up\b|\bimproving\b|\bout of (?:hand|control)\b/.test(text) && !/\b(?:off|zakat|rate|invest\w*|debt|loan|savings?|income|how (?:do|can|to))\b/.test(text)) {
    const phrase = text.replace(LINK, " ").replace(/[^\p{L}\p{N}' ]/gu, " ").trim(), list = cats(phrase);
    if (naming(phrase).length && !list.length) return { answer: `I couldn't find “${naming(phrase).join(" ")}” among ${our} categories, so I can't say if it is getting worse.`, choices: ["What are our top 5 categories?", "Are we spending more than last year?"] };
    const rows = of(list), name = list.length ? joined(list) : "Spending";
    const was = String(Number(year) - 1), a = add(within(rows, `${was}-01`, `${was}-${now.slice(5)}`)), b = add(within(rows, `${year}-01`, now));
    const [r3, p3] = [add(within(rows, monthAfter(now, -2), now)), add(within(rows, monthAfter(now, -5), monthAfter(now, -3)))];
    const recent = line("Last 3 months", `${money(r3)}, against ${money(p3)} in the 3 months before`);
    if (!(a > 0)) return p3 > 0 ? { answer: `${r3 > p3 ? "Yes, lately it is going up" : r3 < p3 ? "No, lately it is going down" : "No, it is level"}. **${name}**${place}:\n${recent}` } : null;
    const gap = b - a, flat = Math.abs(gap) < a * 0.03, better = /\b(?:better|improving)\b/.test(text);
    const months = now.slice(5) === "12" ? "" : `, January to ${named(now).split(" ")[0]}`;
    const verdict = !/\bout of (?:hand|control)\b/.test(text);
    return { answer: `${flat ? "It is about the same" : (gap > 0) === better ? "No: " : verdict || gap < 0 ? (gap < 0 && !verdict ? "No: " : "Yes: ") : ""}${flat ? "" : `${verdict || gap < 0 ? our : our.replace(/^./, (c) => c.toUpperCase())} ${list.length ? `spending on ${name}` : "spending"}${place} is **${gap > 0 ? "up" : "down"} ${pct(b, a)}**, ${money(Math.abs(gap))} ${gap > 0 ? "more" : "less"} than last year`}.\n${line(`${year}${months}`, money(b))}\n${line(`${was}${months}`, money(a))}\n${recent}`, choices: [`Show ${mine ? "my" : "our"} monthly spending${list.length ? ` on ${list[0].toLowerCase()}` : ""} for the last 6 months`, "Where can I save money?"] };
  }

  // ---- Better off than before ----
  const than = spanIn(text, today);
  if (/\b(?:better|worse) off\b|\b(?:doing|are we|are things|is it|am i) (?:any |much )?(?:better|worse)\b(?=.*\bthan\b)|\bin a (?:better|worse) (?:place|position|state|spot)\b|\bfinancially (?:better|worse)\b/.test(text) && /\b(?:than|since|from|compared|this year|now)\b/.test(text) && !/\b(?:if|would|stops?|moved?|renting|buying)\b/.test(text)) {
    const kept = (a, b) => add(within(earned, a, b)) - add(within(spent, a, b)), signed = (n) => `${n < 0 ? "−" : ""}${money(Math.abs(n))}`;
    const worse = /\bworse\b/.test(text), row = (label, a, b) => line(label, `${signed(kept(a, b))} left over, from ${money(add(within(earned, a, b)))} in and ${money(add(within(spent, a, b)))} out`);
    if (than && than.end < now) {
      const [x, y] = [kept(than.start, than.end) / monthsIn(than), kept(now, now)], since = kept(monthAfter(than.end, 1), now);
      return { answer: `${(y > x) !== worse ? "Yes" : "No"}: ${named(now)} left ${y > x ? "more" : "less"} over than ${than.name} did, by **${money(Math.abs(y - x))}**${monthsIn(than) > 1 ? " a month" : ""}.\n${row(than.name, than.start, than.end)}\n${row(named(now), now, now)}\n${line(`Since ${than.name}`, `${since < 0 ? "spent" : "kept"} ${money(Math.abs(since))} ${since < 0 ? "more than came in" : "in all"}`)}\n\n_This is what came in less what went out. Debts and what investments are worth are in each person's own Daily._` };
    }
    const was = String(Number(year) - 1), until = now.slice(5), [x, y] = [kept(`${was}-01`, `${was}-${until}`), kept(`${year}-01`, now)];
    if (!within(spent, `${was}-01`, `${was}-12`).length) return null;
    return { answer: `${(y > x) !== worse ? "Yes" : "No"}: **${money(Math.abs(y - x))} ${y > x ? "more" : "less"}** was left over in ${year} than in ${was}${until === "12" ? "" : ", for the same months"}.\n${row(was, `${was}-01`, `${was}-${until}`)}\n${row(year, `${year}-01`, now)}` };
  }

  // ---- Which went down, or up ----
  if (/\b(?:which|what|any|where|show)\b/.test(text) && /\b(?:categor(?:y|ies)|costs?|spending|expenses?|things?|bills?|spen[dt] less on|cut down on)\b/.test(text) && /\b(?:(?:went|gone|go|going|came|come|coming|are|is) (?:down|lower)|dropp?(?:ed)?|fell|fallen|shrank|decreas\w*|reduced|less than (?:last|before)|(?:did|do|have) (?:we|i) (?:spend|spent|cut) (?:less|down) on)\b/.test(text) && !/\b(?:should|could|can|how (?:do|can|to)|if|most|cut costs)\b/.test(text) && !allCats(text.replace(/\b(?:costs?|spending|things?|bills?)\b/g, " ")).length) {
    const [a, b, c, d, x, y] = span ? [monthAfter(span.start, -monthsIn(span)), monthAfter(span.start, -1), span.start, span.end, monthsIn(span) === 1 ? named(monthAfter(span.start, -1)) : `the ${monthsIn(span)} months before`, span.name]
      : [`${(yearSaid || Number(year)) - 1}-01`, `${(yearSaid || Number(year)) - 1}-${(yearSaid || Number(year)) === Number(year) ? now.slice(5) : "12"}`, `${yearSaid || year}-01`, `${yearSaid || year}-${(yearSaid || Number(year)) === Number(year) ? now.slice(5) : "12"}`, String((yearSaid || Number(year)) - 1), String(yearSaid || year)];
    const [old, fresh] = [byName(within(spent, a, b)), byName(within(spent, c, d))];
    if (!old.size) return { answer: `There is no spending in ${x} to compare with, so I can't say what went down.`, choices: ["What are our top 5 categories?"] };
    const down = [...old].map(([n, was]) => ({ n, was, is: fresh.get(n) || 0 })).filter((r) => r.was - r.is > 0.5).sort((p, q) => q.was - q.is - (p.was - p.is));
    if (!down.length) return { answer: `None: every category was the same or higher in **${y}** than in **${x}**.` };
    return { answer: `**${down.length} ${down.length === 1 ? "category" : "categories"}** went down in **${y}**, compared with **${x}**${place}:\n${down.slice(0, 8).map((r) => line(r.n, `${money(r.was)} to ${money(r.is)}, ${money(r.was - r.is)} less`)).join("\n")}` };
  }

  // ---- Half as much, twice as much ----
  // "Halve groceries and double fuel" is two changes at once: not worked out as one.
  if (/\bhalv\w*|\bhalf\b/.test(text) && /\b(?:doubl|tripl)\w*/.test(text)) return { answer: "I can work out one change at a time, so the two don't get mixed up. Which one first?", choices: ["What if we halve groceries?", "What happens if fuel doubles?"] };
  const times = /\bhalv(?:e[ds]?|ing)\b|\b(?:in|by) half\b|\bhalf as (?:much|often)\b/.test(text) ? 0.5 : /\bdoubl(?:e[ds]?|ing)\b|\btwice as (?:much|expensive)\b/.test(text) ? 2 : /\btripl(?:e[ds]?|ing)\b|\bthree times as (?:much|expensive)\b/.test(text) ? 3 : 0;
  if (times && /\b(?:if|save|happens?|would|saving|mean|cost)\b/.test(text) && !/\b(?:income|salary|earn\w*|invest\w*|savings (?:rate|goal)|price of (?:gold|shares)|zakat|debt|loan|money double|double (?:my|our) money|budget)\b/.test(text)) {
    const about = text.replace(/\b(?:halv(?:e[ds]?|ing)|half|as|often|in|by|doubl(?:e[ds]?|ing)|twice|tripl(?:e[ds]?|ing)|three times|expensive|if|what|would|could|happens?|happen|save|saving|cut|cutting|how|much|mean|price|prices|to|our|bill|a year|a month|costs?|spending|per)\b/g, " ");
    const list = allCats(about), all = !naming(about).length || /\ball (?:our|my)? ?(?:spending|costs)\b/.test(text);
    if (list.length || all) {
      const rows = within(of(list), monthAfter(now, -11), now), base = add(rows), count = Math.min(12, monthsIn({ start: spent.reduce((a, r) => (r.month < a ? r.month : a), now), end: now }));
      if (base > 0) {
        const aYear = count < 12 ? (base / count) * 12 : base, change = Math.abs(aYear * times - aYear), name = list.length ? joined(list) : "all spending";
        return { answer: `${times < 1 ? `Halving **${name}** would save about **${money(change)} a year**` : `If **${name}** ${times === 2 ? "doubled" : "tripled"}, ${mine ? "you" : "your family"} would spend about **${money(change)} a year more**`}, ${money(change / 12)} a month.\n${line(`The last ${count} months`, `${money(base)}, ${money(base / count)} a month`)}\n${line(times < 1 ? "Half of that" : times === 2 ? "Twice that" : "Three times that", `${money(aYear * times)} a year, ${money((aYear * times) / 12)} a month`)}` };
      }
    }
  }

  // ---- The next summer or winter ----
  const season = text.match(/\b(?:next|this coming|the coming) (spring|summer|autumn|fall|winter)\b/)?.[1];
  if (season && !/\b(?:save|afford|trip|holiday to|go to|budget|goal)\b/.test(text)) {
    const [from, long] = { spring: [3, 3], summer: [6, 3], autumn: [9, 3], fall: [9, 3], winter: [12, 3] }[season];
    let start = key(Number(year), from); while (start <= now) start = monthAfter(start, 12);
    const past = [1, 2, 3].map((n) => monthAfter(start, -12 * n)).map((s) => ({ s, e: monthAfter(s, long - 1) })).filter((p) => p.e <= now && spent.some((r) => r.month <= p.s));
    const about = text.replace(new RegExp(`\\b(?:next|this|the|coming|${season}|expect(?:ed|ing)?|estimate[ds]?|forecast|predict(?:ed|ion)?|will|would|be|likely|probably|how|much|what|for|in|our|my|bill|costs?|spending|spend|do|you|think)\\b`, "g"), " "), list = allCats(about);
    if (naming(about).length && !list.length) return null;
    const rows = of(list), sums = past.map((p) => ({ ...p, sum: add(within(rows, p.s, p.e)) })).filter((p) => p.sum > 0);
    if (sums.length) {
      const guess = add(sums.map((p) => ({ amount: p.sum }))) / sums.length, name = list.length ? joined(list) : "All spending";
      return { answer: `**${name}** will probably be about **${money(guess)}** from ${named(start)} to ${named(monthAfter(start, long - 1))}, ${money(guess / long)} a month. That is ${sums.length > 1 ? "the average of the same months before" : "what the same months came to last time"}:\n${sums.map((p) => line(`${named(p.s)} to ${named(p.e)}`, money(p.sum))).join("\n")}\n\n_An estimate, not a promise: prices and weather change._` };
    }
  }

  // ---- What part of the income is given away ----
  if (/\b(?:percent\w*|share|part|portion|fraction|proportion|how much)\b|%/.test(text) && /\b(?:income|earn\w*|salary|make)\b/.test(text) && /\b(?:giv(?:e|en|ing) (?:away|to (?:charity|the poor))|gave (?:away|to charity)|donat\w*|charity|goes to (?:charity|giving)|giving)\b/.test(text)) {
    const rows = within(spent, period.start, period.end).filter((r) => GIVING.test(r.name)), whole = add(within(earned, period.start, period.end));
    if (!(whole > 0)) return null;
    const given = add(rows);
    return { answer: given ? `**${((given / whole) * 100).toFixed(1)}%** of ${our} income was given away in **${period.name}**${place}: ${money(given)} of ${money(whole)}.\n${[...byName(rows)].sort((a, b) => b[1] - a[1]).map(([n, a]) => line(n, money(a))).join("\n")}` : `Nothing is recorded as given away in **${period.name}**${place}: no zakat, sadaqah or charity.` };
  }

  // ---- Several categories named together ----
  if (/\b(?:altogether|together|combined|in all|in total|total|sum of|add up)\b/.test(text) && /\b(?:how much|total|spen[dt]\w*|cost|add up|sum)\b/.test(text) && !/\b(?:vs|versus|than|compar\w*|except|excluding|without|or|percent\w*|share|budget|average|if|will|next|income|earn\w*|save[ds]?|invest\w*|day|week|yesterday|today|loan|debt|wallets?|accounts?)\b|%/.test(text)) {
    const car = /\bcar\b/.test(text), list = allCats(text.replace(/\b(?:all|together|altogether|total|in)\b/g, " "));
    // "The car: fuel, insurance and repairs" means repairs to the car, which are kept under its own category.
    const chosen = car && list.some((n) => /\bcar\b/i.test(n)) ? list.filter((n) => !/^(?:home )?repairs?$/i.test(n)) : list;
    if (chosen.length >= 2) {
      const rows = within(of(chosen), period.start, period.end), sums = byName(rows);
      return { answer: `${joined(chosen)} came to **${money(add(rows))}** together in **${period.name}**${place}:\n${chosen.sort((a, b) => (sums.get(b) || 0) - (sums.get(a) || 0)).map((n) => line(n, money(sums.get(n) || 0))).join("\n")}`, choices: chosen.slice(0, 2).map((n) => `How much ${did} spend on ${n.toLowerCase()} last year?`) };
    }
  }
  return null;
}
