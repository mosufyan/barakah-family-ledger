/**
 * "How do I …?" and "What is …?" about the app, answered from the Guide itself (src/guides.js), so a
 * new or changed guide is known here at once. The role always comes from the signed-in member.
 * Nothing about the household is read, so these answers may be spoken.
 */
import { asksFamilyFixed, FIXED_GONE } from "./familyFixed.js";
import { asksForGoal } from "./goals.js";
import { ASKS_WHO, currentNames } from "./names.js";
import { guidesFor } from "../../src/guides.js";
import { GUIDE_FILMS } from "./guideFilms.js";
import { ZAKAT_CATEGORIES } from "../../src/zakat.js";
import { tokens } from "./writeParse.js";
import { ROLES as NAMED, ROLE_IDS } from "../../src/roles.js";

const APPS = ["web", "ios"], ROLES = ROLE_IDS;
const IN_APP = { web: "On the website", ios: "In the iPhone app" };
const GUIDE_PAGE = { web: "**Settings › How to use Barakah**", ios: "**How to use Barakah**, behind your profile button at the top" };

/** The app a request came from, or "" when that is not clear. It only picks the wording, never what is allowed. */
export function appOf(request) {
  const agent = request?.headers?.get?.("user-agent") || "";
  return /\bCFNetwork\//.test(agent) ? "ios" : /^Mozilla\//.test(agent) ? "web" : "";
}

const LEAD = String.raw`^\W*(?:(?:hey|hi|hello|ok|okay|so|and|please|barakah)\W+)*(?:(?:can|could|would) you (?:please )?)?`;
const HOW = new RegExp(`${LEAD}(?:(?:please )?(?:show|tell|teach) (?:me|us) )?(?:how (?:do|can|could|should|would) (?:i|we|you)|how to|where (?:do|can|could|should) (?:i|we|you)|(?:is there|what is|what's) (?:a|the) way to|(?:show|teach) (?:me|us) to)\\b`, "i");
const WORKS = new RegExp(`${LEAD}(?:(?:explain|show me|tell me) )?how (?:do|does|the|a|an|my|our)?\\b.*\\bworks?\\W*$`, "i");
const WHAT = new RegExp(`${LEAD}(?:what(?: is| are|'s| does)|explain|tell me about)\\b`, "i");
/** Asks for a figure, whatever it starts with. */
const FIGURE = /\bhow (?:much|many)\b|\b(?:how|where) (?:do|can|could|should|would) (?:we|i) (?:compare|look|stand|save|spend|earn|do)\b|\p{Sc}\s*\d|\d{3,}/iu;
/** "What is …" is about money unless it names a part of the app and none of these. */
const MONEY = /\b(?:my|our|we|i|us|total|average|most|least|biggest|largest|highest|lowest|smallest|second|due|left|owed?|paid|balances?|worth|budgets?|amounts?|money|incomes?|salary|expens\w*|spen\w*|costs?|sav\w*|invest\w*|zakat|nisab|rates?|gold|silver|dollars?|rupees?|categor\w*|transactions?|wallets?|bills?|roles?|years?|months?|today|draft|card)\b/i;
/** Every role can look at another year; only making one is limited. */
const SHOW_YEAR = /\b(?:change|switch|see|show|view|go to|choose|pick|open)\b.*\byears?\b/i;

const stem = (w) => (w.length > 4 ? w.replace(/(?:ing|ed|e)$/, "").replace(/([^aeiouls])\1$/, "$1") : w);
const words = (text) => tokens(String(text).replace(/\bback(?:ing)? up\b/gi, "backup")).map(stem);
const FILLER = new Set(words("how do does i we you me us can could should would where what who is are or there way please hey hi hello ok okay so show tell teach explain about work it its this that app mode barakah our your be get some any new s wife husband spouse someone another"));
/** Words that fit many guides, so they never choose one alone. */
const WEAK = new Set(words("see use set up turn off make add change start put keep choose open know"));
/** What people call a thing, and the words its guide uses. */
const ALSO = new Map(Object.entries({
  expense: "spending", transaction: "spending", purchase: "spending", edit: "change", remove: "delete change", export: "report", pdf: "report", csv: "report", excel: "report",
  picture: "photo", notification: "told", recurring: "repeat", authenticator: "code", role: "people", member: "someone people", person: "someone people", people: "someone",
  family: "household", restore: "back",
}).map(([said, also]) => [stem(said), words(also)]));
const strong = (list) => list.filter((w) => !FILLER.has(w) && !WEAK.has(w));

/** Each guide once, with the words it is found by. */
const KNOWN = [...new Map(APPS.flatMap((app) => ROLES.flatMap((role) => guidesFor(app, role))).map((g) => [g.id, g])).values()].map((g) => ({
  id: g.id, title: g.title,
  main: new Set(words(g.title)),
  name: new Set(words(`${g.title} ${g.id}`)),
  about: new Set(words([g.about, ...g.good, ...g.steps.map((s) => s.words)].join(" "))),
}));
const has = (set, w) => set.has(w) || Boolean(ALSO.get(w)?.some((x) => set.has(x)));
/** A word in few guides says more than one in many. */
const weigh = (w) => Math.log(1 + KNOWN.length / (1 + KNOWN.filter((g) => g.name.has(w) || g.about.has(w)).length)) * (WEAK.has(w) ? 0.3 : 1);
const plain = (text) => ` ${words(text).join(" ")} `;

/** The guides a question fits, best first. */
function rank(text) {
  const titled = KNOWN.filter((g) => plain(text).endsWith(plain(g.title)));
  if (titled.length) return titled.sort((a, b) => b.title.length - a.title.length);
  const asked = [...new Set(words(text))].filter((w) => !FILLER.has(w));
  const whole = asked.reduce((sum, w) => sum + weigh(w), 0);
  return KNOWN.flatMap((g) => {
    const main = strong([...g.main]);
    const fits = main.filter((w) => strong(asked).some((x) => x === w || ALSO.get(x)?.includes(w))).length;
    const part = asked.reduce((sum, w) => sum + weigh(w) * (has(g.name, w) ? 1 : has(g.about, w) ? 0.4 : 0), 0) / whole;
    return part >= 0.6 && strong(asked).some((w) => has(g.name, w)) ? [{ ...g, score: part + (0.1 * fits) / Math.max(1, main.length) }] : [];
  }).sort((a, b) => b.score - a.score);
}

