/**
 * Goals, long-term saving, an emergency fund, paying off debt, investing more, and a check-up of someone's money.
 * Plain sums over what is already saved, worked out on this server: nothing goes to an AI service. No growth is
 * ever assumed, and nothing here says what to buy: that is not ours to advise on.
 */
import { MONEY } from "../../src/countries.js";
import { MONTH_NAMES, monthBack, monthName, monthShort, NEEDED } from "./insights.js";
import { moneySaid, withoutMoneyWords } from "./moneySaid.js";
import { plainQuestion } from "./plainQuestion.js";
import { withoutGreeting } from "./sameQuestion.js";
import { usualMonth, usualOf } from "./usualMonth.js";
import { firstMonth, learnFrom, plain, spanOf } from "./planAhead.js";
import { xyChart } from "./yearChart.js";

const MONTH = `(${MONTH_NAMES.map((m) => m.toLowerCase()).join("|")}|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)`;
const SCALE = { k: 1e3, thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, million: 1e6, crore: 1e7 };
const PER = "(?:a|per|each|every|\\/)\\s*(month|year|week|day)|\\b(monthly|yearly|weekly|daily|annually)\\b";
const NEVER_ENDS = 1200;

const sum = (list, by = (x) => x) => list.reduce((s, x) => s + by(x), 0);
const later = (month, n) => monthBack(month, -n);
const apart = (from, to) => (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5)) - Number(from.slice(5));
const lasts = (n) => {
  const [y, m] = [Math.floor(n / 12), n % 12];
  const words = [y ? `${y} year${y === 1 ? "" : "s"}` : "", m ? `${m} month${m === 1 ? "" : "s"}` : ""].filter(Boolean).join(" and ");
  return n > 12 && y && m ? `${words} (${n} months)` : words;
};
const listed = (words) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);
const safe = (name) => String(name || "Other").replace(/[*"`\n[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40) || "Other";

/** The numbers in a question: how long, until when, at what rate, and each amount with "a month" beside it or not. */
export function readNumbers(message, today) {
  let text = withoutMoneyWords(plain(message)).replace(/\ba (year|month)\b(?= from now)/g, "1 $1").replace(/(\d)\s+(?:saved|invested|put (?:aside|away|by)|set aside)\s+(?=(?:a|per|each|every)\s+(?:month|year|week)\b)/g, "$1 ").replace(/\b(?:going by|based on|looking at|using|like in|from)\s+20\d\d\b/g, " ").replace(/\bhalf a year\b/g, "6 months").replace(/\ba decade\b/g, "10 years").replace(/\b(?:a )?couple of (?=years|months)/g, "2 ");
  const now = today.slice(0, 7);
  let rate = null, months = 0, until = "";
  text = text.replace(/(\d+(?:\.\d+)?)\s*(?:%|percent\b)/, (_, n) => { rate = Number(n); return " "; });
  text = text.replace(new RegExp(`\\b(?:by|before|until|till|in)\\s+(?:the\\s+)?(?:end\\s+of\\s+|start\\s+of\\s+|beginning\\s+of\\s+)?(?:next\\s+)?${MONTH}\\b(?:,?\\s+(20\\d\\d))?`), (all, name, year) => {
    const m = String(MONTH_NAMES.findIndex((x) => x.toLowerCase().startsWith(name.slice(0, 3))) + 1).padStart(2, "0");
    until = year ? `${year}-${m}` : `${now.slice(0, 4)}-${m}` > now ? `${now.slice(0, 4)}-${m}` : `${Number(now.slice(0, 4)) + 1}-${m}`;
    return " ";
  });
  if (!until) text = text.replace(/\b(?:by|before|until|till|in)\s+(?:the\s+)?(?:(end|start|beginning)\s+of\s+)?(20\d\d|next year|(?:this|the) year)\b/, (all, side, year) => {
    const y = /next/.test(year) ? Number(now.slice(0, 4)) + 1 : /year/.test(year) ? Number(now.slice(0, 4)) : Number(year);
    until = side && side !== "end" ? `${y}-01` : `${y}-12`;
    return " ";
  });
  text = text.replace(/\b(\d+(?:\.\d+)?)\s*[- ]?(years?|yrs?|months?|weeks?)\b/g, (_, n, unit) => { months += Math.round(Number(n) * (/^y/.test(unit) ? 12 : /^w/.test(unit) ? 12 / 52 : 1)); return " "; });
  const past = until && until <= now && !months ? until : "";
  if (until && !months) months = Math.max(0, apart(now, until));
  const amounts = [];
  const found = new RegExp(`(?:\\p{Sc}|\\brs\\.?)?\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*(k|thousand|lakhs?|lac|million|crore)?\\b(?:\\s*(?:dollars?|rupees?|usd|inr|bucks|more|extra))*\\s*(?:${PER})?`, "gu");
  for (const m of text.matchAll(found)) {
    const n = Number(m[1].replace(/,/g, "")) * (SCALE[m[2]] || 1);
    const per = m[3] || { monthly: "month", yearly: "year", annually: "year", weekly: "week", daily: "day" }[m[4]] || "";
    if (n > 0) amounts.push({ n, per, at: m.index });
  }
  const each = amounts.find((x) => x.per);
  const start = amounts.find((x) => !x.per && /\b(?:start(?:ing)? with|(?:already|now) (?:have|saved|got)|(?<!\b(?:will|would|can|could|should|do|did|until|till|before) )(?:i|we) (?:have|have got|got)(?: saved)?|on top of)\s*\p{Sc}?\s*$/u.test(text.slice(0, x.at + 1).replace(/[\d\s]*$/, " ").replace(/\p{Sc}\s*$/u, "")));
  return {
    text, rate, past, months: Math.max(0, months), until: until || (months > 0 ? later(now, months) : ""),
    monthly: each ? each.n / { month: 1, year: 12, week: 12 / 52, day: 12 / 365 }[each.per] : 0,
    start: start?.n || 0, target: amounts.find((x) => !x.per && x !== start)?.n || 0,
  };
}

const PUT = /\b(?:mov(?:e|ing)|sav(?:e|es|ed|ing)|put(?:ting)? (?:aside|away|by)|set(?:ting)? aside|invest(?:ing)?|collect|accumulate|reach|goal|target)\b/;
const DEBT = /\b(?:debts?|loans?|mortgage|emis?|credit cards?|what i owe|owe)\b/;
const RULE = /\b50\W{0,3}30\W{0,3}20\b|\bneeds?\b.{0,12}\b(?:and|vs|versus|or|from)\b.{0,8}\bwants?\b|\bwants?\b.{0,8}\b(?:and|vs|versus|or|not)\b.{0,8}\bneeds?\b/;
const RISE = /\b(?:if|what would|would|with|assum\w+|suppos\w+)\b.*\b(?:(?:income|salary|pay|earnings?|wages?)\b.{0,16}\b(?:went up|goes up|go up|rises?|rose|increase[sd]?|grew|grows?)\b.{0,16}\d|\d ?(?:%|percent).{0,12}\b(?:raise|pay rise|increment|hike|more (?:pay|income|salary))\b|\b(?:raise|pay rise|increment|hike) of \D{0,3}\d)/;
const DROP = /\b(?:income|salary|pay|earnings?|wages?)\b.{0,24}\b(?:drop|fall|fell|decrease|reduce|go(?:es)? down|cut|less|lower)\w*\b.{0,24}(?:\d|\bhalf\b)|(?:\d ?(?:%|percent)|\bhalf\b).{0,12}\b(?:less|lower|smaller|cut in) (?:my |our |the )?(?:pay|income|salary|wages?)\b/;
/** "Save $20,000 in 4 years" is a goal and "add up my accounts" a question, though both begin like something to add. */
export const asksNotAdds = (message, today) => /^\W*(?:please\s+)?set aside\b/i.test(message) || /^\W*(?:please\s+)?set (?:up )?(?:a |my )?(?:savings? )?(?:goal|target)\b/i.test(message) || /^\W*(?:please\s+)?(?:add|sum|total) up\b/i.test(withoutGreeting(message)) || /\b50\W{0,3}30\W{0,3}20\b/.test(message) || /^\W*(?:please\s+)?put (?:my|our) (?:year|month|spending|money) (?:in|into)\b/i.test(message) || (String(message).split(/\s+/).length > 14 && !/^\W*(?:please\s+)?(?:add|record|log|enter|save|note|put|i (?:just )?(?:paid|spent|bought|earned|got|received))\b/i.test(message) && /\b(?:can|should|could|do|will|would) (?:i|we)\b/i.test(message)) || (/\bsave\b(?! (?:it|this|that)\b)/i.test(message) && Boolean(asksForGoal(plainQuestion(message, today), today)));

/**
 * @param {string} message @param {string} today
 * @returns {"" | "rule" | "drop" | "check" | "safety" | "debt" | "invest" | "grow" | "goal" | "reach" | "monthly" | "plan"}
 */
export function asksForGoal(message, today) {
  // Target is a shop, too: "spent 30 dollars at target".
  const text = plain(message).replace(/\b(?:at|from) target\b/g, " ");
  if (/\b(?:did|have|had) (?:i|we|my|our)\b(?! enough)/.test(text.replace(/\b(?:when will|will|how long until|until) (?:i|we) have\b|\bhow many months of (?:expenses|spending|costs) (?:do )?(?:i|we)? ?have (?:i |we )?(?:saved|ready)?|\bhow many months of (?:expenses|spending|costs) have (?:i|we) (?:saved|got)\b/g, " ")) || /^\W*(?:add|delete|remove|record|log|move|transfer|change|edit|set|clear|invite|freeze)\b/.test(text) || /\bshould (?:i|we) (?:take|get|apply)\b/.test(text)) return "";
  if (RULE.test(text)) return "rule";
  if (DROP.test(text) || RISE.test(text)) return "drop";
  if (/\bhow much (?:can|could|should) (?:we|our (?:family|household)) (?:save|put aside|set aside)(?: (?:each|every|a|per) month| monthly)?\W*$|\bhow much (?:money )?(?:will|would|could) (?:we|our (?:family|household)) have (?:saved )?(?:by|in) (?:\w+ )?20\d\d\b/.test(text)) return "plan";
  if (/\bbudgets?\b/.test(text)) return "";
  if (/\b(?:is|are) (?:my|our)(?: family's)? (?:money|finances) in (?:good|bad|ok(?:ay)?) (?:shape|order)\b|\b(?:am i|are we) (?:good|bad|ok(?:ay)?) with (?:my |our )?money\b|\bhow (?:healthy|good|bad|strong) (?:is|are) (?:my|our)(?: family's)? (?:finances|money)\b|\brun(?:ning)? out of money (?:every|each) month\b/.test(text)) return "check";
  const both = readNumbers(message, today);
  if (both.target && both.monthly && /\bemergency\b/.test(text) && /\bhow long\b|\bwhen\b/.test(text)) return "reach";
  if (/\b(?:my|our) (?:finances|money)\b.*\bhealth check\b|\b(?:rate|score|grade|judge) (?:my|our) (?:finances|money|spending)\b|\bwhat should (?:i|we) do (?:next )?with (?:my|our) money\b/.test(text)) return "check";
  if (/\b(?:financial|money|finance) (?:health|check[- ]?up|situation|position|status|advice|tips)\b|\b(?:how|what) (?:am i|are we|is (?:my|our|the) family) (?:doing|standing) (?:financially|with (?:my|our|the) (?:own )?(?:money|finances))\b|\b(?:check|review|improve|fix|sort out|manage|handle) (?:my|our) (?:finances|money)(?: better)?\b|\b(?:am i|are we) (?:doing )?(?:ok(?:ay)?|well|good|fine|healthy|on (?:the )?right track) (?:financially|with (?:my|our) (?:money|finances))\b|\bbetter with (?:my |our )?money\b|\bfinancially (?:healthy|stable|secure|fit)\b|\b(?:is|are) (?:my|our) (?:spending|finances|money) (?:healthy|ok(?:ay)?|good|normal|under control|in order)\b/.test(text)) return "check";
  if (/\b(?:am i|are we|is (?:my|our) family) (?:ready|prepared) for (?:an |any )?emergenc(?:y|ies)\b|\bhow (?:long|many months) (?:could|can|would|will) (?:i|we|(?:my|our) family) (?:cover|live|last|survive|manage|pay)\b.*\b(?:without|no|if|with my savings|on my savings)\b|\bhow many months of (?:expenses|spending|costs) (?:do|have|are)\b/.test(text)) return "safety";
  if (/\brainy[- ]day (?:money|fund|savings?)\b.*\b(?:enough|last|cover|months?)\b|\bhow much (?:should|must|do) (?:i|we) (?:need to )?(?:keep|have|save|set aside|put aside) (?:for|in case of) (?:an )?emergenc(?:y|ies)\b/.test(text)) return "safety";
  if (/\bemergency (?:fund|money|savings?|cash|cushion)\b|\bhow (?:long|many months) (?:would|will|can|could|do|does) (?:my|our) (?:savings?|money|cash) (?:last|cover)\b|\bif (?:i|we) (?:lose|lost) (?:my|our) (?:job|income|salary)\b|\blive (?:off|on) (?:my|our) savings\b/.test(text)) return "safety";
  if (/\b(?:double|triple) (?:my|our) (?:savings|money)\b/.test(text)) return "goal";
  const n = readNumbers(message, today);
  // "Pay off $8,000" is a debt, whatever it is called.
  if (n.target && n.monthly && /\bpay(?:ing)? (?:it )?off\b/.test(text)) return "debt";
  if (DEBT.test(text) && (/\b(?:pay(?:ing)?|paid) (?:it |them |this |everything )?(?:off|down|back)\b|\bclear\b|\bget (?:rid|out) of\b|\bfinish\b|\bdebt[- ]free\b|\bhow long\b|\bfaster\b|\bsooner\b/.test(text) || n.monthly)) return "debt";
  // What is owed is in their own wallets. Zakat that is owed is another question.
  if (!/\b(?:zakat|we|our|us|family|household)\b/.test(text) && !n.target && /^\W*(?:(?:how much|what) (?:do|does) (?:i|my) .*\bowe\b|how much debt\b|(?:what (?:are|is) )?(?:my|the) (?:total |current )?debts?\W*$|(?:what is |what's )?(?:the )?total (?:debt )?(?:that )?i owe\b|how (?:big|large|much) (?:are|is) my (?:total )?debts?\b|am i in debt\b|do i have (?:any )?debts?\b)/.test(text)) return "debt";
  const total = n.target > 0;
  if (n.monthly && !total && (PUT.test(text) || /\b(?:grow|add up|be worth)\b/.test(text)) && n.months > 0) return "grow";
  if (n.monthly && total && (PUT.test(text) || /\bhow long\b|\bwhen (?:will|would|can|could)\b/.test(text))) return /\bhow much\b/.test(text) && n.months ? "grow" : "reach";
  if (n.monthly && n.start && n.months > 0) return "grow";
  if (n.monthly && !total && !n.start && /\b(?:sav(?:e|ing)|put aside|set aside|repairs? pot)\b/.test(text) && /\b(?:how|want|need|help|can|could|plan|goal|like|if|pot|fund)\b/.test(text)) return "monthly";
  if (total && !n.monthly && (/\bafford\b|\b(?:at|with) (?:my|our) (?:usual|current|normal) pace\b/.test(text) || /\bhow (?:long|many (?:months|years))\b.*\buntil (?:i|we)(?: will)? (?:have|reach|get)\b|\bwhen will (?:i|we) have saved\b|\b(?:my|our) goal is\b/.test(text))) return "goal";
  if (total && !n.monthly && n.months > 0 && /^\W*save\b/.test(text)) return "goal";
  if (total && (PUT.test(text) || /\b(?:needs?|wants?|afford|buy|to have)\b/.test(text)) && (n.months > 0 || n.until) && !/\b(?:spen[dt]|cost)\b/.test(text)) return "goal";
  if (total && /\b(?:sav(?:e|ing)|put aside|set aside|goal|target|collect)\b/.test(text) && /\b(?:want|need|goal|target|how|plan|help|like|dream|when)\b/.test(text) && !/\b(?:in|have) (?:my )?savings\b/.test(text)) return "goal";
  if (/\bshould (?:i|we) (?:start )?(?:invest(?:ing)?|(?:a |an )?sip)\b/.test(text)) return "invest";
  if (!total && !n.monthly && (/\b(?:am i|are we|is (?:my|our) family|do (?:i|we)) invest(?:ing)? enough\b|\bwhat (?:share|part|portion|percent\w*) of (?:my|our)(?: family's)? income (?:do|does|am|are|is) (?:i|we|(?:my|our) family) invest(?:ing)?\b/.test(text))) return "invest";
  if (!total && !n.monthly && /\bhow much more (?:can|could|should) (?:i|we|(?:my|our) (?:family|household)) (?:\w+ )?invest\b|\b(?:put|move|get) more (?:money )?into (?:my |our )?(?:investments?|investing)\b/.test(text)) return "invest";
  if (/\b(?:invest (?:more|better|regularly)|start investing)\b|\b(?:improve|increase|grow|boost|raise|build)\b.*\binvest(?:ments?|ing)?\b|\bhow (?:much|can|could|should|do) (?:can |could |should )?(?:i|we) (?:be )?(?:afford to )?(?:start )?invest(?:ing)?\b/.test(text) && !/\b(?:next|coming) (?:month|year)\b|\b20\d\d\b/.test(text)) return "invest";
  if (!total && !n.monthly && (/\blong[- ]?term\b.*\b(?:sav\w+|plan|goals?|invest\w*|money|wealth)\b|\b(?:sav\w+|plan|goals?|invest\w*|money|wealth)\b.*\blong[- ]?term\b|\b(?:build|grow) (?:my |our |some )?(?:wealth|savings)\b|\bsavings? (?:plan|goals?)\b|\bplan (?:for )?(?:my |our )?(?:savings|retirement|future)\b|\b(?:sav(?:e|ing)|prepare|ready) for (?:my |our )?(?:retirement|old age|(?:the )?future)\b|\b(?:can|could|when can|when will) (?:i|we) retire\b|\bretire (?:in|by|early)\b/.test(text)
    || /^\W*(?:i|we) (?:want|need|would like|wish|have) to (?:start )?sav(?:e|ing)(?: (?:some |more )?money)?\W*$/.test(text)
    || ((n.months >= 24 || (n.months >= 12 && /\bin (?:a|one|\d+) (?:years?|months?)\b/.test(text))) && /\bhow much (?:can|could|will|would) (?:i|we|(?:my|our) family) (?:have saved|save)\b/.test(text)))) return "plan";
  return "";
}

/**
 * @param {string} message
 * @param {{ spent: object[], earned: object[], invested?: object[], today: string, money: (n: number) => string, unit: string, mine?: boolean,
 *   place?: string, single?: boolean, held?: { ready: number, debts: Array<{ name: string, owed: number }>, growing: number }, convert?: (n: number, from: string, to: string) => number, rate?: string }} given
 *   `held` is what the wallets hold now; Family has none. `convert(n, from, to)` is for an amount said in another currency, and `rate` says which rate that is
 * @returns {{ answer: string, speak: string } | null}
 */
export function planGoal(message, { spent, earned, invested = [], today, money: exact, unit, mine = true, place = "", single = false, held = null, convert = (n) => n, rate = "today's rate" }) {
  const kind = asksForGoal(message, today);
  const money = (n) => exact(Math.round(n)).replace(/[.,]00(?![\d.,])/, "");
  const asked = readNumbers(message, today);
  const times = plain(message).match(/\b(double|triple) (?:my|our) (?:savings|money)\b/)?.[1];
  if (times) {
    if (!(held?.ready > 0)) return { answer: "I need what is saved today to work that out, and it is kept in each person's own Daily wallets. Ask me there about **my** savings.", speak: "" };
    Object.assign(asked, { start: held.ready, target: held.ready * (times === "triple" ? 3 : 2) });
  }
  // "5 lakh rupees" in a book that adds up in dollars is turned into dollars first, and the answer says so.
  const spoken = moneySaid(message, unit).code;
  const other = Boolean(spoken) && spoken !== unit;
  const [target, monthly, start] = [asked.target, asked.monthly, asked.start].map((n) => (n && other ? convert(n, spoken, unit) : n));
  const first = asked.target ? [asked.target, target] : [asked.monthly, monthly];
  if (other && first[0] && !(first[1] > 0 && Number.isFinite(first[1]))) return { answer: `I have no exchange rate for ${MONEY.get(spoken).name} yet. Ask again with the amount in ${MONEY.get(unit).name}.`, speak: "" };
  const turned = other && first[0] ? `_${MONEY.get(spoken).symbol}${first[0].toLocaleString(spoken === "INR" ? "en-IN" : "en-US")} is about ${money(first[1])} at ${rate}._` : "";
  const now = today.slice(0, 7);
  const [who, own, has, can] = mine ? ["You", "your", "You have", "you"] : ["Your family", "your family's", "Your family has", "your family"];
  const base = learnFrom("", today, firstMonth(spent, earned) || "9999-99");
  const { out, came, left, months, odd, once, spent: usually } = usualMonth({ spent, earned, today, single }), put = usualOf(invested, base).month;
  const without = [...[...once].slice(0, 3).map((x) => `${safe(x.note || x.name)} (${money(x.amount)}), bought once`), ...(odd ? ["one month that was unlike the rest"] : [])];
  const usual = base.length ? `_${mine ? "Your" : "The"} usual month is the average of ${months.length === 1 ? "one month" : `${months.length} months`}, ${spanOf(months)}${without.length ? `, without ${listed(without)}` : ""}._` : "";
  const by = new Map();
  for (const x of usually.rows) { const at = by.get(x.name) || { name: x.name, amount: 0, needed: NEEDED.test(`${x.name} ${x.group || ""}`) }; at.amount += x.amount / usually.count; by.set(x.name, at); }
  const free = [...by.values()].filter((x) => !x.needed && x.amount > 0).sort((a, b) => b.amount - a.amount);
  const loose = sum(free, (x) => x.amount);
  /** Where some more could come from, and whether it is enough. */
  const cuts = (need) => {
    if (!free.length) return "";
    const some = free.slice(0, 3), share = Math.min(1, need / loose);
    if (need > loose) return `Even spending nothing on what you can change would free ${money(loose)} a month, so more time, a smaller goal or more income is needed.`;
    return `### Where it could come from\nCutting ${Math.max(1, Math.ceil(share * 100))}% from what ${can} can change would cover it:\n${some.map((x) => `- **${safe(x.name)}:** ${money(x.amount)} a month now, ${money(x.amount * share)} less`).join("\n")}`;
  };
  const chartOf = (title, points, series) => (points.length > 1 ? xyChart({ title, years: points, yLabel: unit, series }) : "");
  const steps = (count) => { const every = Math.max(1, Math.ceil(count / 10)); const at = []; for (let i = every; i < count; i += every) at.push(i); return [...at, count]; };
  const label = (n) => monthShort(later(now, n));
  const reply = (lines, ...rest) => ({ answer: [lines.filter(Boolean).join("\n"), turned, ...rest].filter(Boolean).join("\n\n"), speak: lines.filter(Boolean).join(" ").replace(/\*\*/g, "") });
  const TOO_NEW = `I need at least one whole month in ${own} records for this. Ask me again next month.`;
  // Sums past a lifetime, or growth no one sees, say nothing true about anyone's money.
  if (asked.months > NEVER_ENDS) return reply(["That is more than 100 years away. Ask me about a shorter time."]);
  if (asked.rate > 100) return reply(["Give a rate of up to 100% a year."]);
  if (asked.past) return reply([`${monthName(asked.past)} is over. Say a later date, such as “by ${monthName(later(now, 24))}”.`]);

  if (kind === "rule") {
    if (!base.length || !(came > 0)) return reply([TOO_NEW]);
    const want = loose, need = out - loose, saved = left, part = (n) => `${((n / came) * 100).toFixed(1)}%`;
    const rows = [["Needs", need, 0.5], ["Wants", want, 0.3], ["Left to save", saved, 0.2]];
    const over = rows.slice(0, 2).filter(([, n, s]) => n > came * s + 0.5);
    return reply([
      `Of ${money(came)} a month${place}, **${part(need)}** goes on needs, **${part(want)}** on wants, and **${part(saved)}** is left to save.`,
      saved >= came * 0.2 && !over.length ? "**You fit the 50/30/20 rule**: up to 50% on needs, 30% on wants, and at least 20% saved.".replace("You fit", mine ? "You fit" : "Your family fits") : `The 50/30/20 rule asks for up to 50% on needs, 30% on wants, and at least 20% saved.${over.length ? ` ${over.map(([n, x, s]) => `${n} are ${money(x - came * s)} a month over`).join(", and ")}.` : ""}${saved < came * 0.2 ? ` Saving is ${money(came * 0.2 - saved)} a month short.` : ""}`,
    ], rows.map(([n, x, s]) => `- **${n}:** ${money(x)} now, ${n === "Left to save" ? "at least" : "up to"} ${money(came * s)} by the rule`).join("\n"),
    chartOf("Now, and by the rule", rows.map(([n]) => n), [{ values: rows.map(([, x]) => Math.max(0, x)) }, { kind: "line", values: rows.map(([, , s]) => came * s) }]), "_Bars show the usual month; the line shows the rule. Needs are rent, bills, health, school, giving and the like._", usual);
  }
  if (kind === "drop") {
    if (!base.length || !(came > 0)) return reply([TOO_NEW]);
    const rise = RISE.test(plain(message)) && !DROP.test(plain(message)), more = rise ? (asked.rate ? (came * asked.rate) / 100 : monthly || target) : 0;
    if (more > 0) {
      return reply([
        `With ${asked.rate ? `${asked.rate}%` : money(more)} more, about **${money(came + more)}** a month would come in${place}, up from ${money(came)}.`,
        `That is **${money(more)}** a month, or ${money(more * 12)} a year. At today's spending of ${money(out)}, ${money(left + more)} a month would be left, instead of ${money(left)}.`,
        "Saving the extra before it is spent is the easiest way to keep it. Tax on it is not counted here.",
      ], chartOf("Left each month: now, and then", ["Now", "Then"], [{ values: [Math.max(0, left), Math.max(0, left + more)] }]), usual);
    }
    const cut = asked.rate ? asked.rate / 100 : /\bhalf\b/.test(plain(message)) ? 0.5 : Math.min(1, (monthly || target) / came);
    if (!(cut > 0 && cut <= 1)) return reply(["By how much would it drop? For example, “if my income dropped by 20 percent”."]);
    const then = came * (1 - cut), rest = then - out;
    return reply([
      `With ${asked.rate ? `${asked.rate}%` : money(came * cut)} less, about **${money(then)}** a month would come in${place}, down from ${money(came)}.`,
      rest >= 0 ? `At today's spending of ${money(out)}, **${money(rest)}** a month would still be left, instead of ${money(left)}. That is ${money(rest * 12)} a year.` : `At today's spending of ${money(out)}, ${can} would be **${money(-rest)}** a month short.`,
    ], rest < 0 ? cuts(-rest) : "", held && rest < 0 && held.ready > 0 ? `What is ready in ${own} wallets, ${money(held.ready)}, would cover that gap for about ${(held.ready / -rest).toFixed(1)} months.` : "",
    chartOf("Left each month: now, and then", ["Now", "Then"], [{ values: [Math.max(0, left), Math.max(0, rest)] }]), usual);
  }
  if (kind === "grow") {
    const n = asked.months, r = (asked.rate || 0) / 1200;
    const at = (k, x) => (x ? start * (1 + x) ** k + monthly * (((1 + x) ** k - 1) / x) : start + monthly * k);
    const plainSum = at(n, 0), grown = at(n, r);
    const points = steps(n);
    const words = [`${money(monthly)} a month for ${lasts(n)}${start ? `, starting with ${money(start)},` : ""} comes to **${money(plainSum)}** put in, by ${monthName(later(now, n))}.`];
    if (r) words.push(`If it grew ${asked.rate}% a year, it would be about **${money(grown)}**, of which ${money(grown - plainSum)} is growth.`);
    if (came > 0 && base.length) words.push(left >= monthly ? `${has} about ${money(left)} left in a usual month, so ${can} can put this aside.` : `${has} about ${money(Math.max(0, left))} left in a usual month, which is ${money(monthly - Math.max(0, left))} a month short of it.`);
    return reply(words, chartOf(r ? "Put in, and with growth" : "What it adds up to", points.map(label), [{ values: points.map((k) => at(k, 0)) }, ...(r ? [{ kind: "line", values: points.map((k) => at(k, r)) }] : [])]),
      r ? "_Bars show what is put in; the line shows it with that growth, added each month. Growth is never certain and can be a loss._" : "_No growth is counted. Say a rate to see one, such as “at 5% a year”._", left < monthly && came > 0 ? cuts(monthly - Math.max(0, left)) : "");
  }
  if (kind === "reach" || (kind === "goal" && !asked.months)) {
    const each = kind === "reach" ? monthly : left;
    const rest = Math.max(0, target - start);
    if (kind === "goal" && !base.length) return reply([TOO_NEW]);
    if (!rest) return reply([`${has} that already.`]);
    if (!(each > 0)) return reply([`Nothing is left over in a usual month: ${money(came)} comes in and ${money(out)} goes out. To save ${money(target)}, the first step is to spend less than comes in.`], cuts(-left + 1), usual);
    const n = Math.ceil(Math.round((rest / each) * 1e6) / 1e6);
    if (n > NEVER_ENDS) return reply([`At ${money(each)} a month, ${money(target)} is more than 100 years away.`]);
    const points = steps(n);
    return reply([
      `${kind === "reach" ? `Saving ${money(each)} a month` : `With the ${money(each)} left in a usual month`}, ${can} would have **${money(target)}** in about **${lasts(n)}**, by **${monthName(later(now, n))}**.`,
      kind === "goal" && n > 1 ? `Say a date to see what it takes each month, such as “by ${monthName(later(now, Math.max(2, Math.ceil(n / 2))))}”.` : "",
      kind === "reach" && came > 0 && left < each ? `That is more than the ${money(Math.max(0, left))} left in a usual month, so ${money(each - Math.max(0, left))} a month would have to come from somewhere else.` : "",
    ], chartOf("Getting there", points.map(label), [{ values: points.map((k) => Math.min(target, start + each * k)) }]), kind === "reach" && came > 0 && left < each ? cuts(each - Math.max(0, left)) : "", came > 0 ? usual : "");
  }
  if (kind === "goal") {
    const n = asked.months, r = (asked.rate || 0) / 1200, rest = Math.max(0, target - start);
    // With a rate, what is there already grows too, and each month's share after it is put in.
    const need = r ? Math.max(0, ((target - start * (1 + r) ** n) * r) / ((1 + r) ** n - 1)) : rest / n;
    const at = (k, each) => (r ? start * (1 + r) ** k + each * (((1 + r) ** k - 1) / r) : start + each * k);
    const points = steps(n);
    const words = [`To have **${money(target)}** by ${monthName(asked.until)}, ${mine ? "put" : "your family needs to put"} aside **${money(need)}** a month for ${lasts(n)}${start ? `, on top of the ${money(start)} already there` : ""}.`];
    if (!base.length) return reply(words, chartOf("Getting there", points.map(label), [{ values: points.map((k) => at(k, need)) }]));
    if (r) words.push(`That counts on growth of ${asked.rate}% a year, which is never certain. Without any, it takes ${money(rest / n)} a month.`);
    const short = need - left;
    if (short <= 0) words.push(`**This fits.** ${has} about ${money(left)} left in a usual month, so ${money(left - need)} would still be left after it.`);
    else {
      const longer = left > 0 ? Math.ceil(Math.round((rest / left) * 1e6) / 1e6) : 0;
      words.push(`**That is ${money(short)} a month more than is left now.** ${left > 0 ? `${has} about ${money(left)} left in a usual month${!r && longer <= NEVER_ENDS ? `, which would get there in ${lasts(longer)}, by ${monthName(later(now, longer))}` : ""}.` : `At the moment ${money(came)} comes in and ${money(out)} goes out.`}`);
    }
    return reply(words, chartOf("Getting there", points.map(label), [{ values: points.map((k) => at(k, need)) }, ...(short > 0 && left > 0 ? [{ kind: "line", values: points.map((k) => at(k, left)) }] : [])]),
      short > 0 && left > 0 && points.length > 1 ? "_Bars show what it takes; the line shows what is left now._" : "", short > 0 ? cuts(short) : "", usual);
  }

  const NEEDS_WALLETS = "Family keeps no wallets, so this is worked out from each person's own Daily. Ask me about **my** money instead.";
  if (kind === "safety") {
    if (!held) return reply([NEEDS_WALLETS]);
    if (held.ready <= 0 && base.length && out > 0) return reply([`Nothing is ready for an emergency yet: your spending, cash and savings wallets hold ${money(held.ready)} together. Three months of spending would be **${money(out * 3)}**${left > 0 ? `, about ${lasts(Math.ceil((out * 3 - held.ready) / left))} at the ${money(left)} left each month` : ""}.`], "", usual);
    if (!base.length || !(out > 0)) return reply([TOO_NEW]);
    const covers = Math.max(0, held.ready) / out;
    const missing = [3, 6].map((m) => Math.max(0, out * m - held.ready));
    const words = [`${has} **${money(held.ready)}** ready in spending, cash and savings wallets${place}. A usual month costs ${money(out)}, so it would cover about **${covers.toFixed(1)} months**.`,
      ...[3, 6].map((m, i) => `- **${m} months** is ${money(out * m)}: ${missing[i] > 0 ? `${money(missing[i])} to go${left > 0 ? `, about ${lasts(Math.ceil(missing[i] / left))} at the ${money(left)} left each month` : ""}` : "you have it"}`)];
    return reply(words, chartOf("Ready now, and what to aim for", ["Now", "3 months", "6 months"], [{ values: [Math.max(0, held.ready), out * 3, out * 6] }]), "_Three to six months of spending is what many people aim for. Money in investments is not counted, because it can take time to get._", usual);
  }
  if (kind === "debt") {
    if (!held) return reply([NEEDS_WALLETS]);
    const debts = held.debts.filter((d) => d.owed > 0).sort((a, b) => a.owed - b.owed);
    const owed = sum(debts, (d) => d.owed) || target;
    if (!(owed > 0)) return reply([`${mine ? "Your Daily has" : "There is"} no wallet with a debt in it. To follow one, add a wallet of the kind Debt in Daily, with what is owed.`]);
    const pays = monthly || (left > 0 ? left : 0);
    const words = [debts.length ? `You owe **${money(owed)}**${place}${debts.length > 1 ? ` on ${debts.length} debts` : ` on ${safe(debts[0].name)}`}.` : `For a debt of **${money(owed)}**:`];
    if (!(pays > 0)) return reply([...words, `Nothing is left over in a usual month to pay it faster: ${money(came)} comes in and ${money(out)} goes out.`], cuts(-left + 1), usual);
    const r = (asked.rate || 0) / 1200;
    const n = r ? (pays <= owed * r + 1e-9 ? Infinity : Math.ceil(Math.round((-Math.log(1 - (owed * r) / pays) / Math.log(1 + r)) * 1e6) / 1e6)) : Math.ceil(Math.round((owed / pays) * 1e6) / 1e6);
    if (n > NEVER_ENDS) return reply([...words, r && n === Infinity ? `At ${asked.rate}% a year, ${money(pays)} a month does not even cover the ${money(owed * r)} added each month, so it would never be paid off. It takes more than that.` : `At ${money(pays)} a month it would take more than 100 years.`]);
    const after = (k) => Math.max(0, r ? owed * (1 + r) ** k - pays * (((1 + r) ** k - 1) / r) : owed - pays * k);
    const points = [0, ...steps(n)];
    words.push(`${monthly ? `Paying ${money(pays)} a month` : `If all of the ${money(pays)} left in a usual month went to it`}, it would be paid off in about **${lasts(n)}**, by **${monthName(later(now, n))}**${r ? `, with interest of ${asked.rate}% a year counted` : ""}.`);
    if (monthly && left > monthly) words.push(`${has} about ${money(left)} left in a usual month, so ${can} could pay more and finish sooner.`);
    const order = debts.length > 1 ? `### Smallest first\n${debts.map((d) => `- **${safe(d.name)}:** ${money(d.owed)}`).join("\n")}\n\nFinishing the smallest first frees its payment for the next one. If one costs you interest, paying that one first saves the most.` : "";
    return reply(words, chartOf("What is still owed", points.map(label), [{ values: points.map((k) => (k === n ? 0 : after(k))) }]), order, r ? "" : "_No interest is counted. Say the rate to include it, such as “at 8%”._", monthly ? "" : usual);
  }
  if (!base.length || !(came > 0)) return reply([TOO_NEW]);
  if (kind === "plan") {
    if (left <= 0) return reply([`Nothing is left over in a usual month: ${money(came)} comes in and ${money(out)} goes out. A long-term plan starts with closing that gap.`], cuts(-left + 1), usual);
    const years = asked.months >= 24 ? [...new Set([1, Math.round(asked.months / 24), Math.round(asked.months / 12)])] : [1, 3, 5, 10];
    const more = left + loose * 0.1;
    return reply([
      `${has} about **${money(left)}** left in a usual month${place}. Put aside every month, that is **${money(left * 12 * years.at(-1))}** in ${lasts(years.at(-1) * 12)}.`,
      `Spending a tenth less on what ${can} can change adds ${money(loose * 0.1)} a month, which makes it ${money(more * 12 * years.at(-1))}.`,
    ], years.slice(0, -1).map((y) => `- **${lasts(y * 12)}:** ${money(left * 12 * y)}, or ${money(more * 12 * y)} with a tenth less`).join("\n"),
    chartOf("What it adds up to", years.map((y) => label(y * 12)), [{ values: years.map((y) => left * 12 * y) }, { kind: "line", values: years.map((y) => more * 12 * y) }]), "_Bars show what is left now, saved; the line shows it with a tenth less spent. No growth is counted._",
    `### Good next steps\n1. Keep 3 to 6 months of spending ready first: ${money(out * 3)} to ${money(out * 6)}.\n2. Move a fixed amount on the day the income arrives.\n3. Give it a goal, such as “save ${money(Math.max(100, Math.round((left * 24) / 1000) * 1000))} by ${monthName(later(now, 24))}”.`, usual);
  }
  const share = (n) => `${((n / came) * 100).toFixed(1)}%`;
  if (kind === "invest") {
    const idle = Math.max(0, left - put);
    const words = [`${who} ${mine ? "invest" : "invests"} about **${money(put)}** a month${place}, **${share(put)}** of ${own} income.`,
      idle > 0 ? `Another **${money(idle)}** a month is left over and not invested. Investing it too would add ${money(idle * 12)} in a year and ${money(idle * 60)} in 5 years, before any growth or loss.`
        : left > 0 ? "Everything left over is already invested, so more has to come from spending less or earning more." : `Nothing is left over to invest: ${money(came)} comes in and ${money(out)} goes out.`];
    const ready = held ? Math.max(0, held.ready) / (out || 1) : 0;
    const before = [held && ready < 3 ? `First build an emergency fund. Yours covers ${ready.toFixed(1)} months; 3 is a good start.` : "", held && held.debts.some((d) => d.owed > 0) ? `You still owe ${money(sum(held.debts, (d) => Math.max(0, d.owed)))}. A debt that charges you is often worth clearing first.` : "", "Set a fixed amount to move on the day your income arrives.", "I can't tell you what to buy. For that, ask someone who is qualified, and who knows what is permissible if that matters to you."].filter(Boolean);
    return reply(words, idle > 0 ? chartOf("Invested over 5 years, before any growth", [1, 2, 3, 4, 5].map((y) => label(y * 12)), [{ values: [1, 2, 3, 4, 5].map((y) => (put + idle) * 12 * y) }, { kind: "line", values: [1, 2, 3, 4, 5].map((y) => put * 12 * y) }]) : "",
      idle > 0 ? "_Bars show it with what is left over; the line shows it as now._" : "", `### Good steps\n${before.map((x) => `- ${x}`).join("\n")}`, free.length ? cuts(Math.max(1, loose * 0.1)).replace("would cover it", `would give ${money(loose * 0.1)} more a month`) : "", usual);
  }
  if (kind !== "check") return null;
  const needs = out - loose;
  const words = [left >= 0 ? `${who} ${mine ? "keep" : "keeps"} **${share(left)}** of what comes in: ${money(left)} of ${money(came)} a month${place}.` : `**More goes out than comes in**${place}: ${money(out)} against ${money(came)} a month, ${money(-left)} too much.`];
  const facts = [
    `**Things you need:** ${money(needs)} a month, ${share(needs)} of income`, `**Things you can change:** ${money(loose)} a month, ${share(loose)}`,
    put > 0 ? `**Invested:** ${money(put)} a month, ${share(put)}` : "**Invested:** nothing in these months",
  ];
  const next = [];
  if (held) {
    const covers = Math.max(0, held.ready) / (out || 1), owed = sum(held.debts, (d) => Math.max(0, d.owed));
    facts.push(`**Ready for an emergency:** ${money(held.ready)}, about ${covers.toFixed(1)} months of spending`, owed > 0 ? `**Debts:** ${money(owed)}` : "**Debts:** none");
    if (covers < 3) next.push(`Build the emergency fund up to 3 months: ${money(out * 3 - held.ready)} to go.`);
    if (owed > 0 && left > 0) next.push(`Put part of the ${money(left)} left each month towards the debts. All of it would clear them in ${lasts(Math.ceil(owed / left))}.`);
  }
  if (left < 0) next.unshift(`Close the gap of ${money(-left)} a month first.`);
  if (free[0]) next.push(`Look at ${listed(free.slice(0, 2).map((x) => safe(x.name)))} first. A tenth less on everything you can change saves ${money(loose * 0.1)} a month, or ${money(loose * 1.2)} a year.`);
  if (left - put > came * 0.05) next.push(`${money(left - put)} a month is left over without a plan. Give it a goal, such as “save ${money(Math.round((left - put) * 12 / 100) * 100)} by ${monthName(later(now, 12))}”.`);
  const slices = [["Things you need", needs], ["Things you can change", loose], ["Left over", Math.max(0, left)]].filter(([, a]) => a > 0);
  return reply(words, facts.map((x) => `- ${x}`).join("\n"), `\`\`\`mermaid\npie title Where a usual month goes\n${slices.map(([name, a]) => `  "${name}" : ${Math.round(a * 100) / 100}`).join("\n")}\n\`\`\``, next.length ? `### Good next steps\n${next.map((x, i) => `${i + 1}. ${x}`).join("\n")}` : "", usual);
}
