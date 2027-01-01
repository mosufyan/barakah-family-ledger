/**
 * What to offer after an answer: up to four questions that follow from the one just asked. They keep its country
 * and its time, go one step further into it, and are left out when they were already asked or have no real answer.
 * Every question names its own country and time, so a tap means the same whatever is said in between.
 */
import { categoryMeta } from "../../src/categories.js";
import { MONEY, currencyOf } from "../../src/countries.js";
import { homesOf, inHome, kindParts } from "../../src/homes.js";
import { aboutDaily } from "./dailyWords.js";
import { relatedGuides } from "./guideAnswers.js";
import { answerFromLedger, readTopic } from "./ledgerAnswers.js";
import { meantYearId } from "./ledgerTools.js";
import { changesOn } from "../../src/assistant/changes.js";

const MOST = 4;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** The same question whatever its capitals, spaces and marks. */
export const sameQuestion = (text) => String(text || "").toLowerCase().replace(/[‘’']/g, "").replace(/[^\p{L}\p{N}$₹%&]+/gu, " ").trim();
/** What the app says was asked lately: its own user's words, and only a few of them. */
export function askedLately(value) {
  let list = value;
  if (typeof value === "string") try { list = JSON.parse(value.slice(0, 6000)); } catch { list = []; }
  return Array.isArray(list) ? list.slice(-12).filter((x) => typeof x === "string" && x.trim()).map((x) => x.slice(0, 300)) : [];
}
/** "Travel & visa" in the middle of a sentence. "ITR filing" keeps its capitals, and so does a shop unless they typed it small in `own`. */
const inline = (name, own = "") => ((own && !own.includes(name.toLowerCase())) || (own && own.includes(name)) || !/^\p{Lu}\p{Ll}/u.test(name) ? name : name[0].toLowerCase() + name.slice(1)).replace(/[*_`"“”\n[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
const monthName = (key) => `${MONTHS[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}`;
const monthBefore = (key) => (key.endsWith("-01") ? `${Number(key.slice(0, 4)) - 1}-12` : `${key.slice(0, 5)}${String(Number(key.slice(5)) - 1).padStart(2, "0")}`);
const VERB = { expense: "spend", income: "earn", invest: "invest", saved: "save", net: "save" };
const NOUN = { expense: "spending", income: "income", invest: "investments", saved: "savings", net: "savings", fixed: "fixed costs" };
/** An answer that has nothing to show is not worth a tap. */
const EMPTY = /^(?:I (?:couldn't|could not|can't|can only|do not|don't)|There (?:is|are|was|were) no\b|No (?:figures|expense)|Your household has no|Family (?:keeps|has no))/;

/** Questions about Family's money, nearest to the last one first. */
function aboutMoney(t, { answer, today }) {
  const single = t.homes.length < 2;
  const place = (h) => (single ? "" : h ? ` in ${inHome(h)}` : " in all countries");
  // With no country chosen anywhere, "all countries" goes without saying.
  const where = t.home ? place(t.home) : t.screen ? place("") : "";
  const year = t.yearId === t.current ? " this year" : ` in ${t.yearId}`;
  const when = t.month ? ` in ${monthName(t.month)}` : year;
  const two = t.earlier ? ` in ${t.earlier} and ${t.yearId}` : "";
  const other = t.home && t.homes.find((h) => h !== t.home);
  const everywhere = t.home && t.shown && !single;
  const metric = t.metrics.find((m) => m !== "income") || t.metrics[0] || "";
  const [top, second] = t.top.filter((name) => !t.thing || (name !== t.thing.name && !t.thing.categories.includes(name)));
  const spentOn = (name, w = where, at = when) => name && `How much did we spend on ${inline(name)}${w}${at}?`;
  const categories = (w = where, at = when) => `What are our top spending categories${w}${at}?`;
  const compare = (m, w = where) => two && `Compare our ${NOUN[m]}${w}${two}`;
  const total = (m, w = where, at = when) => `How much did we ${VERB[m]}${w}${at}?`;
  const chart = (m) => !/```mermaid/.test(answer) && `Show a chart of our ${m ? NOUN[m] : "income and spending"}${where}${when}`;
  const biggest = `What was our biggest expense${where}${when}?`;
  const byMonth = t.months > 1 && `Show our spending${where} by month${year}`;
  const whichMonth = t.months > 1 && `Which month did we spend the most${where}${year}?`;

  if (t.years.length > 1) {
    const [a, b] = [t.years[0], t.years.at(-1)];
    const span = t.years.length > 2 ? ` from ${a} to ${b}` : ` in ${a} and ${b}`;
    if (t.thing) {
      const name = inline(t.thing.name);
      return [`Show each ${name} transaction${where}${year}`, t.thing.type === "expense" && `What share of our spending${where}${year} was ${name}?`, other && `Compare our ${name} spending${place(other)}${span}`, top && `Compare our ${inline(top)} spending${where}${span}`, `Compare our top spending categories${where}${span}`, compare("expense")];
    }
    const m = metric || "expense";
    const next = { expense: "income", income: "saved", saved: "invest", net: "invest" }[m] || "expense";
    return [
      !t.categories && `Compare our top spending categories${where}${span}`, top && `Compare our ${inline(top)} spending${where}${span}`, `Compare our ${NOUN[next]}${where}${span}`,
      other && `Compare our ${t.categories ? "top spending categories" : NOUN[m]}${place(other)}${span}`, everywhere && `Compare our ${NOUN[m]} in all countries${span}`,
      `Which year did we ${VERB[m] || "spend"} the most${where}?`, biggest, categories(where, year),
    ];
  }
  if (t.thing) {
    const expense = t.thing.type === "expense";
    const name = inline(t.thing.name, t.thing.categories.includes(t.thing.name) ? "" : t.said);
    const kind = { income: "income", invest: "investments" }[t.thing.type] || "spending";
    return [
      !/\b(?:each|every) /i.test(t.text) && !/ in your Daily:/.test(answer) && `Show each ${name} transaction${where}${when}`,
      two && `Compare our ${name} ${kind}${where}${two}`,
      expense && `What share of our spending${where}${year} was ${name}?`,
      expense && other && spentOn(t.thing.name, place(other), year), spentOn(top), expense && everywhere && spentOn(t.thing.name, place(""), year),
      spentOn(second), categories(), total("saved", where, year),
    ];
  }
  if (t.countries && !t.home) {
    const did = { expense: "spent", income: "earned", invest: "invested", saved: "saved" };
    const m = did[metric] ? metric : "expense";
    const [one, two2] = Object.keys(did).filter((x) => x !== m);
    return [...t.homes.slice(0, 2).map((h) => categories(place(h), year)), `Which country ${did[one]} more${year}?`, compare(m), `Which country ${did[two2]} more${year}?`];
  }
  if (t.month) {
    const m = VERB[metric] ? metric : "expense";
    return [spentOn(top), total(m, where, ` in ${monthName(monthBefore(t.month))}`), other && total(m, place(other)), whichMonth, spentOn(second), everywhere && total(m, place("")), total(m, where, year), categories(where, year)];
  }
  if (t.byMonth) return [whichMonth, spentOn(top), categories(), compare("expense"), other && `Show our spending${place(other)} by month${year}`, total("saved")];
  if (t.categories || (t.sized && metric === "expense")) {
    return [spentOn(top), two && `Compare our top spending categories${where}${two}`, t.categories ? biggest : categories(), other && categories(place(other)), everywhere && categories(place("")), spentOn(second), total("saved")];
  }
  if (metric === "expense") return [spentOn(top), compare("expense"), other && total("expense", place(other)), everywhere && total("expense", place("")), chart("expense"), biggest, total("saved"), byMonth, categories()];
  if (metric === "income") return [compare("income"), chart("income"), total("saved"), other && total("income", place(other)), everywhere && total("income", place("")), total("expense"), total("invest")];
  if (metric === "invest") return [compare("invest"), `Show each of our investments${where}${when}`, `Are we on track with our investment target${where}${year}?`, other && total("invest", place(other)), everywhere && total("invest", place("")), total("saved")];
  if (metric === "saved" || metric === "net") return [compare("saved"), `What share of our income${where}${year} did we save?`, categories(), other && total("saved", place(other)), everywhere && total("saved", place("")), total("invest"), chart("")];
  if (metric === "fixed") return [total("expense"), other && `Show our fixed costs${place(other)}${year}`, categories(), compare("expense"), total("saved")];
  return [
    categories(), two && `Compare our income and spending${where}${two}`, other && `Summarise${year}${place(other)}`, everywhere && `Summarise${year} in all countries`, chart(""), total("saved"), biggest, spentOn(top),
    today.slice(0, 4) === t.yearId && "How much zakat is due?",
  ];
}

const yearBefore = (ledger, yearId) => Object.keys(ledger?.years || {}).sort().filter((y) => y < yearId).at(-1);

function aboutZakat({ ledger, yearId, current, text }) {
  const earlier = yearBefore(ledger, yearId);
  const at = yearId === current ? "this year" : `in ${yearId}`;
  return [
    !/\b(?:count|break|asset|wealth)/.test(text) && `What counts towards our zakat ${at}?`,
    earlier && !/compar/.test(text) && `Compare our zakat in ${earlier} and ${yearId}`,
    !/\bpaid\b/.test(text) && `How much zakat have we paid ${at}?`,
    !/\bnisab\b/.test(text) && "What is the nisab for our zakat?",
    !/\b(?:rule|calculat|work)/.test(text) && "Explain how our zakat is worked out",
    !/\bmuch zakat is due\b/.test(text) && `How much zakat is due ${at}?`,
  ];
}

function aboutRate({ ledger, homes, yearId, text }) {
  const earlier = yearBefore(ledger, yearId);
  const code = (homes.length ? homes : ["IN"]).map(currencyOf).find((x) => x !== "USD") || "INR";
  const name = code === "INR" ? "rupees" : `${MONEY.get(code).name}s`;
  return [
    `Convert $${/\$100\b/.test(text) ? "500" : "100"} to ${name}`, code === "INR" && "Convert 10,000 rupees to dollars",
    !/\bfr(?:ozen|eez)/.test(text) && "Is this year's exchange rate frozen?",
    earlier && code === "INR" && !/compar/.test(text) && `Compare the exchange rate in ${earlier} and ${yearId}`,
    homes.includes("IN") && "How much did we spend in India this year?",
  ];
}

const aboutPeople = (role, text) => [
  !/\bwhat can each role\b/.test(text) && "What can each role do?", !/\bmy role\b/.test(text) && "What is my role?", !/\bwho has access\b/.test(text) && "Who has access to our household?",
  role === "owner" ? "How do I invite someone?" : "How do I ask the household owner?", !/\bwho is the owner\b/.test(text) && "Who is the Owner?",
];

/** The category, country and kind a card is about, from its own fields. */
function ofDraft(draft, ledger) {
  const intent = draft?.intent && typeof draft.intent === "object" ? draft.intent : {};
  const parts = intent.payload?.kind || intent.kind ? kindParts(intent.payload?.kind || intent.kind) : null;
  const id = intent.payload?.category;
  const meta = parts && id ? categoryMeta(intent.payload?.kind || intent.kind, id, "other", ledger?.customCategories) : null;
  const given = (draft?.details?.rows || []).find((r) => r?.label === "Category")?.value || (meta?.id === id ? meta?.label : "") || "";
  return { category: /^(?:other|income|everything else)$/i.test(given) ? "" : String(given), home: parts?.country || "", type: parts?.type || "expense", action: String(intent.action || draft?.action || "") };
}

function aboutDraft(stage, { draft, ledger, homes }) {
  const { category, home, type, action } = ofDraft(draft, ledger);
  const daily = action.startsWith("daily_");
  const people = /^(?:invite|member|access)/.test(action);
  const where = home && homes.length > 1 ? ` in ${inHome(home)}` : "";
  const word = { income: "income", invest: "investment", fixed: "fixed cost" }[type] || "expense";
  const name = category && inline(category);
  const about = daily
    ? [name && `How much did I spend on ${name} this month in Daily?`, "How much did I spend this month in Daily?", "What is left in my Daily budget?", "Show my last Daily transactions"]
    : people ? ["Who has access to our household?", "What can Viewers and Editors do?"]
      : /^zakat/.test(action) ? ["How much zakat is due?", "What counts towards our zakat this year?"]
        : /^fx/.test(action) ? ["Is this year's exchange rate frozen?", "Convert $100 to rupees"]
          : [type === "expense" && name && `How much did we spend on ${name}${where} this year?`, { income: `How much did we earn${where} this year?`, invest: `How much did we invest${where} this year?` }[type] || `How much did we spend${where} this year?`, `How much did we save${where} this year?`];
  const more = "What changes can you make for me?";
  if (stage === "awaiting_confirm") return ["What will change once I confirm?", ...about];
  if (stage === "write_help") return [more, "How much did we spend this year?", "Show our spending this year by month", ...(changesOn() ? ["Add an expense"] : [])];
  const add = changesOn() && !people && !/^(?:zakat|fx|backup|restore|reset|export|year)/.test(action) && !(stage === "applied" && /delete|edit/.test(action));
  return [add && `Add ${stage === "cancelled" ? "a different" : "another"} ${word}${daily ? " to Daily" : ""}`, ...about.filter(Boolean).slice(0, 2), more];
}

const OPENERS = ["Summarise this year", "What are our top spending categories?", "How is my Daily this month?", "How much zakat is due?", "What is this year's exchange rate?"];

/** The same question asked from the Daily page, where "we" could be read as Daily: it says "our family". */
const forFamily = (q) => q.replace(/\bdid we\b/i, "did our family").replace(/\bhave we\b/i, "has our family").replace(/\bour (?!family)/i, "our family's ").replace(/^Are we\b/, "Is our family").replace(/^Summarise\b/, "Summarise our family's money");

/**
 * @param {{
 *   message?: string, question?: string, answer?: string, ledger?: object, member?: object | null, members?: object[],
 *   country?: string, place?: string, today?: string, asked?: string[], stage?: string, draft?: object | null,
 *   guide?: string, app?: string, chips?: string[] | null,
 * }} given `question` is what was answered, once a short reply was read with the one before it; `chips` are Daily's own, already checked
 * @returns {string[]} at most four
 */
export function nextQuestions({ message = "", question = "", answer = "", ledger = null, member = null, members = [], country = "", place = "", today, asked = [], stage = "", draft = null, guide = "", app = "", chips = null } = {}) {
  const said = String(question || message).trim();
  const text = said.toLowerCase();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(today || "")) ? today : new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());
  const role = String(member?.role || "viewer");
  const known = Boolean(ledger) && Object.keys(ledger.years || {}).length > 0;
  const homes = known ? homesOf(ledger) : [];
  const screen = homes.includes(country) ? country : "";
  const topic = known && !stage && !chips && !guide ? readTopic(said, { ledger, country: screen, today: day }) : null;
  const current = known ? meantYearId(ledger, undefined, day) : day.slice(0, 4);
  const yearId = topic?.yearId || current;

  const tell = (q) => answerFromLedger(q, { ledger, members, member, today: day, country: screen });
  const taken = new Set([message, question, ...asked].map(sameQuestion).filter(Boolean));
  const told = new Set([String(answer).trim()]);
  let money = false;
  let list;
  if (chips) list = chips;
  else if (stage) list = aboutDraft(stage, { draft, ledger, homes });
  else if (guide) list = [...relatedGuides(guide, { role, app }), "What can you help me with?"];
  else if (/\bzakat|\bnisab\b/.test(text)) [list, money] = [aboutZakat({ ledger, yearId, current, text }), known];
  else if (/\b(?:fx|exchange|convert)\b|\brates?\b(?!\s+of)/.test(text) && !/\b(?:savings?|spending|investment) rate\b/.test(text)) list = aboutRate({ ledger, homes, yearId, text });
  else if (/\b(?:members?|access|roles?|permissions?|viewers?|contributors?|editors?|owners?)\b/.test(text) || (/\bwho\b/.test(text) && /^Household/.test(answer))) list = aboutPeople(role, text);
  else if (!topic || /^\W*(?:hi|hello|hey|salaam|good (?:morning|afternoon|evening)|thanks?|thank you|bye|goodbye)\b/.test(text) || /happy to help|Ask any time|Take care/.test(answer)) list = OPENERS;
  else {
    for (const q of asked.slice(-6)) { const was = tell(q); if (was) told.add(was.answer.trim()); }
    // Nothing found, or no money asked about: back to the year as a whole.
    const lost = EMPTY.test(String(answer).trim());
    list = aboutMoney({ ...topic, said, screen, ...(lost ? { thing: null, metrics: [], month: "", years: [], categories: false, countries: false, sized: false, byMonth: false } : {}) }, { answer: String(answer), today: day });
    money = true;
  }

  const out = [];
  for (const raw of list) {
    if (!raw || out.length >= MOST) continue;
    const q = place === "daily" && money && aboutDaily(raw, { place }) ? forFamily(raw) : raw;
    const key = sameQuestion(q);
    if (taken.has(key) || (q !== raw && (aboutDaily(q, { place }) || taken.has(sameQuestion(raw))))) continue;
    if (money) {
      // Null is left to the general summary, which always has the year's figures.
      const next = tell(q);
      if (next && (next.unsure || EMPTY.test(next.answer) || told.has(next.answer.trim()))) continue;
      if (next) told.add(next.answer.trim());
    }
    taken.add(key);
    out.push(q);
  }
  return out;
}