/** Questions about the guides nearest to one, that this person can use in this app. */
export function relatedGuides(id, { role = "viewer", app = "" } = {}) {
  const here = KNOWN.find((g) => g.id === id);
  if (!here || !ROLES.includes(role)) return [];
  const mine = [...new Map((APPS.includes(app) ? [app] : APPS).flatMap((x) => guidesFor(x, role)).map((g) => [g.id, g])).values()];
  const near = (g) => { const k = KNOWN.find((x) => x.id === g.id); return strong([...here.name]).reduce((sum, w) => sum + (has(k.name, w) ? weigh(w) : has(k.about, w) ? weigh(w) * 0.3 : 0), 0); };
  return mine.filter((g) => g.id !== id).map((g) => [g, near(g)]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
    .map(([g]) => `How do I ${g.title[0].toLowerCase()}${g.title.slice(1)}?`).filter((q) => answerFromGuides({ message: q, member: { role }, app })).slice(0, 8);
}

const namesGuide = (text) => KNOWN.some((g) => plain(text).endsWith(plain(g.title)));
const asksHow = (text) => (HOW.test(text) || WORKS.test(text)) && (namesGuide(text) || (!FIGURE.test(text) && !SHOW_YEAR.test(text)));
const asksWhat = (text) => WHAT.test(text) && !FIGURE.test(text) && !MONEY.test(text);

function whoCan(roles) {
  const names = roles.map((r) => NAMED[r].a);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names.at(-1)}` : names[0];
}

function stepsIn(app, id, role) {
  const guide = guidesFor(app, role).find((g) => g.id === id);
  return guide && guide.steps.map((s, i) => `${i + 1}. ${s.words}`).join("\n");
}

const RELATIVE = "(?:my )?(?:wife|husband|spouse|partner|dad|father|mum|mom|mother|parents?|son|daughter|kids?|children|brother|sister|family|household|boss|owner|anyone|anybody|someone|others|they|he|she|people|fianc[eé]e?|girlfriend|boyfriend|flatmate|friend|sister|cousin)(?: else)?";
const SEEN = new RegExp(`\\b(?:can|could|does|do|will|would) (?:${RELATIVE}|(?!(?:you|i|we|it|this|that|barakah|admins?|app|claude|grok|ai|xai|anybody|anyone)\\b)[a-z]{3,20})(?: \\w+)? (?:see|look at|read|view|know) (?:(?:what|how much|where) i (?:buy|bought|spend|spent|earn|earned|pay|paid|save|saved)|my (?:own )?(?:spending|daily|money|transactions|wallets?|purchases)|this|it)\\b`, "i");
const OWN_DAILY = new RegExp(`\\bcan ${RELATIVE} (?:add|enter|record|keep|have|use)\\b.*\\b(?:own|their|her|his)\\b`, "i");
/** "Is zakat due on my pension?" is answered with the rule Barakah shows beside that kind of thing. */
const KINDS = [[/\bpensions?\b/i, "pension"], [/\b401\s?\(?k\b/i, "401k"], [/\b(?:rsus?|stock options|vest(?:ed|ing)?)\b/i, "stock-awards"], [/\b(?:stock of|inventory|shop stock|goods|stock in (?:the|my) shop|boxes)\b/i, "inventory"], [/\bdeposits?\b/i, "deposits-back"], [/\b(?:jewell?ery|bangles|necklace|gold watch)\b/i, "gold-jewelry"], [/\bgold\b/i, "gold", "gold-jewelry"], [/\b(?:house|holiday|emergency|wedding|rainy day|school) (?:fund|savings|pot|money)\b/i, "cash"], [/\b(?:propert(?:y|ies)|house|flat|land|plot)\b/i, "property-sale", "rent-saved"], [/\brent(?:al)?\b/i, "rent-saved"], [/\b(?:crypto|bitcoin)\b/i, "crypto"], [/\b(?:shares?|stocks?)\b/i, "stocks"], [/\b(?:lent|loaned)\b/i, "loans-given"], [/\bbusiness (?:account|money|cash)\b/i, "business-cash"], [/\b(?:van|car|taxi|truck|tools?|machines?|equipment|laptop|furniture)\b/i, "inventory"], [/\b(?:student )?loans?\b.*\b(?:deduct\w*|tak(?:e|en) off|before)\b/i, "debt-loans"]];
function zakatOn(text) {
  if (!/\b(?:on|for|does|do|get|is|are|count)\b/i.test(text) || !/\b(?:do i|is|are|does|should|due|count|zakatable|owe|deduct\w*|before)\b/i.test(text) || /\b(?:how much|how many|paid|left to|zakat (?:is )?left|price|nisab)\b/i.test(text)) return null;
  const ids = KINDS.find(([about]) => about.test(text))?.slice(1) || [];
  const rules = ZAKAT_CATEGORIES.filter((c) => ids.includes(c.id)).map((c) => `**${c.label}:** ${c.rule}`);
  if (!rules.length && /\b(?:is|are|do i (?:get|pay|owe)) zakat (?:due |payable )?on\b|\bzakatable\b(?! (?:wealth|amount|total|money|assets?))/i.test(text) && !/\b(?:my|our) (?:money|wealth|savings|cash)\b|\d/i.test(text)) return { answer: "I have no rule for that one. The **Zakat** page lists every kind of thing Barakah can count, each with its rule. For anything else, ask a scholar you trust." };
  return rules.length ? { answer: `${rules.join("\n\n")}\n\nIf it counts for you, add it on the **Zakat** page and it is included in what is due. Barakah only does the sums: for a ruling on your own case, ask a scholar you trust.` } : null;
}
const ISLAMIC_DAYS = [["ramadan", /\bramad[ah]a?n\b/i, 9, 1, "Ramadan"], ["fitr", /\beid[- ]?(?:ul|al|el)?[- ]?fitr\b|\bsmall eid\b/i, 10, 1, "Eid al-Fitr"], ["adha", /\beid[- ]?(?:ul|al|el)?[- ]?a[dz]h?h?a\b|\bbig eid\b|\bbakr[ai] eid\b/i, 12, 10, "Eid al-Adha"], ["hajj", /\bhajj\b/i, 12, 8, "Hajj"]];
/** The next day a month of the Islamic calendar starts, or a day in it, by the Umm al-Qura calendar. */
function nextIslamic(month, day, today) {
  const hijri = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" });
  for (let i = 0; i < 800; i += 1) {
    const at = new Date(Date.parse(`${today}T00:00:00Z`) + i * 86400000), parts = Object.fromEntries(hijri.formatToParts(at).map((p) => [p.type, parseInt(p.value, 10)]));
    if (parts.month === month && parts.day === day) return { at, days: i, year: parts.year || parts.relatedYear };
  }
  return null;
}
function islamicDate(text, today) {
  if (!/\bwhen\b|\bwhat (?:date|day)\b|\bhow (?:long|many (?:days|weeks|months)) (?:until|till|to|before|is it)\b|\bdate of\b/i.test(text) || /\b(?:spen[dt]\w*|paid|pay|save[ds]?|zakat|goal|afford|reach|budget|have|cost|money|pot|fund|put|target|quid)\b|\p{Sc}|\d{3}/iu.test(text.replace(/\b20\d\d\b/g, ""))) return null;
  const found = ISLAMIC_DAYS.find(([, about]) => about.test(text))
    // "Eid" on its own is whichever comes first.
    || (/\beid\b/i.test(text) && ISLAMIC_DAYS.filter(([id]) => id === "fitr" || id === "adha").map((x) => [x, nextIslamic(x[2], x[3], today)]).filter(([, next]) => next).sort((a, b) => a[1].days - b[1].days)[0]?.[0]);
  if (!found) return null;
  const [, , month, day, name] = found, ending = month === 9 && /\b(?:end|finish|over)\w*\b/i.test(text), year = text.match(/\b(20\d\d)\b/)?.[1] || "";
  // "Eid in 2027" is the one in that year, and not the next there is.
  const from = year ? `${year}-01-01` : today, next = ending ? nextIslamic(10, 1, from) : nextIslamic(month, day, from);
  if (!next || (from !== today && next.at.toISOString().slice(0, 4) !== year)) return null;
  const said = next.at.toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const gone = next.at.toISOString().slice(0, 10) < today;
  if (from !== today) return { answer: `${ending ? "Ramadan" : name === "Hajj" ? "The days of Hajj" : name} in ${year} ${gone ? (name === "Hajj" && !ending || name === "Ramadan" && !ending ? "started" : ending ? "ended" : "was") : name === "Hajj" && !ending ? "start" : ending ? "ends" : name === "Ramadan" ? "starts" : "is"} on about **${said}**. It can be a day either way: this is the Umm al-Qura calendar, and many places wait for the moon to be seen.` };
  return { answer: `${ending ? "Ramadan is expected to end the evening before" : name === "Hajj" ? "The days of Hajj start on about" : name === "Ramadan" ? "The first day of the next Ramadan is expected to be about" : `The next ${name} is expected to be about`} **${said}**, ${next.days === 0 ? "today" : `${next.days} ${next.days === 1 ? "day" : "days"} from now`}. It can be a day either way: this is the Umm al-Qura calendar, and many places wait for the moon to be seen.` };
}

const SCHOLAR = "This is the commonly held rule in general words, and scholars differ on details. For your own case, ask a scholar you trust.";
/** General zakat rules that are the same whoever asks. Figures of their own zakat are worked out elsewhere. */
function zakatRule(text) {
  if (/\b(?:un)?fr(?:eez\w*|ozen?)\b/i.test(text) && /\bzakat\b/i.test(text) && !/^\W*how (?:do|can|to|should)\b/i.test(text)) return { answer: "**Freezing** keeps one year's zakat exactly as it is: what counted, the rates and prices, what was due and what was given. Nothing in Daily, Family, exchange rates or other years moves it. Family's income and expenses for that year keep working.\n\n- **Who:** only the Household owner can freeze or unfreeze. Everyone sees that it is frozen, by whom and when.\n- **Where:** open the year in **Zakat** and choose **Freeze Zakat**.\n- **A small difference left:** choose **Count as fully given**. What was due and given stays visible.\n- **To change it later:** choose **Unfreeze**.\n\nI can explain it, but I can't freeze or unfreeze it for you.", guide: "zakat-freeze" };
  if (/\b(?:al[- ]?fitr|ul[- ]?fitr|fitrah?|fitrana|zakat ?ul ?fitr)\b/i.test(text) && !/\b(?:spen[dt]\w*|paid|gave|did (?:i|we)|add|record|log|when is eid)\b|^\W*\d[\d.,]*\s+(?:\p{L}+\s+)?(?:for|on)\b/iu.test(text)) {
    const people = Number(text.match(/\b(\d{1,2})\s*(?:people|persons?|of us|members|family members|adults|heads?)\b/i)?.[1]) || ({ two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 })[text.match(/\b(two|three|four|five|six|seven|eight|nine|ten) (?:people|persons|of us|members|adults)\b/i)?.[1]?.toLowerCase()] || 0;
    const each = Number(text.match(/(?:\p{Sc}\s?(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s?(?:dollars?|rupees?|pounds?|usd|inr))/iu)?.slice(1).find(Boolean)) || 0;
    const kilos = (n) => String(Math.round(n * 10) / 10);
    return { answer: `**Zakat al-Fitr** is separate from the yearly zakat on wealth. It is given for each person in the household, children too: one sa' of a staple food such as rice, wheat or dates, which is about 2.5 to 3 kg. Many people give its price instead.\n${people ? `For **${people} people** that is ${people} sa', about **${kilos(people * 2.5)} to ${kilos(people * 3)} kg** of food${each ? `, or ${people} times the ${each} you mentioned: **${kilos(people * each)}**` : `, or ${people} times the amount for one person that your mosque announces`}.\n` : "Multiply the amount for one person, which your mosque usually announces, by the number of people.\n"}It is given before the Eid al-Fitr prayer, and can be given a day or two earlier.\n\n${SCHOLAR}` };
  }
  if (/\b(?:give|pay|giving|send|given|paying)\b.*\bzakat\b.*\b(?:to|for)\b|\bzakat\b.*\b(?:to (?:my|our|a|an|the|someone|anyone|poor|relatives?)|go to|who (?:can|may|should)|be given to)\b|\bwho\b.*\b(?:receive|get|take|eligible|deserves?|entitled|qualif\w*)\b.*\bzakat\b|\bzakat\b.*\b(?:eligible|recipients?)\b|\b(?:can|may|is|are|could)\b.*\b(?:brother|sister|uncle|aunt|cousin|nephew|niece|relatives?|mother|father|mum|mom|dad|parents?|son|daughter|children|wife|husband)\b.*\b(?:receive|get|take|accept|have|given)\b.*\bzakat\b/i.test(text) && !/\b(?:how much|did|paid|gave|spen[dt]|add|record|when)\b/i.test(text)) {
    const near = text.match(/\b(brother|sister|uncle|aunt|cousin|nephew|niece|in[- ]?laws?|(?:mother|father|brother|sister)[- ]in[- ]law|relatives?|siblings?)\b/i)?.[1], close = !/in[- ]law/i.test(text) && text.match(/\b(mother|father|mum|mom|dad|parents?|son|daughter|children|kids?|child|grand\w+|wife|husband|spouse)\b/i)?.[1];
    const lead = close ? (/^husband$/i.test(close) ? "**It depends.** Many scholars allow a wife to give her zakat to a husband who is poor, and others do not." : `**Commonly, no.** Zakat is not given to those you already have to support: your parents and grandparents, your children and grandchildren, and your wife. You help your ${close.toLowerCase()} from your other money.`)
      : near ? `**Commonly, yes**, if your ${near.toLowerCase()} is poor or in debt, and is not someone you already have to support. Many scholars see it as better still, because it is charity and keeps family ties.` : "Zakat goes to the eight groups named in the Qur'an (9:60), above all the poor and the needy, and people who cannot pay their debts.";
    return { answer: `${lead}\n- **May receive it:** the poor and needy, those in debt, and stranded travellers, among the eight groups in the Qur'an (9:60). Brothers, sisters, uncles, aunts and cousins can be among them.\n- **Commonly may not:** your parents, children and wife, and anyone whose own wealth is above the nisab.\n\n${SCHOLAR}` };
  }
  // What was earned or saved lately: the household's own choice from 2027 on.
  if (/\bzakat\w*\b/i.test(text) && /\b(?:new (?:money|savings|income)|(?:money|savings|income|salary|what) (?:(?:i|we|that|which|was|have|i've|we've) )*(?:saved|earned|made|got|came in) (?:this|in the last|in the past) year|this year'?s (?:new )?(?:money|savings|income|salary))\b/i.test(text) && /\b(?:count\w*|includ\w*|due|on|part|why|left out|leave|exclud\w*|wait\w*)\b/i.test(text) && !/\b(?:how much|paid|gave|give)\b|\d{3}/i.test(text.replace(/\b20\d\d\b/g, ""))) {
    return { answer: `**Your household chooses.** Some scholars leave new money out until it has been yours for a year. Many count all you have on your Zakat day.\nFrom 2027, Barakah leaves it out unless you choose otherwise: what came in this Zakat year, less what was spent, waits until next year. To count it, open **Zakat**, go to **Your rules** and choose to count this year's new money. The Household owner or an Editor can change it, and the page shows what Zakat would be either way.\n\n${SCHOLAR}`, guide: "zakat-rules" };
  }
  if (/\bzakat\w*\b/i.test(text) && /\b(?:who|can|does|do|will)\b.*\b(?:see|sees|know|knows)\b.*\bmy (?:own )?(?:wallets?|accounts?|banks?|balances?|debts?|investments?)\b/i.test(text)) {
    return { answer: "**Only you see your accounts.** From 2027, once you say yes, your household gets your totals for each country: cash, each kind of investment, debts and new money. It never gets the names of your accounts, your transactions, or anything in a wallet you keep private. You can say no again at any time, and your totals are taken out. A year that was already frozen keeps its totals, without your name.", guide: "zakat-mine" };
  }
  if (/\bzakat\w*\b/i.test(text) && /\b(?:loans?|debts?|mortgage|emi|owe[ds]?|credit cards?|instal?lments?)\b/i.test(text) && /\b(?:deduct\w*|t(?:ake|aken|ook) (?:off|away|out)|tak\w+ (?:it |them |my \w+ )?off|subtract\w*|minus|less|reduce[ds]?|lower[s]?|remove[d]?|affect|count(?:s|ed)?|before|off)\b/i.test(text) && !/\bowed? (?:to )?(?:me|us)\b|\b(?:owes?|borrowed from) (?:me|us)\b|\blent\b|\bhow much\b/i.test(text)) {
    return { answer: `**Partly, by many scholars.** What you owe and must pay soon can be taken off your wealth before zakat is worked out. For a long loan, such as a car, home or study loan, that is commonly only the payments due now or in the next 12 months, without interest, not the whole loan. Some scholars and councils do not take such loans off at all.\nIn Barakah, open the **Zakat** page and add it under **Home, car or study loans**: type only what is due in the next 12 months. The page then takes it off before the 2.5%. From 2027, debts in your Daily are there by themselves: a card comes off in full, and a loan once you type its monthly payment.\n\n${SCHOLAR}` };
  }
  return null;
}

