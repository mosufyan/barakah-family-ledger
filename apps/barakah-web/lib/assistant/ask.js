import { answerFromGuides } from "./guideAnswers.js";
import { appAssistant, appOwnerSettings, withinAppOwner } from "../householdControls.js";
import {
  DEFAULT_ASSISTANT_POLICY,
  mergeAssistantPolicyPartial,
  policyFor,
  publicAssistantStatus,
  sanitizeAssistantPolicy,
  siteLockdownBanner,
} from "./policy.js";
import { VIEWER_WRITE_MESSAGE, effectiveAssistantCaps, memberCanProposeLedgerWrites } from "./permissions.js";
import { household, sql } from "../db.js";
import { MONEY, currencyOf } from "../../src/countries.js";
import { homesOf, rateIn } from "../../src/homes.js";
import { dailySums, moneyText } from "../../src/daily/book.js";
import { readDailyBook } from "../dailyBook.js";
import { ratesFor } from "./dailyRates.js";
import {
  extractYearIdFromMessage,
  ledgerCategoryBreakdown,
  ledgerFxStatus,
  ledgerMemberRoles,
  ledgerYearSummary,
  ledgerZakatDue,
  listLedgerYearIds,
  meantYearId,
} from "./ledgerTools.js";
import { xyChart } from "./yearChart.js";
import { asksForGoal } from "./goals.js";
import { isOffTopic, isOffTopicFor } from "./offTopic.js";
import { moreThanATotal, spanIn } from "./familyMonths.js";
import { daysIn, holds, naming, ownMoney } from "./insights.js";
import { isOwnWording } from "./ownWords.js";
import { readPlainAsk, sayPlainly } from "./plainAsks.js";
import { inOtherWords, notCaught, plainQuestion, ramadanDays } from "./plainQuestion.js";
import { sameChange, spelt, withoutGreeting, recordSaid } from "./sameQuestion.js";
import { tellsChange } from "./toldChange.js";
import { parseWriteRequest } from "./writeParse.js";
import { CHANGES, notUsed, onlyTold, wantsPicture } from "./unplaced.js";
import { MEANS } from "./dailyWords.js";
import { notCovered } from "./wordsUsed.js";
import { answerFromLedger, familyFirst, honest, inEnglish, ONLY_MONEY, namedHome, yearsAsked, zakatPlaceNote } from "./ledgerAnswers.js";
import { askedLately, nextQuestions } from "./nextQuestions.js";
import {
  listPublicVoiceLocales,
  resolveVoiceLocaleId,
} from "./voiceLocales.js";
import { changesOn } from "../../src/assistant/changes.js";

export const ASSISTANT_POLICY_KEY = "assistant_policy";

const ASK_SUGGESTIONS = [
  "Summarise this year",
  "What are our top spending categories?",
  "How is my Daily this month?",
  "Suggest a budget for me",
  "What will I spend next month?",
  "How much zakat is due?",
  "What is this year's exchange rate?",
  "Who has access to our family's money?",
];

/**
 * Opening chips when the chat is empty / status bootstrap.
 * @param {unknown} policy
 */
export function assistantAskSuggestions(policy) {
  const clean = sanitizeAssistantPolicy(policy);
  if (!clean.chatShowSuggestions || !clean.enableAssistant) return [];
  return [...ASK_SUGGESTIONS].slice(0, 6);
}

const STAGES = new Set(["write_help", "awaiting_confirm", "applied", "cancelled"]);

/**
 * Up to four chips that follow from the last answer (nextQuestions.js), when the Barakah admin shows them.
 * @param {{
 *   message?: string, question?: string, answer?: string, policy?: unknown, hasDraft?: boolean, writeStage?: string,
 *   draftAction?: string, draft?: object | null, ledger?: object, member?: object | null, members?: object[], country?: string,
 *   place?: string, today?: string, asked?: unknown, guide?: string, app?: string, chips?: string[] | null,
 * }} [params]
 */
export function assistantFollowUpSuggestions({ policy, hasDraft = false, writeStage = "", draftAction = "", draft = null, asked, ...given } = {}) {
  const clean = sanitizeAssistantPolicy(policy);
  if (!clean.chatShowSuggestions || !clean.enableAssistant) return [];
  const stage = STAGES.has(writeStage) ? writeStage : hasDraft ? "awaiting_confirm" : "";
  return nextQuestions({ ...given, asked: askedLately(asked), stage, draft: draft || draftAction ? { ...draft, action: draftAction } : null });
}

export async function loadStoredAssistantPolicy() {
  const rows = await sql(
    `select value from household_settings where household_id = $2 and key = $1 limit 1`,
    [ASSISTANT_POLICY_KEY, household()]
  );
  const raw = rows[0]?.value;
  const own = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  // What the Barakah admin allows comes on top, and the household cannot change it.
  const [allowed, app] = await Promise.all([appOwnerSettings(), appAssistant()]);
  return withinAppOwner(own, allowed, DEFAULT_ASSISTANT_POLICY, app);
}

export function loadEffectiveAssistantPolicy(stored) {
  return sanitizeAssistantPolicy(
    mergeAssistantPolicyPartial(DEFAULT_ASSISTANT_POLICY, stored || {})
  );
}

/**
 * @param {unknown} policy
 */
/**
 * @param {unknown} requested
 * @param {unknown} policy
 */
export function resolveAssistantVoiceLocale(requested, policy) {
  const clean = sanitizeAssistantPolicy(policy);
  return resolveVoiceLocaleId(
    requested,
    clean.chatVoiceLocalesEnabled,
    clean.chatVoiceLocaleDefault,
  );
}

/**
 * @param {{
 *   member: { id?: string, role?: string },
 *   policy: unknown,
 *   quota?: { ok?: boolean, remaining?: number },
 * }} params
 */
export function gateAssistantAsk({ member, policy, quota } = {}) {
  const clean = policyFor(member, policy);
  const caps = effectiveAssistantCaps(member, clean);

  if (!clean.enableAssistant) {
    return { ok: false, status: 503, message: "The assistant is turned off for this household." };
  }
  if (clean.incidentMode) {
    return { ok: false, status: 503, message: clean.incidentMessage };
  }
  if (clean.maintenanceMode) {
    return { ok: false, status: 503, message: clean.maintenanceMessage };
  }
  if (!caps.ask) {
    return { ok: false, status: 403, message: "You do not have permission to use the assistant." };
  }
  if (quota && quota.ok === false) {
    return {
      ok: false,
      status: 429,
      message: "Daily assistant question limit reached. Try again later.",
      remaining: Math.max(0, Number(quota.remaining) || 0),
    };
  }
  return { ok: true, caps, policy: clean };
}

