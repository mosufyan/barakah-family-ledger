/**
 * "Look at the last few months: where am I spending more, and how can we spend less?"
 * Worked out here from what the person may already see, in plain sums: nothing goes to an AI service.
 */
import { xyChart } from "./yearChart.js";

const STUDY = /\banaly[sz]\w*|\banalysis\b|\binsights?\b|\b(?:review|understand|study|look (?:at|over|into|through)|go through|check) (?:\w+ ){0,3}(?:spending|expenses|finances|habits)\b|\bspending (?:habits?|patterns?|trends?)\b|\boverspen\w*|\b(?:spen[dt]\w*|paying|pay) (?:too much|more than (?:usual|normal|before)|the most|more)\b(?!\s+(?:in|on|than|or)\b)/i;
const LESS = /\b(?:minimi[sz]e|reduce|lower|cut(?:ting)?(?: down| back)?|trim|bring down|control|decrease|shrink)\b(?=.*\b(?:spen\w*|expens\w*|costs?|bills?|budget|outgoings?)\b)|\b(?:spend|pay) less\b|\bsave (?:more|some|extra)\b|\b(?:where|how) (?:can|could|do|should|to) (?:i|we)?\s*(?:start )?(?:save|saving)\b/i;
/** Asked for sums and advice over some months, not for one figure. */
export const asksForInsight = (text) => {
  const said = String(text || "");
  // Setting two countries, months or years side by side asks for figures, not for advice.
  if (/\b(?:which|what)\s+(?:home|house|country|month|year)\b/i.test(said) || /,\s*(?:in\s+)?(?:the\s+)?\w+\s+or\s+(?:in\s+)?(?:the\s+)?\w+\W*$/i.test(said)) return false;
  return (STUDY.test(said) || LESS.test(said)) && !/\bzakat\b|\bsave (?:it|this|that|the)\b|\b(?:add|delete|remove|change|edit)\b/i.test(said) && !/^\W*(?:compare|did|do|have|are|is) .*\bthan\b/i.test(said);
};

/** Costs people cannot simply spend less on, or would not want to. Everything else is worth a look. */
const NEEDED = /\b(?:rent|mortgage|loans?|debts?|emi|insurance|tax(?:es)?|zakat|charity|sadaqah|giving|donation|educat\w*|school|tuition|college|health|medic\w*|doctor|dental|pharmacy|hospital|baby|child\w*|parents?|family|support|visa|immigration|legal)\b/i;
const SUBSCRIPTIONS = /\bsubscriptions?\b|\bstreaming\b/i;
const NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const nameOf = (month) => `${NAMES[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
const short = (month) => `${NAMES[Number(month.slice(5)) - 1].slice(0, 3)} ${month.slice(2, 4)}`;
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
  const last = Number(today.slice(8)) >= 25 ? now : monthBack(now, 1);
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
  const n = months.length;
  const inside = (list, set) => list.filter((x) => set.includes(x.month));
  const now = inside(spent, months);
  const total = sum(now, (x) => x.amount);
  const span = n === 1 ? `in ${nameOf(months[0])}` : `from ${nameOf(months[0])} to ${nameOf(months[n - 1])}`;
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
    : `${who} spent **${money(monthly(total))}** a month${place} ${span}${change}.`;
  const rows = ranked.slice(0, 6).map((c) => [c.name, c.amount]);
  const rest = total - sum(rows, ([, a]) => a);
  if (rest > 0.004) rows.push(["Everything else", rest]);
  const unique = new Map();
  for (const [name, amount] of rows) unique.set(clean(name).slice(0, 28), (unique.get(clean(name).slice(0, 28)) || 0) + amount);
  const parts = [head];
  if (shown.length > 1) {
    parts.push(xyChart({
      title: "Month by month", years: shown.map(short), yLabel: unit,
      series: [{ values: barsFor(spent) }, ...(line.length ? [{ kind: "line", values: barsFor(earned) }] : [])],
    }));
    if (line.length) parts.push("_Bars show spending; the line shows income._");
  }
  parts.push(`\`\`\`mermaid\npie title Where it went\n${[...unique].map(([name, a]) => `  "${name}" : ${Math.round(a * 100) / 100}`).join("\n")}\n\`\`\``);
  if (grown.length) {
    parts.push(`### What went up\n${grown.map((c) => `- **${clean(c.name)}:** ${money(monthly(c.amount))}${lasting}, ${c.was > 0 ? `up ${money(c.up)}` : "new"}`).join("\n")}`);
  }
  const single1 = ranked.filter(once).slice(0, 2);
  if (single1.length) parts.push(`_One-time: ${single1.map((c) => `${clean(c.biggest.note || c.name)}, ${money(c.biggest.amount)} in ${nameOf(c.biggest.month)}`).join("; ")}. Not counted as a habit._`);
  if (chosen.length) {
    parts.push(`### Where you could save\n${chosen.map((x) => `- **${clean(x.name)}:** ${x.text} saves ${money(x.save)}${n === 1 ? "" : " a month"}`).join("\n")}`);
    parts.push(`Together that is about **${money(together)}** a month, or **${money(together * 12)}** a year.`);
  } else parts.push("Nothing stands out to cut: most of it went on things you need, and nothing else grew.");
  if (months.includes(today.slice(0, 7))) parts.push(`_${nameOf(today.slice(0, 7))} is not over yet._`);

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
  const rows = (type) => book.entries.filter((e) => e.type === type && e.date <= today)
    .map((e) => ({ month: e.date.slice(0, 7), amount: sums.worth(e), note: String(e.note || "").trim(), ...nameOfCategory(e.category) }));
  const months = monthsAsked(text, today);
  const end = `${months.at(-1)}-28`;
  const plans = new Map();
  for (const s of sums.progress({ start: `${months.at(-1)}-01`, end }).sections) for (const l of s.lines) if (l.planned > 0) plans.set(nameOfCategory(l.category).name, l.planned);
  return studySpending({ spent: rows("expense"), earned: rows("income"), months, money, unit: sums.currency, place, plans, single: true, today });
}