const OTHER_PERSON = "(?:my |our )?(?:cousins?|uncle|aunt(?:ie|y)?|nephew|niece|grand(?:ma|pa|mother|father|son|daughter)|sister[- ]in[- ]law|brother[- ]in[- ]law|colleague|wife|husband|spouse|partner|mum|mom|mother|dad|father|parents?|son|daughter|kids?|children|brother|sister|family|in[- ]?laws?|friend|flatmate|fianc[eé]e?|someone|somebody|another person|other people|people|members?|a person|him|her|them)(?: else)?";
const ROLE_LINES = ROLE_IDS.map((id) => [id, `**${NAMED[id].name}:** ${NAMED[id].about}`]);
/** How the app itself works, said the many ways people ask. */
function aboutTheApp(text, role) {
  const how = /\b(?:how|where|can (?:i|we)|is there|what do i|show me|steps?|way to|want to|need to|help me)\b/i.test(text);
  // Two roles side by side, or what one of them may do.
  const roles = [...new Set([...text.matchAll(/\b(owner|editor|contributor|viewer)s?\b/gi)].map((m) => m[1].toLowerCase()))];
  if (/\b(?:differen\w*|vs\.?|versus|compare\w*|better|between)\b/i.test(text) && !/\bwhat can\b/i.test(text) && (roles.length > 1 || /\broles?\b/i.test(text)) && !/\b(?:make|change|set)\b.*\b(?:to|a|an)\b.*\?*$/i.test(text.replace(/\bmake (?:any )?(?:a )?difference\b/i, ""))) {
    const shown = roles.length > 1 ? ROLE_LINES.filter(([id]) => roles.includes(id)) : ROLE_LINES;
    const main = roles.length === 2 && roles.includes("viewer") && roles.includes("contributor") ? "The difference is Family: a **Contributor's** own Daily counts in Family, a **Viewer's** does not. Neither can change Family or Zakat.\n" : "";
    return { answer: `${main}${shown.map(([, words]) => `- ${words}`).join("\n")}\n\nThe Household owner chooses each person's role under **Manage household › People**.`, guide: "roles" };
  }
  if (NAMED[role] && /^\W*what (?:am i|are we) (?:allowed|able) to (?:do|see|change)\b|^\W*what can i do (?:here|in (?:this|the) household)\W*$/i.test(text)) return { answer: `You are ${NAMED[role].a}.\n- ${ROLE_LINES.find(([id]) => id === role)[1]}\n\nThe Household owner chooses each person's role under **Manage household › People**.`, guide: "roles" };
  if (["viewer", "contributor"].includes(role) && /^\W*(?:can|may|could|am i allowed to) (?:i )?(?:add|record|enter|log) (?:(?:an?|my|some|new) )*(?:expenses?|income|spending|entry|entries)\W*$/i.test(text)) return { answer: "Yes, to your **own Daily**: open Daily and choose **+**, or tell me, for example “add 12 for lunch”. Not in Family or Zakat: only the Household owner or an Editor can add there.", guide: "daily-add" };
  if (/\bhow (?:do|can|would) i (?:leave|quit|get out of|exit) (?:(?:this|the|my|our) )?(?:household|family)\b|\bremove myself\b/i.test(text)) return { answer: role === "owner" ? "There is no button to leave a household. As its Household owner you look after the others under **Manage household › People**. To hand the household to someone else, ask the Barakah admin." : "There is no button to leave a household. Ask the Household owner: they can take you out under **Manage household › People**. If you want to keep a copy of your Daily, save it first.", guide: "roles" };
  if (/^\W*(?:does|will|can|is) (?:it|this|barakah|the app|i use (?:it|this|barakah))\b.*\b(?:iphone|ipad|android|phone|tablet|laptop|computer|mac|windows)\b/i.test(text)) return { answer: "Yes. The website works in the browser of any phone, tablet or computer, and you can put it on the Home Screen like an app. There is also a Barakah app for iPhone.", guide: "install" };
  if (/\block\b.*\b(?:app|barakah|phone)\b.*\b(?:pin|passcode|code|password)\b/i.test(text)) return { answer: "Barakah has no PIN of its own. In the iPhone app it can ask for your face, your fingerprint or your phone's passcode each time it opens: tap your profile button at the top and turn on **Lock with Face ID**. The website has no lock like that, so sign out when you finish on a shared computer.", guide: "faceid" };
  if (/\bhow\b.*\b(?:notifications?|notified|alerts?|reminders?|reminded)\b.*\b(?:bills?|due|payments?)\b/i.test(text) && !/\bzakat\b/i.test(text)) return { answer: "Barakah has no reminder for a single bill yet. A bill you set to repeat in Daily adds itself on its day, and you can ask me “what bills are coming up?” at any time.\n\nWhat it can tell you about: changes in Family, under **Settings › Notifications**. The iPhone app can also remind you to add your transactions, to look over your week or month, and when zakat is due: tap your profile button at the top, then **Notifications on this phone**.", guide: "alerts" };
  if (/\bhow\b.*\b(?:notifications?|notified|alerts?)\b/i.test(text) && /\b(?:get|turn on|set|receive|switch on|be)\b/i.test(text) && !/\b(?:off|stop)\b/i.test(text)) return { ask: "How do I get told about changes?" };
  if (/^\W*(?:can|may|could) (?:i|we) invite\b/i.test(text) && !/^\W*(?:can|may|could) (?:i|we) invite (?:people|someone|members?)\b/i.test(text)) return { ask: "How do I invite someone?" };
  if (/\b(?:differen\w*|differs?)\b/i.test(text) && /\bdaily\b/i.test(text) && /\b(?:family|yearly|year page)\b/i.test(text)) return { answer: "- **Daily** is your own: each transaction you add, your wallets and your budget. Nobody else sees it unless you share it.\n- **Family** is the household's year, together: income, expenses and investments, with one total a month for each category. An Owner's, an Editor's and a Contributor's Daily counts in it by itself. A Viewer's does not.", guide: "roles" };
  // Handing the household over, and who looks after its people.
  if (/\b(?:make|making|change|give|hand|transfer|pass|switch|appoint|set)\b.*\bowner(?:ship)?\b|\b(?:new|another|second|different|two) owners?\b/i.test(text) && !/\b(?:spen[dt]\w*|earn\w*|wallet|car|house|home|tokens?|passwords?|passkeys?|keys?|codes?|secrets?|session|email|pin)\b|\b(?:of|from|'s) (?:the |our )?owner\b/i.test(text)) return { answer: `A household has one Household owner, and nobody can be made the owner inside the app${role === "owner" ? "" : ", by you or by the owner"}. To hand the household to someone else, ask the Barakah admin.\n\nFor someone who should help run the money, the Household owner can make them an **Editor** under **Manage household › People**: an Editor can change Zakat, categories and the investments added by hand.`, guide: "roles" };
  if (/^\W*(?:why (?:can'?t|cannot|can not|don'?t) i|where(?:'s| is| are| do i| can i)|how (?:do|can) i) (?:see |find |open |get to |change )?(?:the )?(?:settings? (?:for|of) (?:the )?(?:members?|people|roles?|household)|manage (?:the )?(?:members|people|roles))\b/i.test(text)) return role === "owner" ? { ask: "How do I change what someone can do?" } : { answer: `Only the Household owner sees those settings. You are ${NAMED[role]?.a || "a member"}, so please ask them to change something about the people in your household.`, guide: "roles" };
  // Only one country for one person: Family is seen whole.
  if (/\b(?:see|sees|look at|view|access|show|shown|share|open)\b.*\b(?:only|just)\b|\b(?:only|just)\b.*\b(?:see|sees|look at|view|access|show|share)\b/i.test(text) && /\b(?:want|let|allow|give|make|can|how|limit|restrict)\b/i.test(text) && /\b(?:side|part|half|countr(?:y|ies)|figures|numbers|money|spending|accounts?)\b/i.test(text) && !/^\W*(?:show|can (?:i|you) see|let me|i (?:only |just )?want to see|give me)\b/i.test(text) && !/\b(?:how much|total|spent|admin)\b/i.test(text)) {
    return { answer: "That can't be set. Everyone in the household sees **all of Family and Zakat**, for every country. The role a person has decides what they may change, not which country they see.\n\nYour **own Daily** is separate: it stays yours until you share it, and you choose with whom and which wallets stay private.", guide: "daily-share" };
  }
  // One role: "what can I do as a viewer", "what is a contributor".
  if (roles.length === 1 && (/\b(?:what|which)\b.*\b(?:can|may|does|do)\b/i.test(text) || /\bwhat(?:'?s| is| does)?\b (?:an? |the )?(?:household )?(?:owner|editor|contributor|viewer)s?(?: (?:role|do|mean))?\W*$/i.test(text)) && !/\b(?:spen[dt]\w*|earn\w*|save|afford|invite|make|change)\b/i.test(text)) {
    return { answer: `${ROLE_LINES.find(([id]) => id === roles[0])[1]}\n\nThe Household owner chooses each person's role under **Manage household › People**.`, guide: "roles" };
  }
  if (/\bwhy (?:can'?t|cannot|can not|am i not able to|won'?t it let me|isn'?t it letting me) (?:i |me )?(?:add|change|edit|delete|save|enter|do|record)?\b/i.test(text) && /\b(?:add|change|edit|delete|save|enter|do|record)\b/i.test(text) && !/\b(?:wallet|password|photo|passkey|people|someone)\b/i.test(text)) {
    return role === "viewer" || role === "contributor"
      ? { answer: `You are ${NAMED[role].a}: ${NAMED[role].about[0].toLowerCase()}${NAMED[role].about.slice(1)}\nSo you can add to your **own Daily**: open Daily and choose **+**, or tell me, for example “add 12 dollars for lunch”. For anything in Family or Zakat, ask the Household owner or an Editor, or ask the owner to change your role.`, guide: "roles" }
      : { answer: `You are ${NAMED[role]?.a || "in this household"}, so you can add and change things. In Daily choose **+**, or tell me, for example “add 12 dollars for lunch”. You need at least one wallet first, and an internet connection to save. If a message appears, tell me what it says.`, guide: "daily-add" };
  }
  // Someone else in the app.
  if (!/^\W*can (?:i|we) invite\b/i.test(text) && (how || /^\W*(?:please )?(?:add|invite)\b/i.test(text) && !/\d/.test(text)) && new RegExp(`\\b(?:add|get|bring|put|invite|let|give|join|onboard|include|sign up)\\b.*\\b${OTHER_PERSON}\\b.*\\b(?:app|barakah|household|account|access|join|log ?in|sign ?in|on here|in here|too|as well)\\b|\\b(?:add|invite)\\b (?:${OTHER_PERSON})(?: (?!to\\b|into\\b)[a-z][\\w'-]+)?(?: (?:to|into) (?:the |my |our )?(?:family|household|app))?[?.!]*$|\\b(?:can|does|how do(?:es)?) ${OTHER_PERSON} (?:join|get (?:in|access|on)|use (?:this|the app|it)|sign up)\\b`, "i").test(text) && !/\b(?:wallet|daily|transactions?|expenses?|spending|loan|budget|goal|share)\b/i.test(text)) return { ask: "How do I invite someone?" };
  // Another country.
  if (how && /\b(?:add|include|set ?up|choose|change|remove|new|another|second|third|more|other|extra|keep money in)\b.*\bcountr(?:y|ies)\b|\bcountr(?:y|ies)\b.*\b(?:add(?:ed)?|setting|set up)\b/i.test(text) && !/\b(?:how much|spen[dt]|compare|net worth|rate)\b/i.test(text)) {
    return { answer: "**Add another country**\n\n1. Open **Daily tools**, then **Settings**. On an iPhone, Daily tools is behind your profile button at the top.\n2. Under **Countries**, choose **Add or remove countries**.\n3. Tick every country you keep or spend money in, and save.\n4. In **Wallets**, add a wallet for that country. It keeps its own currency.\n\nFamily shows the new country by itself once someone's Daily has transactions there.", guide: "daily-everything" };
  }
  if (/\b(?:make|set|turn|change)\b.*\b(?:an? |to )(?:editor|contributor|viewer)\b/i.test(text) && how && !/\bhousehold owner\b/i.test(text)) return { ask: "How do I change someone's role?" };
  // What a budget is, and where it lives.
  if (/\bbudgets?\b/i.test(text) && (/\bwhat(?:'?s| is| are| does)\b.*\bbudgets?\b.*\b(?:in (?:this|the) app|here|mean|in barakah|do i|find)\b|\bexplain\b.*\bbudgets?\b/i.test(text) || /\bwhere\b.*\bbudgets?\b/i.test(text)) && !/\b(?:how much|left|over|spen[dt]|should|my .* budget|our .* budget|money|go(?:es|ing)?|leak\w*)\b/i.test(text)) {
    return { answer: "A **budget** is how much you plan to spend on each thing in a month, such as groceries. Barakah shows what is left as you spend, and what you can still spend a day. It is yours: each person has their own, in their own Daily.\n\n**Where it is:** open **Daily**, then **Budget** in the bar. Choose **Plan**, then **New section** to make one.\n\nI can make one from what you usually spend: say “suggest a budget for me”.", guide: "daily-budget" };
  }
  if (/^\W*(?:how|where|can)\b.*\b(?:change|set|choose|switch|pick)\b.*\blanguage\W*$/i.test(text)) return { answer: "Barakah's pages are in English. For talking to me, choose your language with the **globe** at the top of the Assistant." };
  // Receipts are kept, not read.
  if (/\breceipts?\b/i.test(text) && !/\b(?:donation|zakat|export|report)\b/i.test(text) && (how || /\b(?:scan\w*|photo|picture|upload|attach|snap|read)\b/i.test(text)) && !/\d/.test(text)) {
    return { answer: "Barakah can **keep** a photo or PDF of a receipt with an expense, but it does not read the amount from it. You type that yourself, or tell me.\n\n1. Add the expense and save it.\n2. Open it again from your list.\n3. Under **Receipts**, choose **Add a receipt** and take a photo or pick a file.\n\nTo add the expense, you can just say it, for example “spent 23.50 on groceries at Costco”.", guide: "receipts" };
  }
  // Signing in with a face or a finger.
  if (/\b(?:face ?id|touch ?id|finger ?print|face recognition|my face|biometrics?|windows hello)\b/i.test(text) && /\b(?:sign|log)(?:ging|ning)? ?(?:in|on|into)\b|\blogin\b|\binstead of (?:a |my )?password\b|\bwithout (?:a |my )?password\b/i.test(text)) {
    return { answer: "To sign in with your face or fingerprint, add a **passkey**:\n\n1. Sign in the usual way once.\n2. Open **Settings**, then **Sign-in and security**, then **Passkeys**.\n3. Choose **Add a passkey** and follow Face ID, Touch ID or your screen lock.\n4. Next time, choose **Sign in with a passkey** on the sign-in page.\n\nThe **Face ID** switch in the iPhone app is something else: it only locks the app when you leave it, while you stay signed in.", guide: "passkeys" };
  }
  // A balance that does not match the bank.
  if (/\b(?:balances?|totals?|amount|wallet|account)\b/i.test(text) && /\b(?:wrong|incorrect|off|doesn'?t match|does not match|not match\w*|not right|isn'?t right|different (?:from|to|than)|not correct|out by|mismatch)\b/i.test(text) && !/\b(?:zakat|t(?:ake|aken) off|turn|exchange rate|last|years?|months?|weeks?|20\d\d|budgets?)\b/i.test(text)) {
    return { answer: "Barakah isn't connected to your bank. A wallet's balance is **what was in it when you added it, plus what came in, less what went out**, by what is in your Daily. So when it is wrong, usually:\n- a transaction is missing, is there twice, or has the wrong amount or wallet\n- a transfer or card payment was added as an expense\n- the first balance was not right\n\n**To put it right:** open **Wallets**, choose the wallet and look down its list beside your bank's. If you can't find it, choose **Edit** and type what is really in it now.", guide: "daily-wallets" };
  }
  // What is done with it: only what the app itself does can be said here.
  if (/\b(?:sell|sells|selling|sold|share|shares|sharing|give|gives|giving)\b/i.test(text) && /\b(?:our|my|the|people'?s|users?'?) (?:\w+ )?(?:data|information|details|figures|records)\b/i.test(text) && /\b(?:you|barakah|the app|advertis\w*|third part\w*|other compan\w*)\b/i.test(text) && /\b(?:do|does|is|are|will|can|who)\b/i.test(text)) {
    return { answer: "I can't speak for the people who run Barakah, so please ask them what they do with data.\n\nWhat the app itself does: each household is kept apart, amounts and names are sealed before they are stored, and the Barakah admin sees your figures only if your household lets them in, for the time you choose.", guide: "security" };
  }
  // The people who run it, asked without a word for reading: "is my data shared with the people who run this app".
  if (/\b(?:people|person|team|company|ones?|guys|those|admins?|developers?|makers?|owners?) (?:who|that|which|behind|running|of) (?:\w+ ){0,2}?(?:run|runs|running|made|make|makes|built|build|own|owns|manage|manages|this|the|barakah)\b|\b(?:barakah|app(?:'s)?) (?:admins?|staff|team|developers?|company)\b/i.test(text) && /\b(?:data|info(?:rmation)?|details|money|figures|numbers|spending|transactions?|records?|balances?|finances|what i (?:type|write|say|ask))\b/i.test(text) && /\b(?:shar(?:e[ds]?|ing)|sen[dt]|giv(?:e|en|es)|go(?:es)?|see[ns]?|reads?|access|look(?:s|ed)?|know|get|visible|private|hidden|passed)\b/i.test(text)) {
    return { answer: "**Not unless your household lets them in.** The people who run the app are the Barakah admin, and they can't open your money by themselves.\n\n- **What they see:** that your household exists, its people and when it was last used.\n- **If you want help:** the Household owner can open Family and Zakat to them, and each person their own Daily. You choose looking only or changing too, and for how long. You can stop it at any time, and **Activity** lists what they did.\n- **How it is kept:** amounts, names and notes are encrypted. The key is on Barakah's server, because the server works out your totals, so this is not end-to-end encryption: you trust whoever runs that server to keep the key safe.", guide: "app-owner-help" };
  }
  // Another household.
  if (/\b(?:other|another|different) (?:famil(?:y|ies)|households?|users?|people)\b/i.test(text) && /\b(?:see|look|read|access|view|open|find|get)\b/i.test(text) && /\b(?:our|my)\b/i.test(text)) {
    return { answer: "No. Each household can only reach its own records: the rules for that are in the database itself, not only in the app. Someone sees your Family figures only if the Household owner invites them.", guide: "security" };
  }
  if (/\bwho\b(?: else)?(?: can| could| is able to)? (?:see|sees|look at|looks at|read|reads|view|access)\b.*\b(?:our|my) (?:\w+ )?(?:data|information|figures|numbers|finances|records|details)\b/i.test(text)) {
    return { answer: "- **Your own Daily:** only you, unless you share it with someone in your household.\n- **Family and Zakat:** the people in your household. The Household owner chooses who they are, under **Manage household › People**.\n- **The Barakah admin:** only if your household lets them in, for the time you choose.\n- **Other households:** never.", guide: "daily-share" };
  }
  // Who can see it, and how it is kept.
  if (/\b(?:barakah(?:'s)?|app(?:'s)?|the) (?:admins?|staff|team|developers?|company|people)\b|\b(?:you|barakah|the app|the company|developers?)\b(?= (?:see|read|look at|access|view))/i.test(text) && /\b(?:see|look|read|access|view|open|know)\b/i.test(text) && /\b(?:our|my|the|household'?s?|family'?s?)\b.*\b(?:money|data|spending|transactions?|accounts?|wallets?|finances|numbers|figures|daily|information|details|balances?|ledger|records?|books?)\b/i.test(text)) {
    return { answer: "**Not unless your household lets them in.** The Barakah admin looks after the app: they can see that a household exists, its people and when it was last used, never its money.\n\nIf you want help, the Household owner can choose **Give access** for Family and Zakat, and each person decides for their own Daily. You choose looking only, or looking and changing, and for how long: it ends by itself after the time you set, or when you choose **Stop**. **Activity** lists what they opened and changed.", guide: "app-owner-help" };
  }
  if (/\b(?:data|information|details|money|numbers|finances|records?|everything|app|barakah|this|it)\b/i.test(text) && /\b(?:safe|secure[d]?|security|encrypt\w*|private|privacy|hack\w*|leak\w*|stolen|protected|trust)\b/i.test(text) && /\b(?:is|are|how|can|what|do|does|should|will|tell)\b/i.test(text) && !/\b(?:buy|sell|afford|car|house|be safe|safe to|private wallets?|invest\w*|savings? (?:safe|rate)|emergency|enough|spend|zakat|make .* private|keep .* private|social|leaking|leak in|disappear\w*)\b/i.test(text)) {
    return { answer: "Yes, and this is how:\n- **Kept apart:** all households are in one database, with rules in the database itself so that each household can only reach its own records.\n- **Sealed:** amounts, names, notes and wallets are encrypted before they are stored. A copy of the database alone would not show them. Barakah's server holds the key, so that it can work out your totals: this is not end-to-end encryption.\n- **Only your people:** someone must be signed in to your household, and your Daily is yours alone until you share it.\n- **The Barakah admin** can't see your money unless you let them in, for a time you choose.\n\nTo make your own sign-in stronger, add a **passkey** or an authenticator under **Settings › Sign-in and security**.", guide: "passkeys" };
  }
  return null;
}
/**
 * What cannot wait, and what is asked of every app that holds money: a phone that is gone, signing out elsewhere, the bank,
 * and one wallet kept from the others. The words of the buttons are those on the website and in the iPhone app.
 */
const DEVICE = "(?:i ?phone|phone|mobile|handset|cell(?: ?phone)?|laptop|computer|tablet|i ?pad|mac(?:book)?|pc|device)";
const GONE = new RegExp(`\\b(?:lost|stolen|stole|steals?|missing|robbed|snatched|pinched|nicked|gone|left behind|can'?t find|left|forgot)\\b.*\\b${DEVICE}s?\\b|\\b${DEVICE}s?\\b.*\\b(?:lost|stolen|missing|snatched|pinched|nicked|robbed|gone missing|left on|(?:is|was|has|got) (?:been )?(?:gone|taken|nicked))\\b|\\bsomeone (?:took|has|grabbed) my ${DEVICE}\\b`, "i");
const OUT = new RegExp(`\\b(?:remove|disconnect|unlink|delete|take) (?:barakah|the app|my account|it) (?:from|off) (?:my |a |an |the |that |another )?(?:old |other |lost |sold )*${DEVICE}s?\\b|\\b(?:sign|log|kick)(?:ed|ging|ning)? ?(?:me |myself |it |them |everyone |everything )?(?:out|off)\\b.*\\b(?:every ?where|all|other|another|old|my|remote\\w*|else ?where)\\b.*(?:\\b${DEVICE}s?\\b|\\bsessions?\\b|$)|\\b(?:sign|log) (?:my |the |all |other |every )*(?:other |old )?${DEVICE}s? (?:out|off)\\b`, "i");
function cannotWait(text) {
  const spent = /\d|\b(?:how much|spen[dt]\w*|cost|paid|pay|bought|buy|insurance|repair\w*|replac\w*|afford|saved?|signal)\b/i.test(text);
  // Nobody who is shut out can begin by signing in and opening Settings.
  const shut = /\b(?:can'?t|cannot|can not|unable to|couldn'?t|won'?t let me|not able to) (?:\w+ )?(?:sign|log|get|access|open|enter)\b[^.?!]{0,20}|\blocked out\b|\bshut out\b|\bno (?:backup |recovery )?codes?\b/i.test(text) && !/\b(?:someone|they|thief|he|she|others?|nobody|anyone)\b/i.test(text);
  if (shut && !/\d{2}/.test(text) && (GONE.test(text) || /\b(?:sign|log)(?:ging)? ?in\b|\blog ?in\b|\block(?:ed)? out\b|\bmy account\b|\bauthenticator\b/i.test(text))) return { answer: "**To get back in without that device:**\n1. On any phone or computer, open Barakah and sign in with your email and password. Your figures are kept by Barakah, not on the device.\n2. If it asks for a code from your authenticator app and you don't have it, type one of your **backup codes** in the same box. Each works once.\n3. If you don't know the password, choose **Forgot password** on the sign-in page. A link to set a new one is sent to your email.\n4. If you added a passkey on another device, **Sign in with a passkey** works there without a password or a code.\n\nWith none of these, I can't let you in from here: contact the people who run Barakah.\n\n**Once you are in**, and if a device is lost, sign out all devices, remove its passkey and change your password, all under **Settings › Sign-in and security**.", guide: "recovery" };
  if (GONE.test(text) && !spent && !/\bsign out a lost device\b/i.test(text)) return { answer: "**Do this now, on another phone or computer:**\n1. Sign in to Barakah and open **Settings**, then **Sign-in and security**.\n2. Under **Devices**, choose **Sign out all devices**. In the iPhone app, tap your profile button at the top, then **Sign-in and security**, then **Sign out of every device**. The device you are using is signed out too.\n3. Sign in again. Under **Passkeys**, remove the one on the lost device: a passkey keeps working until you do.\n4. Change your password.\n\nYour figures are safe: they are kept by Barakah, not only on the device. Lock or erase the device itself with Find My (Apple) or Find Hub (Android).", guide: "recovery" };
  if (OUT.test(text) && !spent && !/\bsign out a lost device\b/i.test(text)) return { answer: "**To sign out everywhere:** open **Settings**, then **Sign-in and security**, and under **Devices** choose **Sign out all devices**. In the iPhone app, tap your profile button at the top, then **Sign-in and security**, then **Sign out of every device**. This signs out the device you are using too.\n\n**To sign out only the others:** change your password in the same place. You stay signed in here.\n\nPasskeys keep working after either, so remove any you no longer want.", guide: "devices" };
  if (/\bhow (?:do|does|did)\b.*\b(?:repeat\w*|recurring)\b.*\bwork\b/i.test(text)) return { ask: "How do I let bills add themselves?" };
  if (/\bhow (?:do|can|would|should) (?:i|we)\b.*\bimport\b/i.test(text)) return { answer: "Open **Daily tools**, then **Import**, and choose a CSV or Excel file with a date and an amount on each line. On an iPhone, Daily tools is behind your profile button at the top. You see what will be added first, and nothing is saved until you press Import.", guide: "daily-import" };
  if (/^\W*(?:is there|do you (?:have|do|support)|does (?:it|this|barakah) (?:have|do|support)) (?:any )?open banking\W*$/i.test(text)) return cannotWait("does it connect to my bank");
  if (!spent && /\b(?:connect\w*|link\w*|sync\w*|hook\w*|pull|fetch|import|read|reads|see|access|talk|automatic\w*|integrat\w*|plug\w*)\b/i.test(text) && (/\b(?:bank(?:s|ing)?(?: (?:account|app|feed|statement|transaction)s?)?|open banking|plaid)\b/i.test(text) || /\b(?:link|connect|sync|pull|fetch|import|hook)\w*\b.*\b(?:to|with|from) \p{L}+(?: \p{L}+)?\b.*\b(?:automatic\w*|by itself)\b|\b(?:link|connect|sync|pull|fetch)\w*\b.*\b(?:transactions?|payments?)\b.*\bfrom\b/iu.test(text)) && /\b(?:barakah|the app|this(?: app| thing)?|it|you|can i|do i|is there|automatic\w*)\b/i.test(text) && !/\b(?:how do i|how can i|how to) import\b|\b(?:csv|excel|spreadsheet|file)\b/i.test(text)) return { answer: "**No. Barakah does not connect to your bank**, and it never asks for your bank password. Daily holds what you type, tell me, or bring in yourself.\n\n**To bring in a bank statement:** download it from your bank as a CSV or Excel file, then open **Daily tools**, then **Import**, and choose the file. You see what will be added first, and nothing is saved until you press Import.", guide: "daily-import" };
  if (/\b(?:hid(?:e|den|ing)|private|secret|conceal|keep\b.*\b(?:from|to myself|out of)|(?:not|n't|without|stop)\b.*\b(?:see|seeing|show|share|sharing))\b/i.test(text) && /\b(?:wallets?|accounts?)\b/i.test(text) && /\b(?:one|a|an|some|this|that|single|certain|my|of|just|only|specific|particular)\b/i.test(text) && /\b(?:can|could|how|is it possible|is there|way|want|make|let|possible|hide)\b/i.test(text) && !/\b(?:how much|balance|delete my|close my|email|password)\b/i.test(text)) return { answer: "**Yes.** Nobody sees your Daily unless you share it. If you do share it, you can still keep a wallet to yourself:\n1. Open **Daily tools**, then **Sharing**. On an iPhone, Daily tools is behind your profile button at the top.\n2. Under **Private wallets**, turn on the wallet you want to hide.\n\nThe people you share with then can't open that wallet or see its transactions. If your Daily counts in Family, its money is still part of Family's totals.", guide: "daily-share" };
  if (!spent && /\b(?:how (?:do|can|would|should) (?:i|we)|can i|let)\b.*\b(?:share|show|open)\b.*\b(?:wallets?|daily|accounts?|transactions)\b.*\b(?:with|to)\b (?!.*\b(?:file|email|whatsapp|pdf|excel|csv)\b)/i.test(text)) return { ask: "How do I choose who sees my Daily?" };
  if (/^\W*(?:please )?remind (?:me|us) to\b/i.test(text)) return { ask: "How do I let bills add themselves?" };
  return null;
}
/** Questions about the app that do not name the guide they need. */
function toldPlainly(text, role = "viewer", today = new Date().toISOString().slice(0, 10)) {
  const first = cannotWait(text);
  if (first) return first;
  // "When does Ramadan begin, and what should we set aside?": the date, and that the rest was not answered.
  const both = text.match(/^(\W*when\b.+?),? and (?=(?:what|how|where|which|who|should|can|do|is|are)\b)/i), date = both && islamicDate(both[1], today);
  if (date) return { ...date, answer: `${date.answer}\n\nI answer one question at a time, so please ask me the rest by itself.` };
  const more = (/\beid\b/i.test(text) && islamicDate(text, today)) || zakatRule(text) || islamicDate(text, today) || aboutTheApp(text, role);
  if (more) return more;
  if (/\b(?:zakat|zakatable)\b/i.test(text)) return zakatOn(text);
  if (SEEN.test(text)) return { answer: "Not unless you choose to share your Daily with them. You pick who, and whether they can only look or also change it. Family shows one total a month for each category, never your single transactions.", guide: "daily-share" };
  if (OWN_DAILY.test(text)) return { answer: "Yes. Everyone in the household has their own Daily, and nobody sees another person's transactions unless that person shares them. The Household owner can invite them as a **Contributor**, so what they add counts in Family as one total a month for each category.", guide: "roles" };
  if (/\b(?:share|show)\b.*\bmy (?:own )?daily\b.*\bwith\b|\blet\b.*\b(?:see|view|look at|edit)\b.*\bmy (?:own )?daily\b/i.test(text)) return { ask: "How do I choose who sees your Daily?" };
  if (/\b(?:where|how|is there)\b.*\b(?:repeating|recurring) (?:bills?|payments?|expenses?|transactions?)\b/i.test(text) && /\b(?:add|set|make|create|button)\b/i.test(text)) return { ask: "How do I let bills add themselves?" };
  if (/\b(?:add|set ?up|make|create|use|get)\b.*\bpass ?keys?\b/i.test(text)) return { ask: "How do I sign in with a passkey?" };
  if (/\bhow (?:do|can|should) i\b.*\b(?:repeats?|remind(?:er)?s?|every month on its own)\b/i.test(text) && !/\bzakat\b/i.test(text)) return { ask: "How do I let bills add themselves?" };
  if (/^\W*(?:please |can you )?(?:cancel|remove|delete|drop|scrap) (?:the |my |our )?[\p{L}' ]{2,30} goal\W*$/iu.test(text)) return { answer: "I can't take a goal away from here. Daily keeps it on a savings wallet: open Daily, go to Wallets, open the wallet, choose **Edit wallet** and empty **Goal**. The money in it stays as it is." };
  if (/\bhow (?:do|can|does|should) (?:i|we|one) (?:delete|remove|hide|rename|get rid of)\b.*\bcategor(?:y|ies)\b/i.test(text)) return { ask: "How do I make Daily your own?" };
  if (/\bhow (?:do|can|should) (?:i|we) (?:add|make|create|change|edit)\b.*\bcategor(?:y|ies) (?:for|called|named)\b/i.test(text) && !/\b(?:family|your own)\b/i.test(text)) return { ask: "How do I make Daily your own?" };
  if (/\bcan i (?:export|download)\b|\bhow (?:do|can) i (?:export|download)\b.*\b(?:spreadsheet|excel|csv)\b/i.test(text)) return { ask: "How do I export everything to CSV?" };
  if (/\bcan my \w+ (?:add|enter|record|keep)\b.*\bwithout seeing (?:mine|my)\b/i.test(text)) return toldPlainly("can my son add their own spending");
  if (/\bhow (?:do|can|should) (?:i|we) (?:get|have)\b.*\badded\b/i.test(text)) return { ask: "How do I invite someone?" };
  if (/\b(?:forgot(?:ten)?|forget|reset|lost|don'?t remember)\b.*\bpass ?(?:word|code)s?\b/i.test(text)) return { answer: "On the sign-in page, choose **Forgot password** and type your email. A link to set a new one is sent to you. If you are signed in already, open **Security** and change it there. Never tell anyone your password, and never type it here.", guide: "recovery" };
  if (/\bhow (?:do|can|should) i (?:put in|record|enter|write down|log|note)\b/i.test(text) && !/\d/.test(text)) return { ask: "How do I add everyday spending?" };
  if (/\b(?:how|where) (?:do|can) i (?:make|create|get|set up)\b.*\bwallets?\b/i.test(text)) return { ask: "How do I add a wallet?" };
  if (/\b(?:letters?|text|font|writing|words)\b.*\b(?:small|tiny|big(?:ger)?|larger?)\b/i.test(text) && !/\d/.test(text)) return { answer: "On a computer, hold Ctrl (or Command on a Mac) and press **+**. On an iPhone, open the phone's own Settings, then **Accessibility › Display & Text Size › Larger Text**.", guide: "look" };
  if (/\b(?:how|where) (?:do|can|could|should|would) (?:i|we) (?:make|set|create|start|add|change|edit|put in|have)\b(?: up)? (?:an? |the |my |our |another )?(?:new )?(?:savings? |saving )?(?:goal|target)s?\b/i.test(text) && !/\d/.test(text) && !/\b(?:giving|charity|sadaqah|donation)\b/i.test(text)) return { answer: "A goal belongs to a wallet you save in.\n1. Open **Daily**, then **Wallets**.\n2. Add a wallet for it, or open one you have and choose **Edit wallet**.\n3. Type the amount to reach in **Goal**, and save.\n\nMoney you move into that wallet counts toward the goal. If you tell me how much and by when, I can also work out what to put aside each month: “how much do I need to save each month to have 500 by June 2027?”", guide: "daily-wallets" };
  if (/\b(?:how|where) (?:do|can|could|should|would) (?:i|we) (?:move|transfer|put|shift) (?:some )?money (?:between|into|to|from|in)\b.*\b(?:wallets?|accounts?|savings|another)\b/i.test(text) && !/\d/.test(text)) return { answer: "Add it as a transfer, so that it does not count as spending.\n1. Open **Daily** and add a transaction.\n2. Choose **Transfer** and type the amount.\n3. Pick the wallet it leaves in **From** and the one it reaches in **To**, and save.\n\nYou can also tell me: “move 100 from my bank to savings”. You check it before anything is saved.", guide: "daily-wallets" };
  return null;
}

/**
 * @param {{ message: string, member?: { role?: string } | null, app?: "web" | "ios" | "" }} o
 * @returns {{ answer: string, guide: string, usedLlm: false } | null} null when it is not a question about using the app
 */
export function answerFromGuides({ message, member, app = "", today } = {}) {
  const text = currentNames(String(message || "").slice(0, 400)).replace(/[‘’]/g, "'").trim();
  const role = member?.role;
  if (asksFamilyFixed(text)) return { answer: FIXED_GONE, guide: "daily-repeat", usedLlm: false };
  const told = ROLES.includes(role) ? toldPlainly(text, role, /^\d{4}-\d{2}-\d{2}$/.test(today || "") ? today : undefined) : null;
  if (told?.answer) return { answer: told.answer, guide: told.guide, usedLlm: false };
  if (told?.ask && told.ask !== message) return answerFromGuides({ message: told.ask, member, app, today });
  if (ROLES.includes(role) && /\b(?:who|can (?:anyone|anybody|others?|(?:the|my) (?:family|household|owner)))\b(?: else)?(?: can)? (?:see|look at|read|view)\b.*\b(?:my|mine)\b.*\b(?:daily|transactions?|spending|purchases?|expenses|wallets?|money|entries)\b/i.test(text)) {
    return { answer: "Only you, unless you choose to share your Daily with someone in your household. You pick who, and whether they can only look or also change it. Family shows one total a month for each category, never your single transactions.", guide: "daily-share", usedLlm: false };
  }
  // "How can I invest more?" wants help with the money, not where a button is.
  if (ASKS_WHO.test(text) || asksForGoal(text, new Date().toISOString().slice(0, 10))) return null;
  if (!ROLES.includes(role) || !(asksHow(text) || asksWhat(text))) return null;
  const [best, ...rest] = rank(text);
  if (!best) return null;
  const may = (x, g, r) => guidesFor(x, r).some((one) => one.id === g.id);
  const mine = (g) => APPS.filter((x) => may(x, g, role));
  // Two guides that fit equally well: the one they can use.
  const guide = mine(best).length ? best : rest.find((g) => g.score >= best.score - 0.01 && mine(g).length) || best;
  const apps = mine(guide);
  if (!apps.length) {
    // The Owner may do everything but ask the Owner; that has its own answer.
    if (role === "owner") return null;
    const who = whoCan(ROLES.filter((r) => APPS.some((x) => may(x, guide, r))));
    return { answer: `**${guide.title}** is something only ${who} can do. You are ${NAMED[role].a}, so please ask them.`, guide: guide.id, usedLlm: false };
  }
  const shown = apps.includes(app) ? [app] : apps;
  const steps = shown.map((x) => [x, stepsIn(x, guide.id, role)]);
  const same = steps.length > 1 && steps[0][1] === steps[1][1];
  const label = shown.length === 1 && shown[0] !== app;
  const parts = same ? [steps[0][1]] : steps.map(([x, words]) => (steps.length > 1 || label ? `${IN_APP[x]}:\n${words}` : words));
  const film = apps.includes("ios") && GUIDE_FILMS.has(guide.id);
  const see = film
    ? `There is a short video of this in the Guide in the iPhone app: ${GUIDE_PAGE.ios}.`
    : `You can also see this in the Guide: ${shown.map((x) => GUIDE_PAGE[x]).join(" or ")}.`;
  return { answer: [`**${guide.title}**`, ...parts, see].join("\n\n"), guide: guide.id, usedLlm: false };
}