function formatUsd(n) {
  const value = Number(n || 0);
  const cents = Number.isInteger(value) ? 0 : 2;
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: cents, maximumFractionDigits: 2 })}`;
}

/** Short social openers that should not fall through to the year snapshot. */
export function isSocialChitchat(message) {
  const raw = withoutGreeting(message).toLowerCase();
  if (!raw || raw.length > 100) return false;
  const text = raw.replace(/[!?.,…]+$/g, "").trim();
  // "Hey, how much did we spend?" is a question with a greeting in front.
  if (/\bwhat can\b|\bcan you help\b/.test(text)) return false;
  if (/\b(?:how much|how many|net|savings?|saved?|incomes?|earn\w*|expens\w+|spen[dt]\w*|zakat|fx|rate|ledger|invest\w*|categor\w+|add|delete|show|list)\b/.test(text)) {
    return false;
  }
  if (/^(hi|hello|hey|yo|hola|namaste|salaam)\b/.test(text)) return true;
  if (/^(good (morning|afternoon|evening|night))\b/.test(text)) return true;
  if (/^(thanks|thank you|thx|ty)\b/.test(text)) return true;
  if (/^(bye|goodbye|see you|take care)\b/.test(text)) return true;
  // "how are you?" / "how's it going?" — skip if the line also looks ledger-related
  if (
    /\b(how are you|how're you|how's it going|how is it going|how are things|what's up|whats up)\b/.test(
      text
    )
  ) {
    return !/\b(net|savings|income|expense|zakat|fx|ledger|spend|categor|member|backup|year|balance)\b/.test(
      text
    );
  }
  return false;
}

/** "Did anyone add the power bill?" and "change in water bill" ask about a change; they do not ask for one. */
const ASKS_ABOUT = /^\W*(?:(?:hey|hi|hello|ok|okay|so|and|please)\W+)*(?:(?:what|whats|what's|when|which|who|where|why|did|does|is|are|was|were|has|have|had|show|list|compare)\b|do (?:we|i|you|they)\b|how (?:much|many)\b|(?:the |any )?(?:changes?|records?|log) (?:in|of|for|to)\b)/i;

export function looksLikeWriteRequest(message) {
  const text = String(message || "").toLowerCase();
  if (ASKS_ABOUT.test(text)) return false;
  // "Can we save $8,000 in 3 years?" is a goal to work out, not something to add.
  if (asksForGoal(plainQuestion(message, new Date().toISOString().slice(0, 10)), new Date().toISOString().slice(0, 10))) return false;
  if (
    /\b(add|create|insert|record|log|enter|note down|put in|delete|remove|update|edit|change|rename)\b.{0,48}\b(transaction|expense|income|salary|paycheck|wages?|bonus|refund|payment|bill|purchase|txn|entry|category|year|fx|zakat|backup|invest)/i.test(
      text
    )
  ) {
    return true;
  }
  return /\b(add|create|record|log|enter|note down|put in)\b.{0,24}(?:\b(?:rupees?|dollars?|\d+)|[₹$])/i.test(text);
}

function changeLine(label, years, values, format = formatUsd) {
  const first = Number(values[0]) || 0;
  const last = Number(values[values.length - 1]) || 0;
  const diff = last - first;
  const arrow = diff > 0 ? "📈" : diff < 0 ? "📉" : "➖";
  const pct = first ? ` (${diff >= 0 ? "+" : ""}${((diff / Math.abs(first)) * 100).toFixed(1)}%)` : "";
  const amount = `${diff >= 0 ? "+" : "−"}${format(Math.abs(diff))}`;
  return `- ${arrow} **${label} ${years[0]}→${years[years.length - 1]}:** ${amount}${pct}`;
}

const ASKS_EXTREME = /\b(best|worst|highest|most|biggest|largest|max(?:imum)?|lowest|least|smallest|min(?:imum)?)\b/;

/** "Which year had the highest X?" gets a one-line verdict on top of the comparison. */
function extremeLine(text, label, years, values, format = formatUsd) {
  const m = text.match(ASKS_EXTREME);
  if (!m) return null;
  const costs = /spending|expenses|zakat/.test(label);
  const low = m[1] === "best" ? costs : m[1] === "worst" ? !costs : /lowest|least|smallest|min/.test(m[1]);
  let best = 0;
  values.forEach((v, i) => {
    if (low ? Number(v) < Number(values[best]) : Number(v) > Number(values[best])) best = i;
  });
  return `- 🏆 **${low ? "Lowest" : "Highest"} ${label}:** ${years[best]} (${format(Number(values[best]) || 0)})`;
}

/** "Was 2025 better than 2024?" is answered by which year saved more. */
function betterLine(text, [first, second]) {
  const word = text.match(/\b(better|worse)\b/)?.[1];
  if (!word || first.savings === second.savings) return null;
  const more = second.savings > first.savings ? second : first;
  return `**${more.yearId}** was the better year for savings: ${formatUsd(first.savings)} in ${first.yearId}, ${formatUsd(second.savings)} in ${second.yearId}.\n`;
}

/** Owner / Editor / Viewer, as the app shows them. */
function roleWord(role) {
  const r = String(role || "").trim();
  return r ? r[0].toUpperCase() + r.slice(1).toLowerCase() : r;
}

function missingYearsNote(missing, availableYears) {
  if (!missing.length) return "";
  return `\n\n_No figures for ${missing.join(", ")} (available: ${availableYears.join(", ") || "none yet"})._`;
}

/**
 * One reply covering several years, so a range never collapses to its first year.
 * @returns {string | null} null when fewer than two of the years exist
 */
function multiYearAnswer(text, yearIds, { ledger, availableYears }) {
  const years = yearIds.filter((y) => availableYears.includes(y));
  const missing = yearIds.filter((y) => !availableYears.includes(y));
  if (years.length < 2) return null;
  const span = `${years[0]}–${years[years.length - 1]}`;
  const note = missingYearsNote(missing, availableYears);

  if (/zakat/.test(text)) {
    const rows = years.map((y) => ledgerZakatDue(ledger, y));
    const totalDue = rows.reduce((s, z) => s + (Number(z.dueUsd) || 0), 0);
    return [
      `Zakat across **${span}**:`,
      ...rows.map(
        (z) => `- **${z.yearId}:** wealth ${formatUsd(z.totalUsd)} · due ${formatUsd(z.dueUsd)}`
      ),
      `- **Total due:** ${formatUsd(totalDue)}`,
      extremeLine(text, "zakat due", years, rows.map((z) => z.dueUsd)),
      changeLine("Zakat due", years, rows.map((z) => z.dueUsd)),
      "",
      xyChart({
        title: "Zakat due by year (USD)",
        years,
        yLabel: "USD",
        series: [{ values: rows.map((z) => z.dueUsd) }],
      }),
    ].filter((l) => l != null).join("\n") + note;
  }

  if (/\b(?:fx|exchange|rates?)\b/.test(text)) {
    const rows = years.map((y) => ledgerFxStatus(ledger, y)), kept = homesOf(ledger).map(currencyOf);
    // Rupees are the rate only where the household keeps rupees.
    const own = kept.includes("INR") ? "" : kept.find((x) => x !== "USD");
    if (own) {
      const rates = years.map((y) => rateIn(ledger.years?.[y], own));
      return [`${own} for one dollar across **${span}**:`, ...years.map((y, i) => `- **${y}:** ${moneyText(own, rates[i])} per $1`), changeLine("Rate", years, rates, (n) => moneyText(own, n)), "", xyChart({ title: `${own} for one dollar by year`, years, yLabel: `${own} per USD`, series: [{ kind: "line", values: rates }] })].filter((l) => l != null).join("\n") + note;
    }
    return [
      `USD→INR across **${span}**:`,
      ...rows.map((f) => `- **${f.yearId}:** ${f.fxRate ? `₹${f.fxRate} per $1` : "no rate yet"}${f.frozen ? " (frozen)" : ""}`),
      changeLine("Rate", years, rows.map((f) => f.fxRate), (n) => `₹${Number(n.toFixed(2))}`),
      "",
      xyChart({
        title: "USD to INR rate by year",
        years,
        yLabel: "INR per USD",
        series: [{ kind: "line", values: rows.map((f) => f.fxRate) }],
      }),
    ].filter((l) => l != null).join("\n") + note;
  }

  const sums = years.map((y) => ledgerYearSummary(ledger, y));
  if (/categor|spend|expense|breakdown|top/.test(text) && !/income|saving|net/.test(text)) {
    return [
      `Spending across **${span}**:`,
      ...sums.map((s) => `- **${s.yearId}:** ${formatUsd(s.expensesUsd)}`),
      extremeLine(text, "spending", years, sums.map((s) => s.expensesUsd)),
      changeLine("Spending", years, sums.map((s) => s.expensesUsd)),
      "",
      xyChart({
        title: "Expenses by year (USD)",
        years,
        yLabel: "USD",
        series: [{ values: sums.map((s) => s.expensesUsd) }],
      }),
    ].filter((l) => l != null).join("\n") + note;
  }

  return [
    years.length === 2 ? betterLine(text, sums) : null,
    `Year-by-year snapshot **${span}**:`,
    ...sums.map(
      (s) =>
        `- **${s.yearId}:** income ${formatUsd(s.incomeUsd)} · expenses ${formatUsd(s.expensesUsd)} · savings ${formatUsd(s.savings)}`
    ),
    /\bsav|\b(?:best|worst)\b/.test(text)
      ? extremeLine(text, "savings", years, sums.map((s) => s.savings))
      : /\b(?:income|earn)/.test(text)
        ? extremeLine(text, "income", years, sums.map((s) => s.incomeUsd))
        : extremeLine(text, "expenses", years, sums.map((s) => s.expensesUsd)),
    changeLine("Income", years, sums.map((s) => s.incomeUsd)),
    changeLine("Expenses", years, sums.map((s) => s.expensesUsd)),
    "",
    xyChart({
      title: "Income vs expenses by year (USD)",
      years,
      yLabel: "USD",
      series: [
        { values: sums.map((s) => s.incomeUsd) },
        { kind: "line", values: sums.map((s) => s.expensesUsd) },
      ],
    }),
    "_Bars show income; the line shows expenses._",
  ].filter((l) => l != null).join("\n") + note;
}

/** `oneYear` says the years were looked at already: "gone up" always means two, so asking again would never end. */
function groundedAnswerFromMessage(message, { ledger, members, yearId, canWrite = true, today, oneYear = "" } = {}) {
  const text = String(message || "").toLowerCase();
  const availableYears = listLedgerYearIds(ledger);
  const namedYears = oneYear ? [oneYear] : yearsAsked(message, ledger, today);
  const asksWhichYear = /\b(?:which|what) year\b/.test(text) && ASKS_EXTREME.test(text);
  const yearIds = asksWhichYear && namedYears.length < 2 ? availableYears : namedYears;
  const isSocial = isSocialChitchat(message);
  const isBlockedWrite = !canWrite && looksLikeWriteRequest(message);
  let extraNote = "";
  let askedYear = namedYears.length === 1 ? namedYears[0] : extractYearIdFromMessage(message);
  if (yearIds.length >= 2 && !isSocial && !isBlockedWrite) {
    const multi = multiYearAnswer(text, yearIds, { ledger, availableYears });
    if (multi) return multi;
    const present = yearIds.filter((y) => availableYears.includes(y));
    if (present.length === 1) {
      askedYear = present[0];
      extraNote = missingYearsNote(
        yearIds.filter((y) => !availableYears.includes(y)),
        availableYears
      );
    }
  }
  let resolvedYearId = yearId;
  if (askedYear) {
    if (!availableYears.includes(askedYear)) {
      return `I don't have figures for ${askedYear}. Available years: ${
        availableYears.length ? availableYears.join(", ") : "none yet"
      }.`;
    }
    resolvedYearId = askedYear;
  } else {
    resolvedYearId = meantYearId(ledger, yearId, today);
  }
  if (extraNote) {
    const single = groundedAnswerFromMessage(
      String(message).replace(/\b20\d{2}\b/g, " ").concat(` ${askedYear}`),
      { ledger, members, yearId: askedYear, canWrite, today, oneYear: askedYear }
    );
    return `${single}${extraNote}`;
  }

  const summary = ledgerYearSummary(ledger, resolvedYearId);
  const fx = ledgerFxStatus(ledger, resolvedYearId);

  if (isSocialChitchat(message)) {
    if (/^(thanks|thank you|thx|ty)\b/.test(text.trim())) {
      return "You're welcome. Ask any time about spending, savings, zakat or the exchange rate.";
    }
    if (/^(bye|goodbye|see you|take care)\b/.test(text.trim())) {
      return "Take care. I'm here when you need me.";
    }
    return "I'm doing well, and happy to help with your family's money. What would you like to know?";
  }

  if (!canWrite && looksLikeWriteRequest(message)) {
    return VIEWER_WRITE_MESSAGE;
  }

  if (/\b(?:members?|access|roles?|permissions?)\b|\bwho can\b/.test(text)) {
    const roles = ledgerMemberRoles(members);
    if (!roles.length) {
      return "I could not load the list of people in this household. Ask the household owner if you need to know who has access.";
    }
    const lines = roles.map((m) => `- **${m.name || m.id}:** ${roleWord(m.role)}`);
    return `Household access:\n${lines.join("\n")}`;
  }

  if (/\b(?:fx|exchange|inr|usd|rates?)\b/.test(text)) {
    if (!fx.fxRate) {
      return `I do not see an exchange rate for ${fx.yearId || "this year"} yet.`;
    }
    const frozen = fx.frozen ? "yes" : "no";
    return [
      `Exchange rate for **${fx.yearId}** (rupees for one dollar):`,
      `- **Rate:** ${fx.fxRate}`,
      `- **Frozen:** ${frozen}`,
      fx.source ? `- **Source:** ${fx.source}` : null,
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (/zakat/.test(text)) {
    const z = ledgerZakatDue(ledger, resolvedYearId);
    return [
      `Zakat for **${z.yearId}**:`,
      `- **Zakatable wealth:** ${formatUsd(z.totalUsd)}`,
      `- **Zakat due (2.5%):** ${formatUsd(z.dueUsd)}`,
    ].join("\n");
  }

  if (/categor|spend|expense|breakdown|\btop\b/.test(text) && !/\bincome\b|\bvs\.?\b|\bversus\b/.test(text)) {
    const all = ledgerCategoryBreakdown(ledger, resolvedYearId);
    if (!all.length) {
      return `No expense categories found for ${summary.yearId}.`;
    }
    const rows = all.slice(0, 6);
    // Without the rest, the chart's percentages would not match the list's.
    const total = all.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const rest = all.slice(6).reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    if (rest > 0 && total > 0) {
      rows.push({
        id: "everything-else",
        label: "Everything else",
        amount: Math.round(rest * 100) / 100,
        share: `${((rest / total) * 100).toFixed(1)}%`,
      });
    }
    const lines = rows.map((r) => {
      const name = r.label && r.label !== "Other" ? r.label : r.id;
      return `- **${name}:** ${MONEY.get(all[0].currency).symbol}${Number(r.amount).toLocaleString(all[0].currency === "INR" ? "en-IN" : "en-US")} (${r.share})`;
    });
    const pieRows = rows
      .map((r) => {
        const name = String(r.label && r.label !== "Other" ? r.label : r.id)
          .replace(/"/g, "")
          .slice(0, 28);
        const amount = Math.max(0, Math.round(Number(r.amount) || 0));
        if (!name || !amount) return null;
        return `  "${name}" : ${amount}`;
      })
      .filter(Boolean);
    const pie =
      pieRows.length >= 2
        ? `\n\n\`\`\`mermaid\npie title ${summary.yearId} expenses\n${pieRows.join("\n")}\n\`\`\``
        : "";
    return `Top categories for **${summary.yearId}**:\n${lines.join("\n")}${pie}`;
  }

  if (summary.missing) {
    return `I could not find figures for ${summary.yearId}. Available years: ${
      availableYears.length ? availableYears.join(", ") : "none yet"
    }.`;
  }

  const wantChart = /chart|diagram|visual|pie|graph|murmur|mermaid/i.test(text);
  const bullets = [
    `Year **${summary.yearId}** snapshot${wantChart ? ", shown below" : ""}:`,
    `- **Income:** ${formatUsd(summary.incomeUsd)}`,
    `- **Expenses:** ${formatUsd(summary.expensesUsd)}`,
    `- **Savings:** ${formatUsd(summary.savings)}`,
    `- **Investments:** ${formatUsd(summary.investUsd)}`,
    `- **Net:** ${formatUsd(summary.net)}`,
    summary.givingUsd > 0 ? `- **Giving:** ${formatUsd(summary.givingUsd)}` : null,
  ].filter(Boolean);

  // Slices must add up to the income they divide; an overspent year gets bars instead.
  const parts = [["Expenses", summary.expensesUsd], ["Investments", summary.investUsd], ["Left over", summary.net]]
    .map(([name, amount]) => [name, Math.round((Number(amount) || 0) * 100) / 100]);
  const slices = parts.filter(([, n]) => n > 0);
  let pie = "";
  if (Number(summary.incomeUsd) > 0 && parts.every(([, n]) => n >= 0) && slices.length >= 2) {
    pie = `\n\n\`\`\`mermaid\npie title Where ${summary.yearId} income went\n${slices.map(([name, n]) => `  "${name}" : ${n}`).join("\n")}\n\`\`\``;
  } else if (wantChart && (summary.incomeUsd > 0 || summary.expensesUsd > 0)) {
    pie = `\n\n${xyChart({
      title: `${summary.yearId} in dollars`, years: ["Income", "Expenses", "Investments"], yLabel: "USD",
      series: [{ values: [summary.incomeUsd, summary.expensesUsd, summary.investUsd] }],
    })}`;
  }

  return `${bullets.join("\n")}${pie}`;
}

