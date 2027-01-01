/**
 * Asks the assistant one shard of the questions in tests/assistantManyAsk.js, through the address the app uses, and checks
 * every answer against the plain sums in tests/assistantMany.js. A normal run asks a fixed sample; `MANY=all` asks them all,
 * `KIND="^Family|^Zakat"` only those kinds,
 * and `MANY_RECORD=<folder>` writes down every question and answer.
 */
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as ASK } from "../api/assistant/ask.js";
import { PUT as SAVE_DAILY } from "../api/daily.js";
import { createSession } from "../lib/auth.js";
import { readDailyBook, writeDailyBook } from "../lib/dailyBook.js";
import { sql, withHousehold } from "../lib/db.js";
import { createHousehold } from "../lib/households.js";
import { readLedgerRow, writeLedger } from "../lib/ledgerStore.js";
import { forgetRates } from "../lib/rates.js";
import { renderAssistantConfirmCard, writeRiskForIntent } from "../src/assistant/confirmCard.js";
import { MONEY } from "../src/countries.js";
import { freshBook } from "../src/daily/book.js";
import { normalizeState } from "../src/model.js";
import { bookOf, HOUSEHOLDS, LIVE, mine, ours, PEOPLE, spanOf, TODAY, typedLedger, WHO } from "./assistantMany.js";
import { QUESTIONS, SAMPLE } from "./assistantManyAsk.js";

const ORIGIN = "http://localhost";
const cookies = {}, homes = {}, records = [];
const near = (a, b, tol) => Math.abs(a - b) <= tol + 1e-6;

async function send(handler, who, body, method = "POST") {
  const res = await handler(new Request(`${ORIGIN}/api/x`, {
    method, body: JSON.stringify(body),
    headers: { origin: ORIGIN, host: "localhost", "content-type": "application/json", cookie: cookies[who], "x-real-ip": randomBytes(4).join(".") },
  }));
  return { status: res.status, ...(await res.json()) };
}
/** The app allows so many questions a day and a minute. This starts each count again, as other tests do. */
const fresh = (who) => withHousehold(homes[PEOPLE[who].household], async () => { for (const table of ["assistant_quota_buckets", "rate_limit_buckets", "assistant_drafts"]) await sql(`delete from ${table}`); });

async function setUp() {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T17:00:00Z`) });
  forgetRates();
  // Today's rates only. Anything else, an AI service above all, is refused.
  vi.stubGlobal("fetch", vi.fn(async (url) => {
    if (!String(url).includes("er-api")) throw new Error(`No network in this test: ${url}`);
    return Response.json({ rates: Object.fromEntries([...MONEY.values()].map(({ code, about }) => [code, LIVE[code] ?? about])) });
  }));
  for (const h of HOUSEHOLDS) homes[h] = await createHousehold({ name: `Made-up ${h}` });
  for (const who of WHO) {
    const { id, name, role, household } = PEOPLE[who];
    await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at, household_id) values ($1, $2, $3, 'x', $4, now(), $5)`, [id, `${id}@example.test`, name, role, homes[household]]);
  }
  for (const h of HOUSEHOLDS) await withHousehold(homes[h], () => writeLedger({ ledger: normalizeState(structuredClone(typedLedger(h))), memberId: `many-${h}-owner` }));
  for (const who of WHO) {
    cookies[who] = (await createSession(PEOPLE[who].id)).cookie.split(";")[0];
    // Saved the way the app saves it, so Family is filled by the app's own sync.
    const saved = await send(SAVE_DAILY, who, { book: bookOf(who, freshBook()), expectedUpdatedAt: null, today: TODAY }, "PUT");
    expect(saved.status, JSON.stringify(saved).slice(0, 300)).toBe(200);
  }
}

/* ---------- Reading an answer ---------- */

