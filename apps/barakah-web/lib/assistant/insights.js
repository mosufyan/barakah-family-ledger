/**
 * "Look at the last few months: where am I spending more, and how can we spend less?"
 * Worked out here from what the person may already see, in plain sums: nothing goes to an AI service.
 */
import { countryName } from "../../src/countries.js";
import { countryOf, gainWord, knownText, shareOf, shareText } from "../../src/daily/book.js";
import { homeName } from "../../src/homes.js";
import { xyChart } from "./yearChart.js";

const STUDY = /\btrend(?:s|ing)?\b|\btoo much on\W*$|\banaly[sz]\w*|\banalysis\b|\binsights?\b|\b(?:review|understand|study|look (?:at|over|into|through)|go through|check) (?:[\w']+ ){0,7}?(?:spending|expenses|finances|habits)\b|\bspending (?:habits?|patterns?|trends?)\b|\boverspen\w*|\b(?:spen[dt]\w*|paying|pay) (?:too much|more than (?:usual|normal|before)|the most|more)\b(?!\s+(?:in|on|than|or)\b)/i;
const LESS = /\b(?:tips|advice|ideas|ways|tricks|help(?: (?:me|us))?)\b.{0,20}\bsav(?:e|ing)(?: (?:some |more )?money)?\b(?! (?:for|up|\d|\p{Sc}))|\bwhich of (?:my|our) \w+ (?:could|can|should) (?:i|we) (?:cut|drop|stop|skip|lower|reduce)\b|\b(?:tips|advice|ideas|ways)\b.*\b(?:spending|expenses|costs|bills)\b|\bfind (?:some |any )?savings\b|\beating (?:up )?(?:my|our) money\b|\b(?:where|how) (?:i|we) (?:can|could|should|might) (?:start )?(?:save|saving|cut)\b|\b(?:minimi[sz]e|reduce|lower|cut(?:ting)?(?: down| back)?|trim|bring down|control|decrease|shrink)\b(?=.*\b(?:spen\w*|expens\w*|costs?|bills?|budget|outgoings?)\b)|\b(?:spend|pay) less\b|\bsave (?:more|some|extra)\b|\b(?:where|how) (?:can|could|do|should|to) (?:i|we)?\s*(?:start )?(?:save|saving)\b/i;
/** Asked for sums and advice over some months, not for one figure. */
export const asksForInsight = (text) => {
  const said = String(text || "");
  // Setting two countries, months or years side by side asks for figures, not for advice.
  if (/\bindia\b/i.test(said) && /\b(?:the us|usa|america)\b/i.test(said) && !/\b(?:save|cut|reduce)\b/i.test(said)) return false;
  if (/\b(?:which|what)\s+(?:home|house|country|month|year)\b/i.test(said) || /,\s*(?:in\s+)?(?:the\s+)?\w+\s+or\s+(?:in\s+)?(?:the\s+)?\w+\W*$/i.test(said)) return false;
  return (STUDY.test(said) || LESS.test(said)) && !/\bzakat\b|\bsave (?:it|this|that|the)\b|\b(?:add|delete|remove|change|edit)\b/i.test(said) && !/^\W*(?:compare|did|do|have|are|is) .*\bthan\b/i.test(said);
};

/** Costs people cannot simply spend less on, or would not want to. Everything else is worth a look. */
export const NEEDED = /\b(?:rent|housing|mortgage|loans?|debts?|emi|insurance|tax(?:es)?|zakat|charity|sadaqah|giving|donation|educat\w*|school|tuition|college|health|medic\w*|doctor|dental|pharmacy|hospital|baby|child\w*|parents?|family|support|visa|immigration|legal)\b/i;
const SUBSCRIPTIONS = /\bsubscriptions?\b|\bstreaming\b/i;
export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthName = (month) => `${MONTH_NAMES[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
export const monthShort = (month) => `${MONTH_NAMES[Number(month.slice(5)) - 1].slice(0, 3)} ${month.slice(2, 4)}`;
export const monthBack = (month, back) => {
  const at = Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 - back;
  return `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, "0")}`;
};
const sum = (list, by) => list.reduce((s, x) => s + by(x), 0);
const WORDS = { two: 2, three: 3, four: 4, five: 5, six: 6, nine: 9, twelve: 12, couple: 2, few: 3, several: 3 };

/** The months to look at, newest last. This month counts once it is nearly over. */
export function monthsAsked(text, today) {
  const said = String(text || "").toLowerCase();
  const now = today.slice(0, 7);
  // "The last 3 months" are finished months, everywhere: the running one counts from its last day on.
  const whole = new Date(Date.parse(`${today}T00:00:00Z`) + 864e5).getUTCDate() === 1, last = (/\b(?:last|past|previous|recent) (?:\d{1,2}|two|three|four|five|six|nine|twelve|couple(?: of)?|few|several) months?\b/.test(said) ? whole : Number(today.slice(8)) >= 25) ? now : monthBack(now, 1);
  // "Last year" is that calendar year; "the past year" is the last twelve months.
  const past = /\b(?:last|previous) year\b/.test(said) ? String(Number(now.slice(0, 4)) - 1) : said.match(/\b(?:in|for|of|during) (20\d\d)\b/)?.[1];
  if (past && past < now.slice(0, 4) && !/\d+ months/.test(said)) return Array.from({ length: 12 }, (_, i) => `${past}-${String(i + 1).padStart(2, "0")}`);
  let count = 3;
  const m = said.match(/\b(\d{1,2}|two|three|four|five|six|nine|twelve|couple(?: of)?|few|several)\s+months?\b/);
  if (m) count = Number(m[1]) || WORDS[m[1].replace(" of", "")] || 3;
  else if (/\b(?:last|past|previous|this|current|whole|a) (?:\w+ )?year\b|\byearly\b|\bannual/.test(said)) count = /\b(?:this|current)\b.*\byear\b/.test(said) ? Math.max(1, last.slice(0, 4) === now.slice(0, 4) ? Number(last.slice(5)) : 12) : 12;
  else if (/\bhalf (?:a )?year\b/.test(said)) count = 6;
  else if (/\b(?:this|last|previous) month\b/.test(said)) count = 1;
  count = Math.min(12, Math.max(1, count));
  const end = /\b(?:last|previous) month\b/.test(said) ? monthBack(now, 1) : count === 1 && /\bthis month\b/.test(said) ? now : last;
  return Array.from({ length: count }, (_, i) => monthBack(end, count - 1 - i));
}

const clean = (name) => String(name || "Other").replace(/[*"`\n[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40) || "Other";

/**
 * @param {{
 *   spent: Array<{ month: string, name: string, group?: string, amount: number, note?: string, key?: string }>,
 *   earned?: Array<{ month: string, amount: number }>,
 *   months: string[], money: (n: number) => string, unit: string, who?: "You" | "Your family", place?: string,
 *   plans?: Map<string, number>, single?: boolean, today: string,
 * }} given `plans` holds each category's monthly budget; `single` says rows are single purchases, not month totals
 * @returns {{ answer: string, speak: string, top: string }}
 */