/**
 * The answer to a question, worked out here from their own records. Nothing is sent anywhere.
 * @param {{
 *   message: string,
 *   ledger: Record<string, unknown>,
 *   members?: Array<Record<string, unknown>>,
 *   policy: unknown,
 * }} params
 */
export async function answerAssistantQuestion({
  message,
  ledger,
  members = [],
  member = null,
  policy,
  today,
  country = "",
} = {}) {
  const clean = sanitizeAssistantPolicy(policy);
  const canWrite = memberCanProposeLedgerWrites(member || { role: "viewer" }, clean);
  const yearId = meantYearId(ledger, extractYearIdFromMessage(message) || undefined, today);
  const asked = inEnglish(message);
  // Whatever the role, and before any AI service could see it.
  if (isOffTopic(asked)) return { answer: ONLY_MONEY, usedLlm: false, local: true };
  const direct =
    isSocialChitchat(message) || (!canWrite && looksLikeWriteRequest(message) && !/^\W*(?:how|can i|can we|may i|could i)\b[^\d]*$/i.test(message))
      ? null
      : answerFromLedger(message, {
          ledger, members, member, canWrite, today, country,
          caps: effectiveAssistantCaps(member || { role: "viewer" }, clean),
        });
  // Names of entries and people, and fixed wording, never leave the server.
  if (direct?.local) return { answer: direct.answer, usedLlm: false, local: true, ...(direct.speak ? { speak: direct.speak } : {}), ...(direct.choices ? { choices: direct.choices } : {}) };
  const general = direct ? "" : groundedAnswerFromMessage(asked, { ledger, members, yearId, canWrite, today });
  // A total stands only when it used every word that matters, and the whole picture only when it was asked for.
  if (general && !isSocialChitchat(message)) {
    if (onlyTold(asked, general)) return { answer: CHANGES, usedLlm: false, local: true };
    const unused = notUsed(asked, general);
    if (unused || (/^Year \*\*/.test(general) && !wantsPicture(asked) && !extractYearIdFromMessage(asked))) { const { answer, choices } = honest(asked, unused, ledger); return { answer, choices, usedLlm: false, local: true }; }
  }
  const place = /\bzakat/i.test(asked) && /zakat/i.test(general) ? namedHome(asked, ledger) : "";
  const grounded = direct?.answer || `${general}${place ? zakatPlaceNote(place) : ""}`;
  const local = Boolean(direct?.named);
  return { answer: grounded, usedLlm: false, local };
}