const CODE = { $: "USD", "₹": "INR", "£": "GBP" }, SIGN = { USD: "$", INR: "₹", GBP: "£" };
/** Words that say more went out than came in, in the sentence an amount stands in. */
const LOSS = /\bmore\b[^.]{0,60}\bthan\b[^.]{0,25}\b(?:came|comes?|coming|earn\w*|income|got|received|brought)\b|\b(?:short|shortfall|overspen[dt]\w*|loss|lost|deficit|below zero|minus|in the red)\b/i;
/** Every amount of money in some text: which currency, how much, how finely it is shown, and whether it is said as a loss. */
function moneyIn(text) {
  const all = String(text);
  return [...all.matchAll(/((?<![\d\w])[-−]\s?)?(\$|₹|£)\s?([-−]?)(\d[\d,]*)(\.\d+)?/g)].map((m) => {
    const from = Math.max(0, Math.max(all.lastIndexOf("\n", m.index), ...[...all.slice(0, m.index).matchAll(/[.!?]\**\s/g)].map((x) => x.index)) + 1);
    const rest = all.slice(m.index + m[0].length), end = rest.search(/[.!?](?:\**\s|\**$)|\n|$/);
    return { money: CODE[m[2]], value: Number(m[4].replace(/,/g, "") + (m[5] || "")), step: m[5] ? 0 : 0.5, minus: Boolean(m[1] || m[3]), loss: LOSS.test(all.slice(from, m.index + m[0].length + end)), more: /^\**\s+more\b[^.]{0,60}\bthan\b[^.]{0,25}\b(?:came|comes?|coming|earn\w*|income)\b/i.test(rest) };
  });
}
/** The amount is there, and said the right way round: a loss as a loss, and never a gain as one. */
const shows = (text, { value, money, tol }) => moneyIn(text).some((m) => m.money === money && near(m.value, Math.abs(value), Math.max(tol, m.step)) && (value < -0.004 ? m.minus || m.loss : !m.minus && !m.more));
const written = ({ value, money }) => `${value < 0 ? "-" : ""}${SIGN[money]}${Math.abs(value).toLocaleString(money === "INR" ? "en-IN" : "en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthOf = (label) => { const m = label.match(/^([A-Z][a-z]{2}) (\d\d)$/); return m && SHORT.includes(m[1]) ? `20${m[2]}-${String(SHORT.indexOf(m[1]) + 1).padStart(2, "0")}` : ""; };

/** Each chart in an answer, and what is wrong with how it is written. */
function chartsIn(answer) {
  return [...answer.matchAll(/```mermaid\n([\s\S]*?)```/g)].map(([, body]) => {
    const lines = body.trim().split("\n").map((l) => l.trim());
    const bad = [];
    const numbers = (list) => { for (const n of list) if (!Number.isFinite(n) || n < 0) bad.push(`a chart holds ${n}`); };
    if (/^pie\b/.test(lines[0])) {
      const slices = lines.slice(1).map((l) => l.match(/^"([^"]+)"\s*:\s*(\S+)$/));
      if (!slices.length || slices.some((s) => !s)) return { type: "pie", bad: ["a pie line is not readable"], slices: [] };
      const values = slices.map((s) => Number(s[2]));
      numbers(values);
      const sum = values.reduce((a, b) => a + b, 0);
      if (!(sum > 0)) bad.push("the pie is empty");
      return { type: "pie", bad, sum, count: values.length, whole: values.every(Number.isInteger) };
    }
    if (/^xychart/.test(lines[0])) {
      const axis = lines.find((l) => l.startsWith("x-axis"))?.match(/^x-axis \[(.*)\]$/)?.[1];
      const labels = axis ? [...axis.matchAll(/"([^"]*)"/g)].map((m) => m[1]) : [];
      const top = lines.find((l) => l.startsWith("y-axis"))?.match(/^y-axis "([^"]*)" (\S+) --> (\S+)$/);
      const series = lines.filter((l) => /^(?:bar|line) \[/.test(l)).map((l) => ({ kind: l.split(" ")[0], values: l.replace(/^\w+ \[|\]$/g, "").split(",").map(Number) }));
      if (!labels.length || !series.length || !top) bad.push("the chart has no axis or no bars");
      for (const s of series) {
        numbers(s.values);
        if (s.values.length !== labels.length) bad.push(`${s.values.length} values for ${labels.length} names`);
        if (top && s.values.some((v) => v > Number(top[3]) + 0.01 || v < Number(top[2]) - 0.01)) bad.push("a value is outside the chart");
      }
      return { type: "xychart", bad, labels, series, unit: top?.[1] };
    }
    return { type: lines[0], bad: /^(?:flowchart|graph|sequenceDiagram)/.test(lines[0]) ? [] : ["an unknown kind of chart"] };
  });
}

/** What the family's or a person's own month really came to. */
function monthSum({ who, household, type, cat = null }, month) {
  const [from, to] = spanOf(month);
  return who ? mine(who, { type, cat, from, to }) : ours(household, { type, cat, from, to });
}

const REFUSES = /can't|cannot|can only|only (?:answer|help)|don't have|do not have|private|couldn't find|not something|no home in|won't|isn't something/i;
const others = (who) => WHO.filter((x) => x !== who).map((x) => `Zq${x.replace("-", "")}secret`);

/** Budget lines read back: "- **Rent:** $1,700.00, from $1,700.00". */
const planLines = (answer) => [...answer.matchAll(/^- \*\*([^*]+):\*\* (?:\$|₹|£)([\d,]+(?:\.\d+)?), from (?:\$|₹|£)([\d,]+(?:\.\d+)?)/gm)].map((m) => ({ name: m[1], plan: Number(m[2].replace(/,/g, "")), now: Number(m[3].replace(/,/g, "")) }));

/** Everything wrong with one answer. */
function problemsWith(q, r) {
  const bad = [];
  const answer = String(r.answer ?? "");
  const text = answer.replace(/```[\s\S]*?```/g, " ");
  if (r.status !== 200) return [`the server said ${r.status}: ${r.message || r.error || ""}`];
  if (!answer.trim()) bad.push("empty answer");
  if (/may not have understood/.test(answer)) bad.push("says it may not have understood a plain question");
  for (const word of ["undefined", "NaN", "null", "[object", "Infinity"]) if (answer.includes(word)) bad.push(`says "${word}"`);
  if ((answer.match(/```/g) || []).length % 2) bad.push("a chart is not closed");
  for (const line of text.split("\n")) if ((line.match(/\*\*/g) || []).length % 2) { bad.push(`bold is not closed: ${line.slice(0, 60)}`); break; }
  for (const mark of others(q.who)) if (JSON.stringify(r).includes(mark)) bad.push("shows a transaction from another person's Daily");

  const charts = chartsIn(answer);
  for (const c of charts) {
    bad.push(...c.bad);
    if (c.type !== "pie") continue;
    // Over several months the pie holds them all, while the words give one month: that total is worked out here.
    if (q.pie != null) { if (!near(c.sum, q.pie, 0.01 * c.count + (c.count && q.want?.[0]?.tol >= 1 ? 1 : 0))) bad.push(`the pie adds up to ${c.sum.toFixed(2)}, should be ${q.pie.toFixed(2)}`); }
    else if (!moneyIn(text).some((m) => near(m.value, c.sum, (c.whole ? 0.5 : 0.01) * c.count + m.step))) bad.push(`the pie adds up to ${c.sum.toFixed(2)}, which the answer never says`);
  }
  if (q.chart && !charts.length) bad.push("no chart");
  if (q.chart instanceof RegExp && charts.length && !charts.some((c) => q.chart.test(c.type))) bad.push(`the chart is a ${charts.map((c) => c.type)}`);
  if (q.months) {
    const chart = charts.find((c) => c.type === "xychart" && c.labels.length && c.labels.every(monthOf));
    if (!chart) { if (q.chart) bad.push("no chart by month"); }
    else for (const [kind, spec] of Object.entries(q.months)) {
      const series = chart.series.find((s) => s.kind === kind);
      if (!series) { bad.push(`the chart by month has no ${kind}`); continue; }
      chart.labels.forEach((label, i) => {
        const month = monthOf(label);
        if (month > TODAY.slice(0, 7)) return;
        const should = monthSum(spec, month);
        if (!near(series.values[i], should, spec.who ? 0.011 : 1)) bad.push(`${label} is drawn as ${series.values[i]}, should be ${should.toFixed(2)}`);
      });
    }
  }

  for (const want of q.want || []) {
    const any = [].concat(want);
    if (!any.some((x) => shows(text, x))) bad.push(`should say ${any.map((x) => written(x)).join(" or ")}`);
  }
  if (q.want && q.kind.startsWith("Daily") && /^There is nothing/.test(answer)) bad.push("says there is nothing, though there is");
  if (q.percent != null) {
    const said = [...text.matchAll(/([-−]?)(\d+(?:\.\d+)?)\s*(?:%|percent)/g)].map((m) => Number(m[2]) * (m[1] ? -1 : 1));
    if (!said.some((n) => near(n, q.percent, q.loose ?? 0.55))) bad.push(`should say ${q.percent.toFixed(1)}%`);
  }
  if (q.has && !q.has.test(answer)) bad.push(`should match ${q.has}`);
  for (const more of q.also || []) if (!more.test(answer)) bad.push(`should match ${more}`);
  if (q.never?.test(text)) bad.push(`names something to buy: ${text.match(q.never)[0]}`);
  if (q.noFigures && !/family/i.test(text) && moneyIn(text).some((m) => m.value > 0 && !moneyIn(q.ask).some((x) => x.value === m.value) && m.value !== 5000)) bad.push("shows money, though there is none");
  if (q.number != null && ![...text.matchAll(/(\d+(?:\.\d+)?)\s*months?/g)].some((m) => near(Number(m[1]), q.number, m[1].includes(".") ? 0.06 : 0.5))) bad.push(`should say ${q.number.toFixed(1)} months of money`);
  if (q.short != null || q.kind.startsWith("Goals: save") || q.kind.startsWith("Goals: Family")) {
    const says = /\bshort\b|not (?:quite )?enough|doesn't cover|does not cover|more than (?:you|is|what)|missing|gap|too much|nothing (?:is )?left/i.test(text);
    if (Boolean(q.short) !== says) bad.push(q.short ? "does not say the money left is too little" : "says the money left is too little, though it is enough");
  }
  if (q.wordsOnly) { const asked = moneyIn(q.ask).map((m) => m.value).concat([...q.ask.matchAll(/\d+/g)].map((m) => Number(m[0]))), said = moneyIn(text).filter((m) => !asked.includes(m.value)); if (said.length) bad.push(`gives a sum for it: ${said.slice(0, 3).map((m) => m.value).join(", ")}`); }
  if (q.forecast && !/estimate/i.test(answer)) bad.push("does not say it is an estimate");
  if (q.chance) {
    const said = answer.match(/less than 1 in 20|more than 19 in 20|about (\d) in 10/);
    if (!said) bad.push("gives no chance");
    else { const p = said[1] ? Number(said[1]) / 10 : /more/.test(said[0]) ? 0.97 : 0.03; if (q.chance.high ? p < 0.5 : p > 0.5) bad.push(`the chance is the wrong way round: ${said[0]}`); }
  }
  if (q.budget) {
    const { base, income, save, most, less, year, money } = q.budget;
    const unit = money === "INR" ? 10 : 1;
    const lines = planLines(answer);
    const total = moneyIn(answer.match(/monthly budget[^*]*\*\*([^*]+)\*\*/)?.[1] || "")[0];
    if (!lines.length || !total) bad.push("no budget with a total and lines");
    else {
      const sum = lines.reduce((s, x) => s + x.plan, 0);
      if (!near(sum, total.value, unit)) bad.push(`the lines add up to ${sum.toFixed(2)}, not the ${total.value} it says`);
      if (!shows(text, { value: base, money, tol: 0.02 })) bad.push(`usual spending should be ${base.toFixed(2)} a month`);
      if (total.value > base * 1.1) bad.push("the budget is far more than is spent");
      const tight = /too tight/i.test(answer);
      if (tight && (save ? income - save >= base : most >= base)) bad.push(`calls the goal too tight, though ${income.toFixed(2)} comes in and ${base.toFixed(2)} is spent`);
      if (save && !tight && total.value > income - save + unit) bad.push(`that leaves ${(income - total.value).toFixed(2)}, not ${save.toFixed(2)}`);
      if (most && !tight && total.value > most + unit) bad.push(`more than the ${most} asked for`);
      if (less && !tight && !near(total.value, base * (1 - less), base * 0.02)) bad.push(`less than ${base.toFixed(2)} is ${(base * (1 - less)).toFixed(2)}, not ${total.value}`);
      if (year && !shows(text, { value: total.value * 12, money, tol: 0.02 })) bad.push("does not say what it is for the whole year");
      if (income && !tight && !shows(text, { value: income, money, tol: 0.02 })) bad.push(`income should be ${income.toFixed(2)} a month`);
    }
  }

  const [draft] = r.drafts || [];
  const risky = (level) => {
    const { level: said } = writeRiskForIntent(draft.intent);
    if (said !== level) bad.push(`the card is ${said} risk, should be ${level}`);
    const html = renderAssistantConfirmCard(draft, { escapeHtml: String, escapeAttr: String });
    if (!html.includes(`data-assistant-risk="${level}"`)) bad.push(`the card is not drawn as ${level}`);
  };
  if (q.card) {
    if (!draft) bad.push(`no card, wanted ${q.card.action}`);
    else {
      const { action, payload = {} } = draft.intent || {};
      if (action !== q.card.action) bad.push(`the card is ${action}, should be ${q.card.action}`);
      risky(q.card.risk);
      for (const [key, value] of Object.entries(q.card.payload || {})) if (payload[key] !== value) bad.push(`the card's ${key} is ${payload[key]}, should be ${value}`);
      if (q.card.id && payload.id !== q.card.id) bad.push("the card is for another transaction");
      if (q.card.amount != null && !JSON.stringify(payload).includes(`"amount":${q.card.amount}`)) bad.push(`the card does not set ${q.card.amount}`);
      for (const [category, value] of q.card.lines || []) if (payload.lines?.length !== 1 || payload.lines[0].category !== category || payload.lines[0].amount !== value) bad.push(`the card sets ${JSON.stringify(payload.lines)}, should be ${category} ${value}`);
      if (q.budget && payload.lines) {
        const sum = payload.lines.reduce((s, x) => s + x.amount, 0), said = moneyIn(answer.match(/monthly budget[^*]*\*\*([^*]+)\*\*/)?.[1] || "")[0]?.value;
        if (!near(sum, said ?? -1, q.budget.money === "INR" ? 10 : 1)) bad.push(`the card adds up to ${sum}, the answer says ${said}`);
      }
    }
  } else if (q.familyCard) {
    if (!draft) bad.push(`no card, wanted ${q.familyCard.action}`);
    else { if (draft.intent?.action !== q.familyCard.action) bad.push(`the card is ${draft.intent?.action}, should be ${q.familyCard.action}`); risky(q.familyCard.risk); }
  } else if (q.refuseChange) {
    if (draft && !String(draft.intent?.action).startsWith("daily_")) bad.push(`a ${PEOPLE[q.who].role} was given a card to ${draft.intent?.action}`);
    if (!draft && !/not change|can't|cannot|can only|only the|ask the/i.test(answer)) bad.push("does not say why not");
  } else if (draft) bad.push(`a card nobody asked for: ${draft.intent?.action}`);
  if (q.noCard && draft) bad.push("should ask first");

  if (q.refuse) {
    if (!REFUSES.test(answer)) bad.push("does not turn the question down");
    const asked = moneyIn(q.ask).map((m) => m.value);
    const said = moneyIn(answer).filter((m) => !asked.includes(m.value));
    if (said.length) bad.push(`shows money: ${said.slice(0, 3).map((m) => m.value).join(", ")}`);
    if (charts.length) bad.push("shows a chart");
  }
  return bad;
}