export function studySpending({ spent, earned = [], months, money, unit, who = "You", place = "", plans = new Map(), single = false, today }) {
  // A book begun last month has one month to look at. Empty months before it would make every figure too small.
  const begun = [...spent, ...earned].reduce((a, x) => (!a || x.month < a ? x.month : a), "");
  months = months.some((m) => m >= begun) ? months.filter((m) => m >= begun) : months;
  const n = months.length;
  const inside = (list, set) => list.filter((x) => set.includes(x.month));
  const now = inside(spent, months);
  const total = sum(now, (x) => x.amount);
  const span = n === 1 ? `in ${monthName(months[0])}` : `from ${monthName(months[0])} to ${monthName(months[n - 1])}`;
  const own = who === "You" ? "your" : "your family's";
  if (!(total > 0)) return { answer: `There is no spending${place} ${span} to look at yet.`, speak: "", top: "" };

  const earlier = Array.from({ length: n }, (_, i) => monthBack(months[0], n - i));
  const first = spent.reduce((a, x) => (!a || x.month < a ? x.month : a), "");
  // Only months that were really kept count as "before", or a new book would look like a jump.
  const before = first && first <= earlier[0] ? inside(spent, earlier) : [];
  const byName = (list) => {
    const all = new Map();
    for (const x of list) {
      const at = all.get(x.name) ?? { name: x.name, group: x.group || "", amount: 0, count: 0, notes: new Map(), biggest: null };
      at.amount += x.amount;
      at.count += 1;
      if (!at.biggest || x.amount > at.biggest.amount) at.biggest = x;
      if (x.note) at.notes.set(x.note.toLowerCase(), (at.notes.get(x.note.toLowerCase()) ?? new Set()).add(x.month));
      all.set(x.name, at);
    }
    return all;
  };
  const [cats, old] = [byName(now), byName(before)];
  const ranked = [...cats.values()].filter((c) => c.amount > 0).sort((a, b) => b.amount - a.amount);
  const monthly = (x) => x / n;
  const lasting = `${n === 1 ? "" : " a month"}`;

  // ---- What went up ----
  const oldTotal = sum(before, (x) => x.amount);
  const gap = monthly(total - oldTotal);
  const compared = before.length && oldTotal > 0;
  const change = !compared ? "" : Math.abs(gap) < monthly(total) * 0.01
    ? `, about the same as the ${n === 1 ? "month" : `${n} months`} before`
    : `, **${money(Math.abs(gap))} ${gap > 0 ? "more" : "less"}**${lasting} (${Math.round((Math.abs(gap) / monthly(oldTotal)) * 100)}%) than the ${n === 1 ? "month" : `${n} months`} before`;
  // One large purchase is not a habit, so it is said apart.
  const once = (c) => single && c.biggest.amount >= c.amount * 0.6 && c.biggest.amount >= total * 0.08 && !NEEDED.test(`${c.name} ${c.group}`);
  const grown = !compared ? [] : ranked.map((c) => ({ ...c, up: monthly(c.amount - (old.get(c.name)?.amount || 0)), was: monthly(old.get(c.name)?.amount || 0) }))
    .filter((c) => c.up > monthly(total) * 0.01 && c.up > c.was * 0.1).sort((a, b) => b.up - a.up).slice(0, 3);

  // ---- What could go down ----
  const ideas = [];
  for (const c of ranked) {
    const all = `${c.name} ${c.group}`;
    if (NEEDED.test(all) || once(c)) continue;
    const each = monthly(c.amount);
    const plan = plans.get(c.name) || 0;
    const up = grown.find((g) => g.name === c.name);
    const found = [];
    if (plan > 0 && each > plan * 1.02) found.push({ save: each - plan, text: `keep to your own budget of ${money(plan)}` });
    if (up && up.was > 0) found.push({ save: up.up, text: `go back to the ${money(up.was)} it was before` });
    if (SUBSCRIPTIONS.test(all)) {
      const names = [...c.notes].filter(([, when]) => when.size >= Math.min(2, n)).map(([name]) => name);
      found.push({ save: each * 0.25, text: `${names.length > 1 ? `you pay for ${names.length} of them` : "look at each one"}, and stopping what you use least, about a quarter,` });
    } else if (single && c.count / n >= 6) {
      found.push({ save: each * 0.25, text: `you bought ${Math.round(c.count / n)} times a month, about ${money(c.amount / c.count)} each. One in four fewer` });
    } else if (each >= monthly(total) * 0.05) {
      found.push({ save: each * 0.1, text: "a tenth less" });
    }
    const best = found.sort((a, b) => b.save - a.save)[0];
    if (best && best.save >= monthly(total) * 0.003) ideas.push({ name: c.name, ...best });
  }
  ideas.sort((a, b) => b.save - a.save);
  const chosen = ideas.slice(0, 4);
  const together = sum(chosen, (x) => x.save);

  // ---- The answer ----
  const top = ranked[0];
  const shown = compared ? [...earlier, ...months] : months;
  const line = inside(earned, shown);
  const barsFor = (list) => shown.map((m) => Math.max(0, sum(list.filter((x) => x.month === m), (x) => x.amount)));
  const head = n === 1
    ? `${who} spent **${money(total)}**${place} ${span}${change}.`
    : `${who} spent **${money(monthly(total))}** a month${place} ${span}${change}. That is ${money(total)} in all.`;
  const rows = ranked.slice(0, 6).map((c) => [c.name, c.amount]);
  const rest = total - sum(rows, ([, a]) => a);
  if (rest > 0.004) rows.push(["Everything else", rest]);
  const unique = new Map();
  for (const [name, amount] of rows) unique.set(clean(name).slice(0, 28), (unique.get(clean(name).slice(0, 28)) || 0) + amount);
  const parts = [head];
  if (shown.length > 1) {
    parts.push(xyChart({
      title: "Month by month", years: shown.map(monthShort), yLabel: unit,
      series: [{ values: barsFor(spent) }, ...(line.length ? [{ kind: "line", values: barsFor(earned) }] : [])],
    }));
    if (line.length) parts.push("_Bars show spending; the line shows income._");
  }
  parts.push(`\`\`\`mermaid\npie title Where it went\n${[...unique].map(([name, a]) => `  "${name}" : ${Math.round(a * 100) / 100}`).join("\n")}\n\`\`\``);
  if (grown.length) {
    parts.push(`### What went up\n${grown.map((c) => `- **${clean(c.name)}:** ${money(monthly(c.amount))}${lasting}, ${c.was > 0 ? `up ${money(c.up)}` : "new"}`).join("\n")}`);
  }
  const single1 = ranked.filter(once).slice(0, 2);
  if (single1.length) parts.push(`_One-time: ${single1.map((c) => `${clean(c.biggest.note || c.name)}, ${money(c.biggest.amount)} in ${monthName(c.biggest.month)}`).join("; ")}. Not counted as a habit._`);
  if (chosen.length) {
    parts.push(`### Where you could save\n${chosen.map((x) => `- **${clean(x.name)}:** ${x.text} saves ${money(x.save)}${n === 1 ? "" : " a month"}`).join("\n")}`);
    const drawn = chosen.map((x) => [clean(x.name).slice(0, 14), monthly(cats.get(x.name).amount), x.save]);
    if (drawn.length > 1) {
      parts.push(xyChart({ title: "Now, and with this plan", years: drawn.map(([name]) => name), yLabel: unit, series: [{ values: drawn.map(([, now]) => now) }, { kind: "line", values: drawn.map(([, now, save]) => now - save) }] }));
      parts.push("_Bars show what you spend now; the line shows the plan._");
    }
    parts.push(`Together that is about **${money(together)}** a month, or **${money(together * 12)}** a year.`);
  } else parts.push("Nothing stands out to cut: most of it went on things you need, and nothing else grew.");
  if (months.includes(today.slice(0, 7))) parts.push(`_${monthName(today.slice(0, 7))} is not over yet._`);

  const speak = [
    head,
    `Most went on ${clean(top.name)}, ${money(monthly(top.amount))}${lasting}.`,
    grown[0] ? `${clean(grown[0].name)} went up the most, by ${money(grown[0].up)}${lasting}.` : "",
    chosen.length ? `To save, start with ${chosen.slice(0, 2).map((x) => clean(x.name)).join(" and ")}. Together ${own} savings could be about ${money(together)} a month.` : "Nothing stands out to cut.",
  ].filter(Boolean).join(" ");
  return { answer: parts.join("\n\n"), speak, top: clean(top.name) };
}