/**
 * @param {{
 *   member: { id?: string, role?: string },
 *   policy: unknown,
 *   remaining?: { question?: number, llm?: number },
 * }} params
 */
export function buildAssistantStatusPayload({ member, policy, remaining = {} } = {}) {
  const clean = sanitizeAssistantPolicy(policy);
  const caps = effectiveAssistantCaps(member, clean);
  const flags = publicAssistantStatus(clean);
  const lockdown = siteLockdownBanner(clean);
  return {
    ok: true,
    caps: {
      ask: caps.ask,
      add: caps.add,
      edit: caps.edit,
      escalate: caps.escalate,
      ledgerOps: caps.ledgerOps,
      ownerAdmin: caps.ownerAdmin,
    },
    flags,
    lockdown,
    locales: [...clean.chatVoiceLocalesEnabled],
    localeOptions: listPublicVoiceLocales(clean.chatVoiceLocalesEnabled),
    defaultLocale: clean.chatVoiceLocaleDefault,
    remaining: {
      question: Math.max(0, Number(remaining.question) || 0),
      llm: Math.max(0, Number(remaining.llm) || 0),
      live: Math.max(0, Number(remaining.live) || 0),
      voice: Math.max(0, Number(remaining.voice) || 0),
      s2sSessions: Math.max(0, Number(remaining.s2sSessions) || 0),
      s2sMinutes: Math.max(0, Number(remaining.s2sMinutes) || 0),
    },
    suggestions: assistantAskSuggestions(clean),
    // The app says what it can do by this, so it never offers what the server would turn down.
    changes: changesOn(),
  };
}