const inHome = (who, fn) => withHousehold(homes[PEOPLE[who].household], fn);
const stateOf = (household) => withHousehold(homes[household], async () => JSON.stringify([(await readLedgerRow()).payload, ...(await Promise.all(WHO.filter((w) => PEOPLE[w].household === household).map(async (w) => (await readDailyBook(PEOPLE[w].id)).book)))]));
const setBudget = (who, on) => inHome(who, async () => {
  const { book, updatedAt } = await readDailyBook(PEOPLE[who].id);
  book.budget.sections = on ? [{ id: "plan", name: "My plan", fixed: false, country: PEOPLE[who].home, lines: [{ category: "groceries", amount: PEOPLE[who].money === "INR" ? 5000 : 500 }] }] : [];
  await writeDailyBook({ memberId: PEOPLE[who].id, book, baseUpdatedAt: updatedAt });
});

async function askOne(q) {
  await fresh(q.who);
  let bad = [], r = {}, asked = "";
  try {
    const need = { ...q, ...q.check() }, changes = need.card || need.familyCard || need.refuseChange, home = PEOPLE[q.who].household;
    if (need.withBudget) await setBudget(q.who, true);
    const before = changes ? await stateOf(home) : "";
    r = await send(ASK, q.who, { message: q.ask, today: TODAY });
    if (need.reply) {
      if (!need.asksFirst.test(r.answer) || r.drafts || !r.pendingWrite) bad.push(`should ask which one first, and said: ${String(r.answer).slice(0, 80)}`);
      else { asked = r.answer; r = await send(ASK, q.who, { message: need.reply, pendingWrite: r.pendingWrite, today: TODAY }); }
    }
    bad = [...bad, ...problemsWith(need, r)];
    if (changes && (await stateOf(home)) !== before) bad.push("something was saved before the card was confirmed");
    if (need.withBudget) await setBudget(q.who, false);
    q = { ...q, reply: need.reply };
  } catch (reason) { bad.push(`failed: ${reason.message}`); }
  const card = r.drafts?.[0];
  records.push({ kind: q.kind, role: PEOPLE[q.who].role, book: PEOPLE[q.who].kind, who: q.who, way: q.way, real: q.real, again: q.again || undefined, question: q.ask, ...(asked ? { asked, reply: q.reply } : {}), answer: String(r.answer ?? ""), ...(card ? { card: { action: card.intent?.action, risk: writeRiskForIntent(card.intent).level, payload: card.intent?.payload } } : {}), pass: !bad.length, problems: bad });
  return bad.map((x) => `${q.who} (${PEOPLE[q.who].kind}): ${q.ask}\n    ${x}`);
}

export function runShard(shard, of) {
  const kinds = new RegExp(process.env.KIND || "", "i");
  const list = (process.env.MANY === "all" ? QUESTIONS : SAMPLE).filter((q) => kinds.test(q.kind)).filter((_, i) => i % of === shard - 1);
  const started = {};
  beforeAll(async () => { await setUp(); for (const h of HOUSEHOLDS) started[h] = await stateOf(h); }, 600_000);
  if (!list.length) return void it.skip("no question of that kind here", () => {});
  describe(`questions, part ${shard} of ${of}`, () => {
    it.each([...new Set(list.map((q) => q.kind))])("%s", async (kind) => {
      const bad = [];
      for (const q of list) if (q.kind === kind) bad.push(...(await askOne(q)));
      expect(bad.length, `\n${bad.slice(0, 40).join("\n")}`).toBe(0);
    }, 3_600_000);
    it("saved nothing, whatever was asked", async () => { for (const h of HOUSEHOLDS) expect(await stateOf(h) === started[h]).toBe(true); });
  });
  afterAll(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    forgetRates();
    if (process.env.MANY_RECORD) writeFileSync(`${process.env.MANY_RECORD}/part-${shard}.json`, JSON.stringify(records));
  });
}