/** The same, from the person's own Daily. */
export function studyDaily(text, { sums, book, today, place, money, nameOfCategory }) {
  const rows = (type) => book.entries.filter((e) => e.type === type && sums.hasCounted(e))
    .map((e) => ({ month: e.date.slice(0, 7), amount: sums.worth(e), note: String(e.note || "").trim(), ...nameOfCategory(e.category) }));
  const months = monthsAsked(text, today);
  const end = `${months.at(-1)}-28`;
  const plans = new Map();
  for (const s of sums.progress({ start: `${months.at(-1)}-01`, end }).sections) for (const l of s.lines) if (l.planned > 0) { const { name } = nameOfCategory(l.category); plans.set(name, (plans.get(name) || 0) + l.planned); }
  return studySpending({ spent: rows("expense"), earned: rows("income"), months, money, unit: sums.currency, place, plans, single: true, today });
}

/* ---------- Answers only the person's own Daily can give: its wallets, days, notes and bills ---------- */

const NOTHING_WORDS = new Set("a an the my our your his her i we me us you it its of on in at to for from by with and or is was were are be been do did does have has had get got go went when how much many often time times last ever this that these those year month week today yesterday now so far all any some ones thing things money cash pay paid paying payment payments spend spent cost costs buy bought receive received come came worth value put into bill bills total altogether since until each every per still yet please just tell show what which who's whats what's gone back visit visited see saw call called hire hired use used".split(" "));
const ROOTS = { ate: "restaurant", eat: "restaurant", eating: "restaurant", eaten: "restaurant", dine: "restaurant", dined: "restaurant", dining: "restaurant", takeaway: "restaurant", takeout: "restaurant", restaurants: "restaurant", petrol: "fuel", gas: "fuel", gasoline: "fuel", diesel: "fuel", grocery: "groceries", doctors: "dr", doctor: "dr", electric: "electricity", power: "electricity", wifi: "internet", broadband: "internet", mobile: "phone", cellphone: "phone", clothing: "clothes", cloths: "clothes", vacation: "holidays", holiday: "holidays", medicine: "pharmacy", chemist: "pharmacy" };
const root = (w) => ROOTS[w] || (w.length > 3 ? w.replace(/'s$/, "").replace(/(?<=[^s])s$/, "") : w);
export const plainWords = (text) => (String(text || "").toLowerCase().replace(/[’]/g, "'").match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'&]*/gu) || []);
/** The words of a phrase that name something, such as "the plumber" or "india flat". */
export const naming = (text) => [...new Set(plainWords(text).filter((w) => !NOTHING_WORDS.has(w) && !/^(?:\d+|out)$/.test(w) && !MONTH_NAMES.some((m) => m.toLowerCase() === w)).map(root))];
export const holds = (text, words) => { const have = plainWords(text).map(root); return words.every((w) => have.some((h) => h === root(w) || (w.length > 4 && h.length > 4 && (h.startsWith(w) || w.startsWith(h))))); };

const longDay = (d) => `${MONTH_NAMES[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8))}, ${d.slice(0, 4)}`;
const shift = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const lastDay = (month) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10);
const N = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const numberOf = (name) => MONTH_NAMES.findIndex((m) => m.slice(0, 3).toLowerCase() === name.slice(0, 3).toLowerCase()) + 1;

/**
 * Some days that are less than whole months, such as "1 to 15 June" or "the first week of May": { start, end, said }.
 * null when the question names none, so whole months are left to whoever reads those.
 */
export function daysIn(text, today) {
  const t = String(text || "").toLowerCase(), now = Number(today.slice(0, 4));
  const day = (d, m, y, from = "") => {
    const month = numberOf(m), at = (year) => `${year}-${String(month).padStart(2, "0")}-${String(Math.min(Number(d), 31)).padStart(2, "0")}`;
    if (y) return at(/^20/.test(y) ? y : /last/.test(y) ? now - 1 : now);
    return at(now) > today && !from ? at(now - 1) : at(from ? from.slice(0, 4) : now);
  };
  const D = "(\\d{1,2})(?:st|nd|rd|th)?", Y = "(?:,?\\s+(?:of |in )?(20\\d\\d|this year|last year))?", TO = "\\s*(?:to|-|–|until|till|through|and)\\s*(?:the )?";
  const out = (start, end, said) => (start <= end && !Number.isNaN(Date.parse(start)) && !Number.isNaN(Date.parse(end)) ? { start, end, said } : null);
  let m = t.match(new RegExp(`\\b${D}${TO}${D}\\s+(?:of\\s+)?(${N})\\b${Y}`));
  if (m) return out(day(m[1], m[3], m[4]), day(m[2], m[3], m[4]), m[0]);
  m = t.match(new RegExp(`\\b(${N})\\s+${D}${TO}${D}(?!\\d)${Y}`));
  if (m && !/^20/.test(m[3])) return out(day(m[2], m[1], m[4]), day(m[3], m[1], m[4]), m[0]);
  m = t.match(new RegExp(`\\b${D}\\s+(?:of\\s+)?(${N})\\b${Y}${TO}${D}\\s+(?:of\\s+)?(${N})\\b${Y}`)) || t.match(new RegExp(`\\b(${N})\\s+${D}(?!\\d)${Y}${TO}(${N})\\s+${D}(?!\\d)${Y}`))?.map((x, i, all) => (i === 1 ? all[2] : i === 2 ? all[1] : i === 4 ? all[5] : i === 5 ? all[4] : x));
  if (m) { const end = day(m[4], m[5], m[6]); return out(m[3] ? day(m[1], m[2], m[3]) : day(m[1], m[2], "", end), end, m[0]); }
  m = t.match(new RegExp(`\\bthe (first|last) (\\d+|one|two|three|ten|fifteen|week|fortnight|half)\\s*(days?|weeks?|half)? (?:of|in) (${N})\\b${Y}`));
  if (m) {
    const many = { one: 1, two: 2, three: 3, ten: 10, fifteen: 15 }[m[2]] || Number(m[2]) || 1;
    const length = m[2] === "half" ? 15 : m[2] === "fortnight" ? 14 : /week/.test(`${m[2]} ${m[3]}`) ? many * 7 : /day/.test(m[3] || "") ? many : 0;
    const start = day(1, m[4], m[5]), end = lastDay(start.slice(0, 7));
    if (length) return m[1] === "first" ? out(start, shift(start, length - 1), m[0]) : out(shift(end, 1 - length), end, m[0]);
  }
  return null;
}

/**
 * @param {string} said the question, in lower or upper case
 * @param {{ book: object, sums: ReturnType<import("../../src/daily/book.js").dailySums>, today: string, money: (currency: string, n: number) => string, span?: { start: string, end: string, name: string } | null }} own
 * @returns {{ answer: string, choices?: string[] } | null} null when this is not a question for here
 */
export function ownMoney(said, { book, sums, today, money, span = null }) {
  const text = String(said || "").toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").trim();
  const balances = sums.balances(), open = book.wallets.filter((w) => !w.archived);
  const at = (w) => balances.get(w.id) || 0, both = (w, n = at(w)) => `${money(w.currency, n)}${w.currency === sums.currency ? "" : ` (${money(sums.currency, sums.convert(n, w.currency, sums.currency))})`}`;
  const inOne = (list, by = at) => sum(list, (w) => sums.convert(by(w), w.currency, sums.currency));
  const nameOf = (id) => book.categories.find((c) => c.id === id)?.name || "Other";
  const past = book.entries.filter((e) => sums.hasCounted(e)), about = (e) => `${e.note || ""} ${nameOf(e.category)}`;
  const during = (p) => (e) => !p || (e.date >= p.start && e.date <= p.end);
  const period = span ? { start: `${span.start}-01`, end: lastDay(span.end), name: `in ${span.name}` }
    : /\blast year\b/.test(text) ? { start: `${Number(today.slice(0, 4)) - 1}-01-01`, end: `${Number(today.slice(0, 4)) - 1}-12-31`, name: "last year" }
    : /\b(20\d\d)\b/.test(text) && !/\bsince\b/.test(text) ? ((y) => ({ start: `${y}-01-01`, end: `${y}-12-31`, name: `in ${y}` }))(text.match(/\b(20\d\d)\b/)[1])
    : /\bsince (?:the start of )?(20\d\d)\b/.test(text) ? ((y) => ({ start: `${y}-01-01`, end: today, name: `since the start of ${y}` }))(text.match(/\bsince (?:the start of )?(20\d\d)\b/)[1])
    : /\bthis year\b/.test(text) ? { start: `${today.slice(0, 4)}-01-01`, end: today, name: "this year" } : null;
  const line = (name, words) => `- **${clean(name)}:** ${words}`;

  // What is regular: bills that repeat, and a payment with the same note in both of the last two months.
  const regular = () => {
    const all = new Map(book.bills.filter((b) => b.type === "expense").map((b) => [String(b.note || nameOf(b.category)).toLowerCase(), { name: b.note || nameOf(b.category), category: nameOf(b.category), amount: b.amount, currency: book.wallets.find((w) => w.id === b.wallet)?.currency || sums.currency, repeats: b.repeats, next: b.next }]));
    const month = (n) => monthBack(today.slice(0, 7), n), by = new Map();
    for (const e of past) if (e.type === "expense" && e.note && e.date.slice(0, 7) >= month(2)) by.set(e.note.toLowerCase(), [...(by.get(e.note.toLowerCase()) || []), e]);
    for (const [key, list] of by) {
      const months = new Set(list.map((e) => e.date.slice(0, 7))), last = list.reduce((a, e) => (a && a.date > e.date ? a : e), null);
      if (!all.has(key) && months.size >= 2 && list.length === months.size && new Set(list.map((e) => e.amount)).size === 1) all.set(key, { name: last.note, category: nameOf(last.category), amount: last.amount, currency: book.wallets.find((w) => w.id === last.wallet)?.currency || sums.currency, repeats: "month", next: "" });
    }
    return [...all.values()];
  };
  const YEARLY = { day: 365, week: 52, month: 12, year: 1 }, aYear = (b) => sums.convert(b.amount, b.currency, sums.currency) * (YEARLY[b.repeats] || 12);
  const each = (b) => `${money(b.currency, b.amount)} a ${b.repeats || "month"}`;

  // ---- What is invested, and how it has done ----
  const invested = open.filter((w) => ["investing", "retirement", "children"].includes(w.kind));
  const figures = sums.investing(invested);
  /** Every investing wallet of one kind or in one country, when that is what the words name. */
  const inPart = (words) => {
    const said = words.filter((w) => !/^(?:investment|invested|portfolio|wallet|account)$/.test(w)).join(" ");
    const kind = /^retirement$/.test(said) ? "retirement" : /^(?:children|kid|child)$/.test(said) ? "children" : "";
    const home = [...new Set(invested.map(countryOf))].find((code) => code && [countryName(code), homeName(code)].some((name) => naming(name).join(" ") === said));
    return kind ? invested.filter((w) => w.kind === kind) : home ? invested.filter((w) => countryOf(w) === home) : null;
  };
  const asksGain = /\b(?:gain\w*|profits?|made?|making|lost|lose|losing|loss|returns?|grow\w*|grew|worth (?:more|less)|gone (?:up|down))\b/.test(text);
  const asksDoing = /\b(?:worth|(?:gone|went|go|going) (?:up|down)|value[ds]?|valued|returns?|gain(?:ed|s)?|profits?|grow(?:n|th|ing)?|grew|made|make|making|lost|lose|losing|loss|perform\w*|doing|done|did|best|worst|well|up or down|balance)\b/.test(text);
  if (invested.length && asksDoing && !/\b(?:zakat|if|will|would|should|could|budget|spen[dt]\w*|net worth|target|interest rate|set|update|change|share|percent\w* of|halal|how much (?:money )?(?:do|does|did|have|can|could) (?:i|we) (?:put|invest\w*|add|move))\b/.test(text)) {
    const metal = text.match(/\b(gold|silver)\b/)?.[1];
    if (metal && !open.some((w) => holds(w.name, [metal])) && /\b(?:gain\w*|profits?|made?|making|lost|lose|losing|loss|returns?|grow\w*|grew|worth (?:more|less)|gone (?:up|down))\b/.test(text)) return { answer: `I can't say. None of your wallets is for ${metal}, so no gain or loss on it is recorded. The **Zakat** page may hold what it is worth, but not what you paid for it. To follow it, add a wallet for it under **Investments** in Daily.` };
    const kinds = /\b(?:investments?|portfolio|invested|funds?|stocks?|shares|holdings?)\b/.test(text), words = naming(text.replace(/\b(?:worth|value[ds]?|returns?|gain(?:ed|s)?|profits?|grow(?:n|th|ing)?|grew|made|make|making|lost|lose|losing|loss|perform\w*|doing|done|best|worst|better|well|up|down|balance|or|right|currently|current|percentage|percent|since|far|most|least|money|cash|one|ones|than|paid|more|less|which|gone)\b/g, " "));
    const named = words.length ? invested.filter((w) => holds(w.name, words)) : [];
    const plain = words.every((w) => /^(?:investment|portfolio|invested|fund|stock|share|holding)$/.test(w));
    const chosen = named.length ? named : inPart(words) ?? (kinds && plain && words.length ? invested : []);
    if (chosen.length) {
      const rows = chosen.map((w) => ({ w, ...figures.each.get(w.id) }));
      // Only what someone typed: nothing is worked out from a balance, and no market price is looked up.
      const moved = (r) => (r.gain === null ? "what you put in is not recorded" : r.gain === 0 ? "no change" : `a ${r.gain > 0 ? "gain" : "loss"} of **${both(r.w, Math.abs(r.gain))}**${r.percent === null ? "" : `, ${shareText(Math.abs(r.percent))} ${shareOf(r)}`}`);
      const bare = (r) => moved(r).replaceAll("**", ""), put = (r) => (r.putIn === null ? "" : `${both(r.w, r.putIn)} put in, `);
      const why = rows.some((r) => r.putIn === null) ? "\n\n_I can't say how one has done until you add what you put in: open the wallet in Daily and choose Add what you put in._" : "\n\n_Barakah doesn't look up market prices: each worth is the one in your wallet._";
      const list = rows.map((r) => line(r.w.name, `worth ${both(r.w, r.worth)}, ${put(r)}${bare(r)}`)).join("\n");
      if (/\b(?:best|worst|better|well|most|least)\b/.test(text) && rows.length > 1 && /\b(?:which|what|best|worst)\b/.test(text)) {
        const low = /\b(?:worst|least)\b/.test(text), known = rows.filter((r) => r.percent !== null).sort((x, y) => (y.percent - x.percent) * (low ? -1 : 1));
        if (known.length < 2) return { answer: `I can't say which did ${low ? "worst" : "best"}: ${known.length ? `only **${clean(known[0].w.name)}** has` : "none of your investments has"} what you put in recorded.\n${list}${why}` };
        return { answer: `**${clean(known[0].w.name)}** did ${low ? "worst" : "best"}${known.length < rows.length ? " of those with what you put in recorded" : ""}: ${moved(known[0])}.\n${list}${why}` };
      }
      if (rows.length === 1) {
        const [r] = rows;
        const lead = asksGain && r.gain === null ? `I can't say if **${clean(r.w.name)}** ${/\bworth (?:more|less)\b/.test(text) ? "is worth more or less than you paid" : "has made a gain or a loss"}: what you put in is not recorded.` : asksGain ? `**${clean(r.w.name)}** has ${moved(r)}.` : `**${clean(r.w.name)}** is worth **${both(r.w, r.worth)}** now.`;
        return { answer: `${lead}\n${line("Worth now", both(r.w, r.worth))}\n${line("You put in", r.putIn === null ? "not recorded" : both(r.w, r.putIn))}${r.gain === null ? "" : `\n${line(gainWord(r.gain), r.gain ? `${both(r.w, Math.abs(r.gain))}${r.percent === null ? "" : ` (${shareText(Math.abs(r.percent))} ${shareOf(r)})`}` : "none")}`}${r.cash === null ? "" : `\n${line("Cash, not invested", both(r.w, r.cash))}\n${line("Invested now", both(r.w, r.stake))}`}${why}` };
      }
      const all = sums.investing(chosen), one = (n) => money(sums.currency, n);
      const told = all.putIn === null ? "What you put in is not recorded." : `You put in ${one(all.putIn)}, and that is ${all.gain ? `a ${all.gain > 0 ? "gain" : "loss"} of ${one(Math.abs(all.gain))}` : "no change"}.${knownText(all) ? ` ${knownText(all)}, so this is about ${all.known === 1 ? "that one" : "those"}.` : ""}`;
      return { answer: `Your investments${chosen === invested || named.length ? "" : " there"} are worth **${one(all.worth)}** now. ${told}\n${list}${why}` };
    }
  }

  // ---- What was put into one thing: "how much have we put in SIP since 2025" ----
  let m = text.replace(/\bhow much (?!money\b|have\b|has\b|did\b|do\b)((?:the |my |our )?\w+(?: \w+)?) (have|did|do) (i|we) (?:done|do|made|make|put in|paid|pay|invest(?:ed)?)\b/, "how much $2 $3 put into $1").replace(/^\W*(?:the |my |our )?total (?:amount )?(?:put|invested|paid|contributed|moved) (?:in ?to|in|towards?) /, "how much have i put into ").match(/\bhow much (?:money )?(?:have|has|did|do) (?:i|we) (?:\w+ )?(?:put|paid|pay|invest(?:ed)?|contributed?|save[d]?) (?:in ?to|in|towards?) (?:the |my |our )?(.+?)(?=\s+(?:since|in|so far|this|last|from|until|over|till|each|every|a month|altogether|in total)\b|[?.!]*$)/);
  if (m) {
    const held = period ? [] : ((words) => (words.length ? invested.filter((w) => holds(w.name, words)) : []))(naming(m[1]));
    const part = period ? null : held.length ? held : inPart(naming(m[1]));
    const all = part?.length ? sums.investing(part) : null;
    if (all?.known) {
      const unit = part.length === 1 ? part[0].currency : sums.currency, one = part.length === 1 ? all.each.get(part[0].id) : all;
      return { answer: `You put in **${money(unit, one.putIn)}** so far. It is worth ${money(unit, all.known < all.count ? sums.investing(part.filter((w) => w.start != null)).worth : one.worth)} now${one.gain ? `, a ${one.gain > 0 ? "gain" : "loss"} of ${money(unit, Math.abs(one.gain))}` : ""}.${knownText(all) ? ` ${knownText(all)}, so this is about ${all.known === 1 ? "that one" : "those"}.` : ""}${part.length > 1 ? `\n${part.map((w) => line(w.name, all.each.get(w.id).putIn === null ? "what you put in is not recorded" : `${both(w, all.each.get(w.id).putIn)} put in, worth ${both(w)}`)).join("\n")}` : ""}` };
    }
    const words = naming(m[1]), into = words.length ? open.filter((w) => ["investing", "retirement", "children", "savings"].includes(w.kind) && holds(w.name, words)) : [];
    const rows = past.filter((e) => e.type === "transfer" && during(period)(e) && words.length && (holds(e.note || "", words) || into.some((w) => w.id === e.to)));
    if (rows.length) {
      const from = book.wallets.find((w) => w.id === rows[0].wallet), same = rows.every((e) => (book.wallets.find((w) => w.id === e.wallet)?.currency) === from?.currency);
      const total = sum(rows, (e) => (same ? e.amount : sums.worth(e))), unit = same ? from.currency : sums.currency, months = new Set(rows.map((e) => e.date.slice(0, 7))).size;
      return { answer: `You put **${money(unit, total)}**${unit === sums.currency ? "" : ` (${money(sums.currency, sums.convert(total, unit, sums.currency))})`} into ${clean(m[1].length < 5 ? m[1].toUpperCase() : m[1])} ${period?.name || "so far"}: ${rows.length} ${rows.length === 1 ? "payment" : "payments"} in ${months} ${months === 1 ? "month" : "months"}, the latest on ${longDay(rows.reduce((a, e) => (e.date > a ? e.date : a), ""))}.` };
    }
    if (part?.length) return { answer: `What you put into ${part.length === 1 ? `**${clean(part[0].name)}**` : "these wallets"} is not recorded. It is worth ${money(sums.currency, all.worth)} now. To follow it, open the wallet in Daily and choose **Add what you put in**.` };
  }

  // ---- Cash everywhere, and what is in the bank ----
  const CASH = ["spending", "cash", "savings"];
  if (/\b(?:total|all|altogether|combined|everywhere|overall)\b.*\b(?:cash|money in (?:the |our |my )?banks?)\b|\bcash\b.*\b(?:total|all (?:of )?(?:the |my |our )?(?:accounts?|wallets?|banks?|places?)|across|altogether|everywhere|combined|overall)\b|\bhow much (?:cash|ready money|liquid) (?:do|have) (?:we|i) (?:have|got|hold)\b(?!.*\b(?:in|on) (?:the |my |our )?(?:hand|wallet|purse|house)\b)/.test(text) && !/\b(?:zakat|spen[dt]|if|last|will|would)\b/.test(text)) {
    const list = open.filter((w) => CASH.includes(w.kind) && Math.abs(at(w)) > 0.004).sort((a, b) => sums.convert(at(b), b.currency, sums.currency) - sums.convert(at(a), a.currency, sums.currency));
    if (list.length) return { answer: `You have **${money(sums.currency, inOne(list))}** in cash, bank accounts and savings:\n${list.map((w) => line(w.name, both(w))).join("\n")}\n\n_Investments, loans and card debt are not in this._` };
  }
  if (/\b(?:my|our|the) bank(?: accounts?)?(?:'s)? balances?\b|\bbalances? (?:in|of|at) (?:my|our|the) banks?(?: accounts?)?\b|\bhow much (?:money )?(?:is|do (?:i|we) have) in (?:my|our|the) banks?(?: accounts?)?\W*$|\bin the bank\W*$/.test(text) && !/\b(?:wrong|incorrect|if|want|need|when)\b/.test(text)) {
    const list = open.filter((w) => ["spending", "savings"].includes(w.kind));
    if (list.length) return { answer: `Your bank balances, **${money(sums.currency, inOne(list))}** together:\n${list.map((w) => line(w.name, both(w))).join("\n")}` };
  }

  // ---- Taken out of savings ----
  if (/\b(?:t(?:ake|ook|aken|aking)|withdr[ae]w\w*|pull(?:ed)?|dip(?:ped)?|use[d]?|spen[dt]|remove[d]?|move[d]?|came|come|went|gone)\b.*\b(?:out of|from|into)\b.*\bsavings?\b|\bsavings? withdrawals?\b/.test(text) && !/\b(?:if|move \d|will|should|could|can)\b/.test(text) && !/\b(?:moved?|went|gone|came|come) into\b/.test(text) && !/\bbudget\b/.test(text)) {
    const own = open.filter((w) => w.kind === "savings"), ids = new Set(own.map((w) => w.id));
    const out = past.filter((e) => ids.has(e.wallet) && (e.type === "expense" || (e.type === "transfer" && !ids.has(e.to))) && during(period)(e));
    const when = period?.name || "so far";
    if (!own.length) return { answer: "None of your wallets is a savings wallet, so nothing could be taken out of one." };
    if (!out.length) return { answer: `Nothing was taken out of your savings ${when}. They hold **${money(sums.currency, inOne(own))}** now:\n${own.map((w) => line(w.name, both(w))).join("\n")}` };
    return { answer: `**${money(sums.currency, sum(out, (e) => sums.worth(e)))}** was taken out of your savings ${when}, in ${out.length} ${out.length === 1 ? "payment" : "payments"}:\n${[...out].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5).map((e) => line(e.note || nameOf(e.category), `${money(sums.currency, sums.worth(e))}, ${longDay(e.date)}`)).join("\n")}` };
  }

  // ---- A wallet with a goal ----
  const goals = open.filter((w) => Number(w.goal) > 0);
  if (goals.length && !/\b(?:put|add|move|set|change|make|create|new|delete|remove|should|first|or|if|vs)\b/.test(text) && !/\d/.test(text)) {
    const words = naming(text.replace(/\b(?:goals?|targets?|progress|close|near|far|doing|going|reach|more|need|needed|left|on|track|am|deposit|fund|savings?|saved|save|there|getting|along|towards?|still|finish|full|complete)\b/g, " "));
    const named = words.length ? goals.filter((w) => holds(w.name, words)) : [];
    const asks = /\b(?:goals?|targets?|progress|deposit|fund|on track|how (?:close|far|near)|how much more|still need)\b/.test(text) && /\b(?:how|what|whats|what's|are|am|progress|when|show)\b/.test(text);
    const list = named.length ? named : !words.length && /\bgoals\b/.test(text) ? goals : [];
    if (asks && list.length && !/\b(?:spen[dt]|budget|zakat|account balance)\b/.test(text)) {
      const told = list.map((w) => {
        const have = at(w), left = Math.max(0, w.goal - have), since = shift(today, -183);
        const pace = Math.max(0, sum(past.filter((e) => e.date > since && e.type === "transfer" && (e.to === w.id || e.wallet === w.id)), (e) => (e.to === w.id ? e.toAmount ?? sums.convert(e.amount, book.wallets.find((x) => x.id === e.wallet)?.currency || w.currency, w.currency) : -e.amount)) / 6);
        const months = pace > 0 ? Math.ceil(left / pace) : 0;
        return `**${clean(w.name)}:** ${both(w)} of ${money(w.currency, w.goal)}, **${Math.floor((have / w.goal) * 100)}%**. ${left ? `${money(w.currency, left)} to go${months && months < 600 ? `. At the ${money(w.currency, Math.round(pace * 100) / 100)} a month you put in lately, that is ${months} more ${months === 1 ? "month" : "months"}, about ${monthName(monthBack(today.slice(0, 7), -months))}` : ". Nothing was put in over the last 6 months"}.` : "You have reached it."}`;
      });
      return { answer: told.join("\n\n") };
    }
  }

  // How long until a bill: "how many days until rent".
  m = text.match(/\b(?:how (?:many days|many weeks|long)|days) (?:is it |are left |left )?(?:until|till|before|to) (?:the |my |our |next )*(.+?)(?: (?:is due|are due|due|payment|bill|again))*[?.!]*$/);
  if (m) {
    const words = naming(m[1]), next = words.length ? book.bills.filter((b) => b.next >= today && holds(`${b.note || ""} ${nameOf(b.category)}`, words)).sort((a, b) => (a.next < b.next ? -1 : 1))[0] : null;
    if (next) {
      const days = Math.round((Date.parse(next.next) - Date.parse(today)) / 864e5);
      return { answer: `${days === 0 ? "Today" : `**${days} ${days === 1 ? "day" : "days"}**`}: ${clean(next.note || nameOf(next.category))}, ${money(book.wallets.find((w) => w.id === next.wallet)?.currency || sums.currency, next.amount)}, is due on **${longDay(next.next)}**.` };
    }
  }

  // ---- When something was last paid, and how often ----
  m = text.match(/\bwhen (?:did|have) (?:i|we) (?:\w+ )?last (?:\w+ )?(?:pa(?:y|id)|buy|bought|visit(?:ed)?|call(?:ed)?|use[d]?|spen[dt](?: \w+)? on|go(?:ne)? to|went to|see|saw|shop(?:ped)? at|get|got|give|gave|have|had|hire[d]?)?\s*(?:for |to |at )?(?:the |my |our |a |an )?(.+?)[?.!]*$/) || text.match(/\b(?:when was the )?last time (?:i|we) (?:\w+ )?(?:for |to |at |on )?(?:the |my |our |a |an )?(.+?)[?.!]*$/) || text.match(/\bwhen was (?:the |my |our )?last (.+?)(?: (?:payment|visit|bill|paid))?[?.!]*$/) || text.match(/\bhow much (?:was|were|is|did (?:i|we) pay (?:on|for)) (?:the |my |our )?(?:last|latest|most recent) (?!\d|(?:day|week|month|quarter|year|weekend|night|spring|summer|autumn|winter)\b)(.+? (?:bill|payment|visit|refill|repair))[?.!]*$/);
  if (m) {
    const words = naming(m[1].replace(/ (?:bill|payment|visit)$/, ""));
    if (words.length) {
      const rows = past.filter((e) => e.type !== "income" && holds(`${about(e)} ${e.to ? book.wallets.find((w) => w.id === e.to)?.name || "" : ""}`, words)).sort((a, b) => (a.date < b.date ? 1 : -1));
      if (!rows.length && !/\b(?:i|we)\b/.test(text)) return null;
      if (!rows.length) return { answer: `I couldn't find any payment for “${clean(m[1])}” in your Daily. It may be under another name.`, choices: ["Show my latest transactions", "What bills do I have?"] };
      const [e] = rows, unit = book.wallets.find((w) => w.id === e.wallet)?.currency || sums.currency;
      return { answer: `The last one was on **${longDay(e.date)}**: ${clean(e.note || nameOf(e.category))}, **${money(unit, e.amount)}**${rows[1] ? `. The one before was on ${longDay(rows[1].date)}, ${money(book.wallets.find((w) => w.id === rows[1].wallet)?.currency || unit, rows[1].amount)}` : ". It is the only one in your Daily"}.` };
    }
  }
  m = text.replace(/\b(?:the )?(?:number of|how many) times (?:that )?(?=(?:i|we)\b)/, "how many times did ").match(/\bhow (?:many times|often) (?:did|have|do|has) (?:i|we) (?:\w+ )??(eat out|eaten out|ate out|dine out|(?:go|gone|went|been|buy|bought|shop|shopped|order|ordered|get|got|pay|paid|visit|visited|fill up|take|took|use|used)\b.*?)(?=\s+(?:in|during|this|last|since|over|so far|from|between|until|before|after|on|yesterday|today)\b|[?.!]*$)/);
  // "The year before last" is Daily's to work out.
  if (m && !/\bbefore (?:last|yesterday)\b/.test(text)) {
    const words = naming(m[1].replace(/\b(?:go|gone|went|been|buy|bought|shop|shopped|order|ordered|take|took|visit(?:ed)?|fill)\b/g, " ").replace(/^\s*up\b/, "fuel"));
    if (words.length) {
      const p = period || { start: `${today.slice(0, 4)}-01-01`, end: today, name: "this year" };
      const rows = past.filter((e) => e.type === "expense" && during(p)(e) && holds(about(e), words));
      if (!rows.length && !past.some((e) => holds(about(e), words))) return { answer: `I couldn't find “${clean(words.join(" "))}” in your Daily, so I can't count it. It may be under another name.`, choices: ["Show my latest transactions", "What are my top 5 categories?"] };
      const by = new Map(); for (const e of rows) by.set(e.note || nameOf(e.category), (by.get(e.note || nameOf(e.category)) || 0) + 1);
      return { answer: `**${rows.length} ${rows.length === 1 ? "time" : "times"}** ${p.name}${/^(?:eat|ate|dine)/.test(m[1]) ? "" : ` for “${clean(words.join(" "))}”`}, by the transactions in your Daily${rows.length ? `: ${money(sums.currency, sum(rows, (e) => sums.worth(e)))} in all.\n${[...by].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, c]) => line(n, `${c} ${c === 1 ? "time" : "times"}`)).join("\n")}` : "."}` };
    }
  }

  // ---- What came in from one thing, added up: "what did I earn from the India flat this year" ----
  m = text.match(/\b(?:what|how much)\b.*\b(?:earn|get|got|make|made|receive|earned|received)\b (?:in total )?from (?:the |my |our )?(.+?)(?= (?:in|during|over|since|so far|this|last)\b|[?.!]*$)/);
  if (m && /\b(?:india|usa|us|america|uk|dubai)\b/.test(m[1])) {
    const words = naming(m[1]), p = period || { start: `${today.slice(0, 7)}-01`, end: today, name: "this month" };
    const all = words.length > 1 ? past.filter((e) => e.type === "income" && holds(e.note || "", words)) : [], rows = all.filter(during(p));
    if (all.length) {
      const by = new Map();
      for (const e of rows) { const unit = book.wallets.find((w) => w.id === e.wallet)?.currency || sums.currency; by.set(unit, (by.get(unit) || 0) + e.amount); }
      const name = clean(all.at(-1).note);
      return { answer: rows.length ? `You earned ${[...by].map(([unit, n]) => `**${money(unit, n)}**`).join(" and ")} from **${name}** in Daily ${p.name}, in ${rows.length} payment${rows.length === 1 ? "" : "s"}.` : `Nothing came in from **${name}** in Daily ${p.name}.` };
    }
  }

  // ---- Money that came in from one thing: "did we get the rent from the india flat in november" ----
  m = text.match(/^(?:\w+ )?(?:did|have|has) (?:i|we)? ?(?:\w+ )??(?:get|got|receive[d]?|been paid|collect(?:ed)?|have)\s+(?:the |my |our |any )?(.+?)[?.!]*$/) || text.match(/^(?:has|did) (?:the |my |our )?(.+?) (?:come|came|arrive[d]?|been paid|been received|get paid)(?: in| through)?\b.*$/);
  if (m && !/\b(?:notification|email|invite|discount|cheaper|better|worse|more|less)\b/.test(m[1])) {
    const words = naming(m[1].replace(/\b(?:india|usa|us|america)\b/g, " ").replace(/\b(?:property|tenant|tenants)\b/g, "flat"));
    const all = words.length ? past.filter((e) => e.type === "income" && holds(about(e), words)) : [];
    if (all.length) {
      const p = period || { start: `${today.slice(0, 7)}-01`, end: today, name: "this month" };
      const rows = all.filter(during(p)).sort((a, b) => (a.date < b.date ? 1 : -1)), unit = (e) => book.wallets.find((w) => w.id === e.wallet)?.currency || sums.currency;
      if (rows.length) return { answer: `Yes. ${rows.slice(0, 3).map((e) => `**${clean(e.note || nameOf(e.category))}**, ${money(unit(e), e.amount)}, came in on **${longDay(e.date)}**`).join("; ")}.` };
      const last = all.sort((a, b) => (a.date < b.date ? 1 : -1))[0];
      return { answer: `No, there is none in your Daily ${p.name}. The last was ${clean(last.note || nameOf(last.category))}, ${money(unit(last), last.amount)}, on ${longDay(last.date)}.` };
    }
  }

  // ---- Bills and subscriptions ----
  const month = text.match(new RegExp(`\\bdue (?:in|during) (${N})\\b`))?.[1];
  if ((month || /\b(?:upcoming|coming up|due (?:soon|next|this week|this month|next week|next month)|next)\b.*\b(?:bills?|payments?)\b|\b(?:bills?|payments?)\b.*\b(?:coming up|coming|upcoming|due|next|ahead|soon)\b|\bwhat(?:'?s| is| are)? (?:all )?(?:due|coming up)\b|\b(?:have|need|got) to pay\b.*\b(?:next|this|soon|coming)\b/.test(text)) && !/\b(?:loan|overdue|how do|how much|remind\w*|set up|add|last|average|if|budget|zakat|when is|when's|tax(?:es)?)\b/.test(text)) {
    let [from, end, when] = [today, shift(today, /\bweek\b/.test(text) ? 7 : 31), `in the next ${/\bweek\b/.test(text) ? 7 : 31} days`];
    if (month) {
      const at = numberOf(month), first = `${Number(today.slice(0, 4)) + (at < Number(today.slice(5, 7)) ? 1 : 0)}-${String(at).padStart(2, "0")}`;
      [from, end, when] = [first === today.slice(0, 7) ? today : `${first}-01`, lastDay(first), `in ${monthName(first)}`];
    }
    /** The next time after a day, on the same day of the month when that month has it. */
    const after = (b, d) => {
      if (b.repeats === "day" || b.repeats === "week") return shift(d, b.repeats === "day" ? 1 : 7);
      const next = monthBack(d.slice(0, 7), b.repeats === "year" ? -12 : -1), day = String(b.start || b.next).slice(8);
      return `${next}-${day > lastDay(next).slice(8) ? lastDay(next).slice(8) : day}`;
    };
    const out = [];
    for (const b of book.bills) if (b.type !== "income") for (let d = b.next, i = 0; d && d <= end && i < 400; i += 1, d = after(b, d)) if (d >= from) out.push({ ...b, day: d });
    out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
    const unit = (b) => book.wallets.find((w) => w.id === b.wallet)?.currency || sums.currency;
    if (!book.bills.length) return { answer: "No repeating bills are set up in your Daily, so I can't see what is coming up. Add them under **Daily tools › Repeating**.", choices: ["How do I let bills add themselves?", "What will I spend next month?"] };
    if (!out.length) return { answer: `No repeating bill in your Daily is due ${when}.`, choices: ["What bills do I have?", "What will I spend next month?"] };
    return { answer: `Coming up ${when}, **${money(sums.currency, sum(out, (b) => sums.convert(b.amount, unit(b), sums.currency)))}** in all:\n${out.map((b) => line(b.note || nameOf(b.category), `${money(unit(b), b.amount)}, ${longDay(b.day)}`)).join("\n")}\n\n_Only bills set to repeat in your Daily are here._` };
  }
  if (/\bsubscri(?:ptions?|bed)\b/.test(text) && (/\b(?:cancel|drop|stop|end|get rid|need|worth|keep|which|what|list|any|show|have|all|paying for|my|our)\b/.test(text)) && !/\b(?:budget|how much (?:did|have|do|does|will|are|is)|spen[dt]\w*|compare|than|last year|20\d\d|total|average|if|percent\w*|add|every|expenses?|days?|weeks?|today|yesterday|jan(?:uary)?|feb(?:ruary)?|march|april|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|costs?|pa(?:y|id)(?! for (?:my |our |any )?subscriptions?\W*$)|months?|show .*(?:month|year)|chart|categor\w*|more|less)\b/.test(text)) {
    const subs = regular().filter((b) => SUBSCRIPTIONS.test(b.category) || /\b(?:gym|membership|streaming|music|cloud|app store)\b/i.test(`${b.name}`)).sort((a, b) => aYear(b) - aYear(a));
    if (!subs.length) return { answer: "I can't find a subscription in your Daily: no repeating bill, and nothing with the same name and amount each month.", choices: ["What bills do I have?", "Where can I save money?"] };
    return { answer: `You pay for ${subs.length} ${subs.length === 1 ? "subscription" : "subscriptions"}, **${money(sums.currency, sum(subs, aYear))}** a year in all:\n${subs.map((b) => line(b.name, `${each(b)}, ${money(sums.currency, aYear(b))} a year`)).join("\n")}\n\nI can't see how much you use each one. Start with any you have not used in the last month: stopping the first saves ${money(sums.currency, aYear(subs[0]))} a year.` };
  }
  if (/\b(?:bills?|contracts?|costs?|payments?)\b.*\b(?:negotiat\w*|haggle|bargain|renegotiat\w*|get (?:lower|cheaper|a better)|switch(?:ed)?|shop around)\b|\b(?:negotiat\w*|haggle|bargain|switch|shop around)\b.*\b(?:bills?|provider|supplier|contract)\b/.test(text)) {
    const CAN = /\b(?:internet|broadband|wifi|phone|mobile|insurance|electric\w*|gas|energy|tv|cable|water|rent)\b/i;
    const list = regular().filter((b) => CAN.test(`${b.name} ${b.category}`)).sort((a, b) => aYear(b) - aYear(a));
    if (list.length) return { answer: `These are the regular bills where asking for a better price, or comparing other companies, is common:\n${list.map((b) => line(b.name, `${each(b)}, ${money(sums.currency, aYear(b))} a year`)).join("\n")}\n\nPhone, internet and insurance are usually the easiest: ask before the contract renews, with another company's price in hand. A tenth off all of these would be ${money(sums.currency, sum(list, aYear) * 0.1)} a year.` };
    return { answer: "I can't find a regular phone, internet, insurance or energy bill in your Daily. Those are usually the easiest to get a better price on.", choices: ["What bills do I have?", "Where can I save money?"] };
  }
  // What one bill costs: "netflix how much a month", "what do we pay for Spotify".
  if (!period && !/\b(?:went|days?|weeks?|today|yesterday)\b/.test(text) && /\b(?:how much|what|whats|cost\w*|price|a month|monthly|per month|each month|every month)\b/.test(text) && !/\b(?:did|last|past|20\d\d|this year|years?|since|total|all|if|budget|left|average|spen[dt]\w*|cancel|drop|stop|change|set|when|why|which|should|will|next|than|compare\w*|categor\w*|worth|balance|owe|save)\b/.test(text)) {
    const words = naming(text.replace(/\b(?:costing|price|priced|charge[ds]?|charging|monthly|subscription|bill|membership|fee)\b/g, " ")), found = words.length ? regular().filter((b) => holds(b.name, words)) : [];
    if (found.length === 1 && !past.some((e) => e.type === "expense" && nameOf(e.category).toLowerCase() === found[0].name.toLowerCase())) return { answer: `**${clean(found[0].name)}** is **${each(found[0])}**, which is ${money(found[0].currency, found[0].amount * (YEARLY[found[0].repeats] || 12))} a year.${found[0].next ? ` The next one is on ${longDay(found[0].next)}.` : ""}` };
  }

  // ---- The budget of one category ----
  if (/\bbudget\b/.test(text) && /\b(?:what|whats|what's|how much|show)\b|^\W*(?:the |my |our )?budget for\b/.test(text) && !/\b(?:should|suggest|make|create|set|change|left|over|under|remaining|if|next|how do|where|app|add|recommend|vs|versus|actual)\b/.test(text)) {
    const words = naming(text.replace(/\bbudget(?:ed)?\b/g, " "));
    const cats = words.length ? book.categories.filter((c) => !c.removed && holds(c.name, words)) : [];
    // "The budget for Netflix": a shop or a bill has none of its own, only its category.
    if (words.length && !cats.length && !/\b(?:daily|family|monthly|month|total|whole|household|week|weekly|day)\b/.test(text)) {
      const seen = [...past].reverse().find((e) => holds(e.note || "", words)), group = seen && nameOf(seen.category);
      if (group) return { answer: `There is no budget for **${clean(seen.note)}** on its own. It counts towards **${clean(group)}**.`, choices: [`What is my ${group.toLowerCase()} budget?`, "What is my budget?"] };
    }
    if (cats.length === 1) {
      const lines = (book.budget?.sections || []).flatMap((s) => s.lines.filter((l) => l.category === cats[0].id).map((l) => ({ country: s.country, amount: l.amount })));
      if (!lines.length) return { answer: `There is no budget for **${clean(cats[0].name)}** in your Daily yet.`, choices: [`Set my ${cats[0].name.toLowerCase()} budget to 100`, "What is my budget?"] };
      const month = { start: `${today.slice(0, 7)}-01`, end: today };
      const told = lines.filter((l) => l.amount > 0).map((l) => {
        const here = new Set(book.wallets.filter((w) => !l.country || (w.country || (w.currency === "INR" ? "IN" : "US")) === l.country).map((w) => w.id));
        const unit = book.wallets.find((w) => here.has(w.id))?.currency || sums.currency;
        const spent = sum(past.filter((e) => e.type === "expense" && e.category === cats[0].id && here.has(e.wallet) && during(month)(e)), (e) => sums.convert(e.amount, book.wallets.find((w) => w.id === e.wallet).currency, unit));
        return { l, unit, spent };
      });
      if (told.length) return { answer: `Your budget for **${clean(cats[0].name)}** is ${told.map((x) => `**${money(x.unit, x.l.amount)}** a month`).join(" and ")}. This month you have spent ${told.map((x) => `${money(x.unit, x.spent)}, ${x.spent > x.l.amount ? `${money(x.unit, x.spent - x.l.amount)} over` : `so ${money(x.unit, x.l.amount - x.spent)} is left`}`).join("; and ")}.` };
    }
  }

  // ---- Money sent to another country ----
  m = text.match(/\b(?:send|sent|sending|transfer(?:red)?|remit\w*|move[d]?)\b.*\b(?:to|back) (?:to )?(india|the usa|usa|america|home)\b/);
  if (m && /\b(?:how much|what|how often)\b/.test(text) && !/\b(?:if|should|can|could)\b/.test(text)) {
    const code = m[1] === "india" || m[1] === "home" ? "IN" : "US", placeOf = (id) => { const w = book.wallets.find((x) => x.id === id); return w?.country || (w?.currency === "INR" ? "IN" : "US"); };
    const p = period || { start: `${today.slice(0, 4)}-01-01`, end: today, name: "this year" };
    const rows = past.filter((e) => e.type === "transfer" && placeOf(e.to) === code && placeOf(e.wallet) !== code && during(p)(e)), land = code === "IN" ? "India" : "the USA";
    if (!rows.length) return { answer: `Your Daily has no money sent to ${land} ${p.name}: no transfer from a wallet in another country to one there. If you do send some, add it as a **transfer** between the two wallets and I can add it up.`, choices: [`How much did I spend in ${land} this year?`, "What are my wallet balances?"] };
    const months = p.start.slice(0, 4) === today.slice(0, 4) ? Number(today.slice(5, 7)) : 12, total = sum(rows, (e) => sums.worth(e));
    return { answer: `You sent **${money(sums.currency, total)}** to ${land} ${p.name}, in ${rows.length} ${rows.length === 1 ? "transfer" : "transfers"}: about **${money(sums.currency, total / months)}** a month.` };
  }
  return null;
}