/* ---------- Before anything else: what only a person's own Daily, or more than one total, can answer ---------- */

/** "How much do we owe" as they would ask it of their own Daily. */
const asMine = (text) => text.replace(/\b(?:are|were) we\b/gi, (x) => (/^a/i.test(x) ? "am I" : "was I")).replace(/\bwe(?: are|'re)\b/gi, "I am").replace(/\bwe were\b/gi, "I was").replace(/\bwe\b/gi, "I").replace(/\bours?\b/gi, "my").replace(/\bus\b(?! dollars)/gi, "me");
const NOTE = "\n\n_From your own Daily. Family keeps only a total a month for each category, with no wallets or single days._";
const DATE_WORDS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dated = (d) => `${DATE_WORDS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8))}, ${d.slice(0, 4)}`;
/** Questions about "we" that Daily answers for "I", and Family never can. */
const DAILY_KNOWS = [
  /\b(?:today|yesterday|this week|last week|(?:last|past) \d+ (?:days|weeks))\b(?=.*)/i,
  /\bramadan\b/i,
  // One day, "on 24 December".
  /\b(?:spen[dt]|spending|buy|bought|pa(?:y|id)|earn(?:ed)?|expenses?|costs?)\b.*\b(?:\d{1,2}(?:st|nd|rd|th)? (?:of )?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december)|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december) \d{1,2}(?:st|nd|rd|th)?)\b(?!\d)/i,
  /\b(?:most expensive|biggest|largest|priciest|dearest|costliest) (?:\w+ )?(?:thing|purchase|item|buy)\b/i,
  /\b(?:do|does|much|still) (?:we|i) (?:still )?owe\b|\bwhat (?:do )?we owe\b|\bour (?:total )?debts?\b|\bin debt\b/i,
  /\bemergency (?:fund|money|savings)\b|\brainy day\b/i,
  /\b(?:cash|savings|money) last\b.*\b(?:lost|lose|without|quit|stopp?(?:ed)?)\b/i,
];
/** Money questions that may name nothing but a shop, so they do not look like it: "when was the last plumber visit", "what is Netflix costing me". */
const LAST_ONE = /\b(?:did|have|are|has) (?:i|we|my|our) .*\b(?:made|make|making|lost|lose|losing|gain\w*|profits?|gone up|gone down)\b|\bcost(?:s|ing)? (?:me|us)\b|\bwhen was (?:the |my |our )?last\b/i;
const CHANGE = /^\W*(?:(?:please|pls|can you|could you|just|ok|hi|hey)\W+)*(?:add|log|record|note|enter|delete|remove|change|edit|update|set|make|create|move|transfer|shift|put|undo|pay|mark|send)\b/i;

async function ownBook({ member, ledger, today }) {
  const { book } = await readDailyBook(member.id);
  if (!book?.wallets.length) return null;
  const rates = await ratesFor(book, ledger, today);
  return { book, rates, sums: dailySums(book, rates, today) };
}

/**
 * Reads a question once more before the usual steps.
 * - `question` is what those steps should be given: the English of a Hindi, Urdu or Arabic one, or "my" for "our" where only Daily knows.
 * - `note` belongs under a Daily answer to such a question.
 * - `tongue` says the message was in another language and not all of it was understood.
 * - `answer` is a finished answer.
 */
export async function readFirst({ message, place = "", country = "", ledger, members = [], member = null, policy, today } = {}) {
  const other = inOtherWords(message, { place });
  if (other && (other.left.length || !other.text)) return { question: message, tongue: other.tongue };
  const question = sayPlainly(other?.text || message, String(today || "")).replace(/\belectric(?:al)?(?= bills?\b)/gi, "electricity"), given = { question, foreign: Boolean(other) };
  const text = spelt(withoutGreeting(question)).replace(/\bram[aeo]*[dz]+h?a+n\b/gi, "Ramadan").replace(/\s+/g, " ").trim()
    // "Sum up our groceries from 1 to 15 June" asks what was spent on them then.
    .replace(/^\W*(?:please )?(?:sum|add|total|tot) up (?:all )?(?:of )?(?:(the|my|our) )?([\p{L}& ]+?) (?=(?:from|between|for|in|during|on|over)\b.*\d)/iu, (all, whose, thing) => (!daysIn(question, today) ? all : ((what, who) => `how much did ${who} ${/^(?:income|earnings|salary)$/i.test(thing) ? "earn" : "spend"}${what && !/^(?:income|earnings|salary)$/i.test(what) ? ` on ${what}` : ""} `)(thing.replace(/\s*\b(?:spending|expenses?|costs?|purchases)\b\s*/gi, " ").trim(), /our/i.test(whose || "") ? "we" : "I"))), plain = plainQuestion(text, today);
  // A question about a rule or the app, once it is in English: "kya main zakat apne bhai ko de sakta hoon".
  const guide = other && answerFromGuides({ message: question, member, today });
  if (guide) return { ...given, answer: { ...guide, local: true } };
  if (!member?.id || [question, text, sameChange(text)].some((x) => CHANGE.test(x)) || tellsChange(message, recordSaid(message)) || onlyTold(text, "In **2026**") || isOffTopic(question) && !DAILY_KNOWS.some((x) => x.test(text)) && !LAST_ONE.test(text) && isOffTopicFor(question, (await readDailyBook(member.id)).book)) return given;
  const clean = sanitizeAssistantPolicy(policy);
  if (!effectiveAssistantCaps(member, clean).ask) return given;
  const ours = /\b(?:we|our|ours|us)\b(?! dollars?\b)/i.test(text), mine = /\b(?:i|my|me|mine)\b/i.test(text), familys = /\b(?:family|household|everyone|everybody|all of us)\b/i.test(text);
  // "Imtiaz loses his job, how long could we last": nobody can say here whose pay is whose, so it is told for no income at all.
  if (/\b(?:los(?:es|t|e|ing)|no|without|quits?|leaves?|stops?|stopped|out of|laid off|made redundant)\b.*\b(?:jobs?|work(?:ing)?|income|salary|pay)\b|\blaid off\b|\bredundan\w+/i.test(text) && /\bhow (?:many (?:weeks|months|years)|long)\b/i.test(text) && /\b(?:surviv\w*|last|manage|cope|live|cover|keep going|get by|go on|be ok(?:ay)?)\b/i.test(text) && !/\d/.test(text)) {
    return { ...given, question: "how many months would my savings last?", note: `\n\n_This counts no income at all, from anyone. If somebody still earns, it lasts longer._${ours ? NOTE : ""}` };
  }
  const others = members.filter((m) => m.id !== member.id).map((m) => String(m.name || "").split(" ")[0]).filter((n) => n.length > 1);
  if (others.some((n) => new RegExp(`(?<!\\p{L})${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`, "iu").test(text))) return given;
  const own = familys ? null : await ownBook({ member, ledger, today });
  const money = (currency, n) => `${n < 0 ? "−" : ""}${moneyText(currency, Math.abs(n), Math.abs(n - Math.round(n)) > 0.004)}`;
  const done = (found) => ({ ...given, answer: { ...found, answer: `${found.answer}${ours ? NOTE : ""}`, local: true, usedLlm: false } });
  // Budgets, wallets and single transactions are only ever in their own Daily, whoever "we" is.
  // A button under an answer keeps the answer it was offered for.
  const kept = own && !isOwnWording(question) && readPlainAsk(text, { ...own, today, money, ours });
  if (kept) return kept.ask ? { ...given, question: kept.ask, note: ours ? NOTE : "" } : done(kept);
  // Family's own months, for "is our eating out getting worse".
  const family = !mine && place !== "daily" ? familyFirst(text, { ledger, today, country }) : null;
  if (family) return { ...given, answer: { ...family, local: true, usedLlm: false } };
  if (!own) return given;
  const known = { ...own, today, money, span: spanIn(plain.toLowerCase(), today) };
  const found = ownMoney(text, known) || ownMoney(question, known);
  if (found) return done(found);
  // "How much did we spend at Costco": a shop is only in the notes of their own Daily, and Family has categories.
  const shop = ours && text.match(/\b(?:spen[dt]|spending|paid|pay|buy|bought)\b.*?\b(?:at|on|to|from|for) (?:the )?([\p{L}][\p{L}'& -]*?)(?= (?:in|during|this|last|since|over|so far)\b|[?.!]*$)/iu)?.[1];
  if (shop) {
    const named = naming(shop), known = named.length > 0 && !own.book.categories.some((c) => holds(c.name, named) || naming(c.name).some((w) => named.includes(w)));
    if (known && /^I couldn't find/.test(answerFromLedger(question, { ledger, members, member, today, country })?.answer || "") && own.book.entries.some((e) => holds(e.note || "", named))) return { ...given, question: /\b(?:pay|paid) (?:to|for)\b/i.test(text) ? `how much did I spend on ${shop}${text.slice(text.toLowerCase().lastIndexOf(shop.toLowerCase()) + shop.length)}` : asMine(text), note: NOTE };
  }
  // The person's own months, for "is my eating out getting worse".
  if ((mine || place === "daily") && !ours) {
    const nameOf = (id) => own.book.categories.find((c) => c.id === id)?.name || "Other", all = own.book.entries.filter((e) => own.sums.hasCounted(e));
    const rows = (type) => { const sum = new Map(); for (const e of all) if (e.type === type) { const k = `${e.date.slice(0, 7)}|${nameOf(e.category)}`; sum.set(k, (sum.get(k) || 0) + own.sums.worth(e)); } return [...sum].map(([k, amount]) => ({ month: k.slice(0, 7), name: k.slice(8), amount })); };
    const months = { spent: rows("expense"), earned: rows("income"), today, money: (n) => money(own.sums.currency, n), mine: true }, more = moreThanATotal(text, months) || moreThanATotal(plain, months);
    if (more) return { ...given, answer: { ...more, local: true, usedLlm: false } };
  }
  // Part of a month: the exact days, from the only place that keeps them.
  const days = daysIn(text, today), at = days ? text.toLowerCase().indexOf(days.said) : 0, without = days ? `${text.slice(0, at)} ${text.slice(at + days.said.length)}` : "";
  const otherDays = days && daysIn(without, today);
  // Two stretches side by side, "1 to 15 June or 1 to 15 July": added up here, since whole months would be another question.
  if (otherDays) {
    const said = naming(`${without.replace(new RegExp(otherDays.said.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), " ")}`.replace(/\b(?:compare\w*|spending|expenses?|more|less|than|between|vs|versus|against|difference|higher|lower|costs?|total)\b/gi, " "));
    const cats = said.length ? own.book.categories.filter((c) => holds(c.name, said)) : [];
    if (said.length && !cats.length) return given;
    const spentIn = (d) => own.book.entries.filter((e) => e.type === "expense" && own.sums.hasCounted(e) && e.date >= d.start && e.date <= d.end && (!cats.length || cats.some((c) => c.id === e.category))).reduce((n, e) => n + own.sums.worth(e), 0);
    const [first, second] = [days, otherDays].sort((a, b) => (a.start < b.start ? -1 : 1)), [a, b] = [spentIn(first), spentIn(second)], name = (d) => `${dated(d.start)} to ${dated(d.end)}`, sum = (n) => money(own.sums.currency, n);
    return done({ answer: `${cats.length ? cats.map((c) => c.name).join(" and ") : "Your spending"}${cats.length ? "" : " in Daily"}:\n- **${name(first)}:** ${sum(a)}\n- **${name(second)}:** ${sum(b)}\n- **Difference:** ${Math.abs(a - b) < 0.005 ? "none" : `${sum(Math.abs(a - b))} more from ${name(a > b ? first : second)}`}` });
  }
  if (days && (/\b(?:spen[dt]\w*|spending|expenses?|cost|pay|paid|earn\w*|income|went)\b/i.test(text) || !/\d/.test(without))) {
    const rest = without.replace(/\b(?:between|from|during|in|for|on|over)\s*(?=[?.!]*\s*$|\s{2,})/gi, " ").replace(/\b20\d\d\b/g, " ").replace(/[?.!]+/g, " ").replace(/\s+/g, " ").trim();
    const what = /\b(?:earn\w*|income|salary)\b/i.test(rest) ? "earn" : "spend", thing = rest.match(/\b(?:on|for|at) (?:the |my |our )?([\p{L}][\p{L} '&-]*?)\s*$/iu)?.[1] || rest.match(/^(?:our |my |the )?([\p{L}]+(?: [\p{L}]+)?) (?:spending|costs?|expenses?)$/iu)?.[1] || (/\b(?:sum|show|how|what|which|did|tell|give|total)\b/i.test(rest) ? "" : rest.match(/^(?:our |my |the )?([\p{L}]+(?: [\p{L}]+)?)$/iu)?.[1]?.replace(/^(?:spen[dt]|spending|expenses?|costs?|income|earnings)$/i, "")) || "";
    // Only the days are put in words Daily knows, and everything else stays as it was said, so nothing is lost.
    if (mine || ours || (!thing && !/^(?:(?:the|total|all|overall|whole) )*(?:spen[dt]|spending|expenses?|costs?|income|earnings)?$/i.test(rest))) {
      const put = `${text.slice(0, at).replace(/\b(?:between|from|during|in|for|on|over)\s*$/i, "")} from ${dated(days.start)} to ${dated(days.end)} ${text.slice(at + days.said.length)}`.replace(/\s+/g, " ").replace(/ (?=[?.!]*$)/, "").trim();
      return { ...given, question: ours ? asMine(put) : mine ? put : `${put.replace(/[?.!]+$/, "")} in Daily`, note: mine && !ours ? "" : NOTE };
    }
    return { ...given, question: `how much did I ${what}${thing && !/^(?:total|all|the|overall|whole)$/i.test(thing) ? ` on ${thing}` : ""} from ${dated(days.start)} to ${dated(days.end)}?`, note: mine && !ours ? "" : NOTE };
  }
  // "Did spending go up in Ramadan": its own days beside as many days just before them.
  const rose = text.match(/^\W*(?:did|does|has|have) (?:(?:the|my|our|we|i) )?(.*?)\b(?:go(?:ne)? up|rise|risen|increase[d]?|jump(?:ed)?|(?:spend|spent) more)\b(.*?)\b(?:in|during|over)\b (?:the |this |last )?ramadan(?: (?:in )?(20\d\d))?\W*$/iu), fasted = rose && ramadanDays(rose[3] ? `${rose[3]}-12-31` : today);
  if (fasted) {
    const said = naming(`${rose[1]} ${rose[2]}`.replace(/\b(?:spend(?:ing)?|spent|expenses?|costs?|on|my|our|the|total|we|i)\b/gi, " ")), cats = said.length ? own.book.categories.filter((c) => holds(c.name, said)) : [];
    const back = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) - n * 86400000).toISOString().slice(0, 10), long = (Date.parse(fasted[1]) - Date.parse(fasted[0])) / 86400000 + 1;
    const spentIn = (start, end) => own.book.entries.filter((e) => e.type === "expense" && own.sums.hasCounted(e) && e.date >= start && e.date <= end && (!cats.length || cats.some((c) => c.id === e.category))).reduce((n, e) => n + own.sums.worth(e), 0);
    if ((!said.length || cats.length) && own.book.entries.some((e) => e.date < fasted[0])) {
      const [now, before] = [spentIn(...fasted), spentIn(back(fasted[0], long), back(fasted[0], 1))], gap = now - before, sum = (n) => money(own.sums.currency, n), what = cats.length ? `Your spending on ${cats.map((c) => c.name).join(" and ")}` : "Your spending";
      return done({ answer: `${gap > 0.005 ? `Yes. ${what} went up by **${sum(gap)}**` : gap < -0.005 ? `No. ${what} went down by **${sum(-gap)}**` : `No. ${what} did not go up: it was the same`} in Ramadan, beside the ${long} days before it:\n- **Ramadan, ${dated(fasted[0])} to ${dated(fasted[1])}:** ${sum(now)}\n- **${dated(back(fasted[0], long))} to ${dated(back(fasted[0], 1))}:** ${sum(before)}` });
    }
  }
  // "Spending over Ramadan", "food costs during Ramadan": said without anybody in it.
  const fast = !ours && !mine && text.match(/^(?:the |total )?(?:([\p{L}]+(?: [\p{L}]+)?) )?(?:spend(?:ing)?|spent|costs?|expenses?)(?: on ([\p{L} ]+?))? (?:over|during|in|for|this|last)(?: the| this| last)? ramadan(?: (?:in )?(20\d\d))?\W*$/iu);
  if (fast) { const thing = fast[2] || (/^(?:my|our|total|all)$/i.test(fast[1] || "") ? "" : fast[1]); return { ...given, question: `how much did I spend${thing ? ` on ${thing}` : ""} in Ramadan${fast[3] ? ` ${fast[3]}` : ""}?`, note: NOTE }; }
  if ((ours || (!mine && /\bramad/i.test(text))) && DAILY_KNOWS.some((x) => x.test(text)) && !/\b(?:compare|than|vs|versus|who)\b/i.test(text)) {
    return { ...given, question: asMine(ours ? text : text.replace(/\b(?:did|do)\b(?! (?:i|we))/i, "$& I")).replace(/\bwhat(?:'s| is)? the (most expensive|biggest|largest|priciest|dearest|costliest) (?:\w+ )?(?:thing|purchase|item|buy)(?: (?:that )?(?:i|me) (?:have )?(?:bought|got|purchased|paid for))?/i, "what was my biggest expense").replace(/^whats\b/i, "what's"), note: NOTE };
  }
  return given;
}

const SAID_IN = /\b(?:in|how many) (?:(?:british |uk )?(pounds|sterling|gbp|quid)|(?:indian )?(rupees|inr)|(euros?|eur)|(dirhams?|aed)|(riyals?|sar))\b(?! (?:accounts?|wallets?))/i;
/** "How many pounds more", "show it in rupees": Family adds up in dollars, so each such total has the money that was asked for beside it. */
export function inMoneyAsked(answer, { question, ledger, today }) {
  const said = SAID_IN.exec(question), code = said && ["GBP", "INR", "EUR", "AED", "SAR"][said.slice(1).findIndex(Boolean)], years = new Set(String(answer).replace(/```[\s\S]*?```/g, " ").match(/\b20\d\d\b/g) || []);
  // Another year has another rate, so figures of two years are left in dollars.
  if (!code || years.size > 1) return answer;
  const year = [...years][0] || today.slice(0, 4), kept = ledger?.years?.[year], rate = Number(code === "INR" ? kept?.summary?.fxRate : kept?.rates?.[code]);
  if (!(rate > 0)) return answer;
  return String(answer).split(/(```[\s\S]*?```)/).map((part, i) => (i % 2 ? part : part.replace(/(?<![(\w])\$(\d[\d,]*(?:\.\d+)?)(?!\*{0,2} ?\(|\))/g, (all, n) => `${all} (${moneyText(code, Number(n.replace(/,/g, "")) * rate)})`))).join("");
}

/** A list of figures starts by saying what it is of, whose, when and where: "In 2026:" alone could be anything. */
function headed(result) {
  const answer = result.answer.replace(/^(?:In (\*\*20\d\d\*\*)|((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\p{L}*(?: to \p{L}+)? 20\d\d))((?: in [\p{L} ]+)?(?: so far)?):\n([\s\S]*)$/u, (_all, year, months, rest, lines) => {
    const each = lines.split("\n").filter((l) => /^- /.test(l) && !/^- \*\*(?:Total|In [\p{L} ]+):/u.test(l)), all = (kind) => each.every((l) => kind.test(l));
    const what = all(/\bincome\b/i) ? "income" : all(/\binvest/i) ? "investments" : each.some((l) => /\b(?:income|invest\w*|savings)\b/i.test(l)) ? "figures" : "spending";
    return `Your family's ${what} in ${year || months}${rest}:\n${lines}`;
  }).replace(/^Top categories for /, "Your family's top spending categories for ");
  return answer === result.answer ? result : { ...result, answer };
}

/**
 * The last check on an answer. One in another language that was not understood never gets figures; a sentence that
 * reports a payment never gets a report; and a plain total is not given for a question that asked more than that.
 */
export function heldToTheQuestion(result, { question, tongue = "", ledger, daily = false, members = [], member = null } = {}) {
  if (!result?.answer || result.draft || result.pending) return result;
  // Worked out by a rule that read the whole question, so nothing of it can be missing.
  if (result.whole && !tongue) return headed(result);
  // "There is nothing in your Daily on that day", then only that Family can't say either: the first half is the answer.
  const [own, familys] = result.answer.split("\n\n**For your whole family**\n");
  if (/^(?:I'm not sure |Family keeps one total a month)/.test(familys || "")) return heldToTheQuestion({ ...result, answer: own }, { question, tongue, ledger, daily, members, member });
  // Read by the service into plain English, it was understood, and its answer stands.
  if (tongue && result.usedLlm) return result;
  if (tongue) return /\d|^I (?:can|only)|^I'm|^I am/.test(result.answer) ? { ...notCaught(tongue), local: true, usedLlm: false } : result;
  // "Here is the whole picture" is no answer to a question that was not understood.
  if (!result.usedLlm && /^I may not have understood/.test(result.answer)) { const { answer, choices } = honest(question, notCovered(inEnglish(question), result.answer, { means: MEANS }), ledger, daily && !/\b(?:we|our|us)\b/i.test(question)); return { answer, choices, local: true, usedLlm: false }; }
  // Every word that matters, for any answer with a figure. The service's own reading was checked in its own place.
  const lost = result.usedLlm || /^[^\n]*\?(?:\n|$)/.test(result.answer) || isOwnWording(question) || (!/\?\s*$/.test(question) && (tellsChange(question, recordSaid(question)) || /^(?:add|edit|delete)$/.test(parseWriteRequest(question)?.action))) ? "" : notCovered(inEnglish(question), result.answer, { means: MEANS });
  if (lost) { const { answer, choices } = honest(question, lost, ledger, daily && !/\b(?:we|our|us)\b/i.test(question)); return { answer, choices, local: true, usedLlm: false }; }
  if (result.choices?.length) return headed(result);
  if (onlyTold(question, result.answer)) return { answer: CHANGES, local: true, usedLlm: Boolean(result.usedLlm) };
  // "Groceries for Amina" is about one person, and Family's total is about everyone.
  const person = members.filter((m) => m.id !== member?.id).map((m) => String(m.name || "").split(" ")[0]).find((n) => n.length > 2 && new RegExp(`(?<!\\p{L})${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`, "iu").test(question) && !result.answer.toLowerCase().includes(n.toLowerCase()));
  const unused = notUsed(question, result.answer) || (person && notUsed("since we", result.answer) ? person : "");
  if (!unused) return headed(result);
  const { answer, choices } = honest(question, unused, ledger, daily && !/\b(?:we|our|us)\b/i.test(question));
  return { answer, choices, local: true, usedLlm: Boolean(result.usedLlm) };
}
