import { appAssistant, appOwnerSettings, withinAppOwner } from "../householdControls.js";
import {
  DEFAULT_ASSISTANT_POLICY,
  mergeAssistantPolicyPartial,
  publicAssistantStatus,
  sanitizeAssistantPolicy,
  siteLockdownBanner,
} from "./policy.js";
import { VIEWER_WRITE_MESSAGE, effectiveAssistantCaps, memberCanProposeLedgerWrites } from "./permissions.js";
import { household, sql } from "../db.js";
import { MONEY } from "../../src/countries.js";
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
import { answerFromLedger, inEnglish, yearsAsked } from "./ledgerAnswers.js";
import { chatCompletion, chatOrder } from "./chatLlm.js";
import { prepareOutboundLlmPayload } from "./llmPrivacy.js";
import { firstDiagramFence, hasDiagramFence } from "./diagramFence.js";
import {
  listPublicVoiceLocales,
  resolveVoiceLocaleId,
  voiceLocaleReplyInstruction,
} from "./voiceLocales.js";

export const ASSISTANT_POLICY_KEY = "assistant_policy";

const ASK_SUGGESTIONS = [
  "Summarise this year in plain language",
  "What are my top spending categories?",
  "How is my Daily this month?",
  "How much zakat is due?",
  "What is this year's exchange rate?",
  "Who has access to our family's money?",
];

const FOLLOW_UP_BY_TOPIC = {
  zakat: [
    "Break down zakatable wealth by asset type",
    "How does this year's zakat compare to last year?",
    "What cash and gold counts towards zakat?",
    "Remind me the 2.5% zakat rule in plain language",
  ],
  categories: [
    "Which home spent more this year?",
    "Show food spending in more detail",
    "Compare top categories to last year",
    "What was the biggest single expense?",
  ],
  fx: [
    "Convert $100 at this year's rate",
    "Is this year's exchange rate frozen?",
    "How does today's rate change our spending?",
    "Compare income and spending in each country",
  ],
  members: [
    "What can viewers see versus editors?",
    "How do I invite another household member?",
    "Who is the owner of this household?",
    "Summarise roles in one sentence",
  ],
  year: [
    "What are my top spending categories?",
    "How much zakat is due?",
    "How are savings looking vs income?",
    "Break that down by country",
  ],
  social: [
    "Summarise this year in plain language",
    "What are my top spending categories?",
    "How much zakat is due?",
    "What is this year's exchange rate?",
  ],
};

/** Follow-ups keyed to confirm-before-save write workflow stages. */
const FOLLOW_UP_BY_WRITE_STAGE = {
  write_help: [
    "Add a grocery expense of 500",
    "Add salary income of 2000",
    "What changes can you draft for me?",
    "Show this month's food spending first",
  ],
  awaiting_confirm: [
    "What will this draft change once I confirm?",
    "Show similar expenses this month",
    "Draft a different amount instead",
    "What else can you draft after I confirm?",
  ],
  applied: [
    "Add another grocery expense",
    "Show this month's spending after that change",
    "Show this year's spending now",
    "Draft an income transaction next",
  ],
  cancelled: [
    "Draft that expense again",
    "Add a different expense",
    "What write actions can you draft?",
    "Show my top spending categories",
  ],
};

const FOLLOW_UP_BY_DRAFT_ACTION = {
  txn_add: {
    awaiting_confirm: [
      "What will this draft change once I confirm?",
      "Show similar expenses this month",
      "Draft the same expense with a different amount",
      "What else can you draft after I confirm?",
    ],
    applied: [
      "Add another similar expense",
      "Show this month's spending after that change",
      "Summarise that category now",
      "Draft an income transaction next",
    ],
    cancelled: [
      "Draft that expense again",
      "Add a different expense instead",
      "Show food spending this month",
      "What write actions can you draft?",
    ],
  },
  txn_edit: {
    awaiting_confirm: [
      "What fields will this edit change?",
      "Show the original transaction details",
      "Draft a different edit instead",
      "What else can you draft after I confirm?",
    ],
    applied: [
      "Edit another transaction",
      "Show this month's spending after that change",
      "Summarise that category now",
      "Add a related expense next",
    ],
    cancelled: [
      "Try that edit again",
      "Show recent expenses I can edit",
      "Add a new expense instead",
      "What write actions can you draft?",
    ],
  },
  txn_delete: {
    awaiting_confirm: [
      "What will be deleted once I confirm?",
      "Show similar expenses before I delete",
      "Cancel — keep that transaction",
      "What else can you draft after I confirm?",
    ],
    applied: [
      "Show this month's spending after that deletion",
      "Add a replacement expense",
      "Summarise that category now",
      "What else can you draft for me?",
    ],
    cancelled: [
      "Leave that transaction alone",
      "Show recent expenses",
      "Edit that transaction instead",
      "What write actions can you draft?",
    ],
  },
};

function normalizeSuggestText(s) {
  return String(s || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function pickFollowUps(pool, { exclude = [], limit = 4 } = {}) {
  const blocked = new Set(exclude.map(normalizeSuggestText).filter(Boolean));
  const out = [];
  for (const item of pool) {
    const key = normalizeSuggestText(item);
    if (!key || blocked.has(key)) continue;
    blocked.add(key);
    out.push(String(item).trim());
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Opening chips when the chat is empty / status bootstrap.
 * @param {unknown} policy
 */
export function assistantAskSuggestions(policy) {
  const clean = sanitizeAssistantPolicy(policy);
  if (!clean.chatShowSuggestions || !clean.enableAssistant) return [];
  return [...ASK_SUGGESTIONS].slice(0, 5);
}

/**
 * @param {unknown} stage
 * @returns {"write_help" | "awaiting_confirm" | "applied" | "cancelled" | ""}
 */
function normalizeWriteStage(stage) {
  const key = String(stage || "")
    .trim()
    .toLowerCase();
  if (key === "write_help" || key === "awaiting_confirm" || key === "applied" || key === "cancelled") {
    return key;
  }
  return "";
}

/**
 * Infer write workflow stage when the caller does not pass one explicitly.
 * @param {{
 *   message?: string,
 *   answer?: string,
 *   hasDraft?: boolean,
 * }} params
 */
function inferWriteStage({ message = "", answer = "", hasDraft = false } = {}) {
  if (hasDraft) return "awaiting_confirm";
  const ans = String(answer || "").toLowerCase();
  if (/\b(change applied|saved to the ledger|saved to family|draft confirmed|applied\.)\b/.test(ans)) {
    return "applied";
  }
  if (/\b(draft cancelled|cancelled the draft|discarded the draft)\b/.test(ans)) {
    return "cancelled";
  }
  const msg = String(message || "").toLowerCase();
  const text = `${msg}\n${ans}`;
  if (
    /\b(add expense|add income|draft|confirm to save|edit (the )?transaction|delete (the )?expense)\b/.test(
      text
    )
  ) {
    return "write_help";
  }
  return "";
}

/**
 * @param {string} draftAction
 * @param {"write_help" | "awaiting_confirm" | "applied" | "cancelled"} stage
 */
function writeFollowUpPool(draftAction, stage) {
  const action = String(draftAction || "").trim();
  const byAction = FOLLOW_UP_BY_DRAFT_ACTION[action];
  if (byAction && stage !== "write_help" && byAction[stage]) {
    return byAction[stage];
  }
  return FOLLOW_UP_BY_WRITE_STAGE[stage] || FOLLOW_UP_BY_WRITE_STAGE.write_help;
}

/**
 * 3–4 follow-up chips tied to the latest question and write workflow stage.
 * @param {{
 *   message?: string,
 *   answer?: string,
 *   policy?: unknown,
 *   hasDraft?: boolean,
 *   writeStage?: "write_help" | "awaiting_confirm" | "applied" | "cancelled" | "",
 *   draftAction?: string,
 * }} [params]
 */
export function assistantFollowUpSuggestions({
  message = "",
  answer = "",
  policy,
  hasDraft = false,
  writeStage = "",
  draftAction = "",
} = {}) {
  const clean = sanitizeAssistantPolicy(policy);
  if (!clean.chatShowSuggestions || !clean.enableAssistant) return [];

  const text = `${message}\n${answer}`.toLowerCase();
  const stage =
    normalizeWriteStage(writeStage) || inferWriteStage({ message, answer, hasDraft });

  /** @type {string[]} */
  let pool = FOLLOW_UP_BY_TOPIC.year;

  if (stage) {
    pool = writeFollowUpPool(draftAction, stage);
  } else if (/\bzakat\b/.test(text)) {
    pool = FOLLOW_UP_BY_TOPIC.zakat;
  } else if (/\b(?:fx|exchange|usd→inr|rate)\b/.test(text)) {
    pool = FOLLOW_UP_BY_TOPIC.fx;
  } else if (/member|access|role|who can|permission/.test(text)) {
    pool = FOLLOW_UP_BY_TOPIC.members;
  } else if (/categor|spend|expense|breakdown|top/.test(text)) {
    pool = FOLLOW_UP_BY_TOPIC.categories;
  } else if (
    /^(hi|hello|hey|thanks|thank you|bye|goodbye)\b/.test(String(message || "").trim().toLowerCase()) ||
    /happy to help|ask anytime|take care/.test(String(answer || "").toLowerCase())
  ) {
    pool = FOLLOW_UP_BY_TOPIC.social;
  } else if (/year|summar|income|saving|invest|snapshot|net\b/.test(text)) {
    pool = FOLLOW_UP_BY_TOPIC.year;
  }

  // One category's total has transactions behind it, and "yes" is not needed to see them.
  const behind = !stage && /\b(?:spen[dt]|spending|expenses?|paid|pay|cost)\b/i.test(message) && !/\b(?:each|every) /i.test(answer) && !/ in your Daily:/.test(answer) && /\b(?:on|for)\s+(?!(?:this|last|the (?:year|month)|20)\b)\p{L}/iu.test(message);
  if (behind) pool = ["Show each transaction", ...pool];
  const followUps = pickFollowUps([...pool, ...ASK_SUGGESTIONS], {
    exclude: [message],
    limit: 4,
  });
  return followUps.length ? followUps : [...ASK_SUGGESTIONS].slice(0, 4);
}

export async function loadStoredAssistantPolicy() {
  const rows = await sql(
    `select value from household_settings where household_id = $2 and key = $1 limit 1`,
    [ASSISTANT_POLICY_KEY, household()]
  );
  const raw = rows[0]?.value;
  const own = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  // What the App owner allows comes on top, and the household cannot change it.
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
  const clean = sanitizeAssistantPolicy(policy);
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
function isSocialChitchat(message) {
  const raw = String(message || "").trim().toLowerCase();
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

function looksLikeWriteRequest(message) {
  const text = String(message || "").toLowerCase();
  if (ASKS_ABOUT.test(text)) return false;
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
    const rows = years.map((y) => ledgerFxStatus(ledger, y));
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

function groundedAnswerFromMessage(message, { ledger, members, yearId, canWrite = true } = {}) {
  const text = String(message || "").toLowerCase();
  const availableYears = listLedgerYearIds(ledger);
  const namedYears = yearsAsked(message, ledger);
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
    resolvedYearId = meantYearId(ledger, yearId);
  }
  if (extraNote) {
    const single = groundedAnswerFromMessage(
      String(message).replace(/\b20\d{2}\b/g, " ").concat(` ${askedYear}`),
      { ledger, members, yearId: askedYear, canWrite }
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

  if (/member|access|role|who can|permission/.test(text)) {
    const roles = ledgerMemberRoles(members);
    if (!roles.length) {
      return "I could not load the list of people in this household. Ask the Owner if you need to know who has access.";
    }
    const lines = roles.map((m) => `- **${m.name || m.id}:** ${roleWord(m.role)}`);
    return `Household access:\n${lines.join("\n")}`;
  }

  if (/fx|exchange|inr|usd|rate/.test(text)) {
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

  if (/categor|spend|expense|breakdown|top/.test(text) && !/\bincome\b|\bvs\.?\b|\bversus\b/.test(text)) {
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
 * @param {{
 *   message: string,
 *   locale?: string,
 *   ledger: Record<string, unknown>,
 *   members?: Array<Record<string, unknown>>,
 *   policy: unknown,
 *   grok?: ((args: { grounded: string, locale: string, model: string, replyInstruction: string }) => Promise<string>) | null,
 *   grokApiKey?: string,
 *   llmQuotaAvailable?: boolean,
 * }} params
 */
export async function answerAssistantQuestion({
  message,
  locale = "en-US",
  ledger,
  members = [],
  member = null,
  policy,
  grok = undefined,
  grokApiKey,
  llmQuotaAvailable = true,
  today,
} = {}) {
  const clean = sanitizeAssistantPolicy(policy);
  const canWrite = memberCanProposeLedgerWrites(member || { role: "viewer" }, clean);
  const yearId = meantYearId(ledger, extractYearIdFromMessage(message) || undefined, today);
  const asked = inEnglish(message);
  const direct =
    isSocialChitchat(message) || (!canWrite && looksLikeWriteRequest(message) && !/^\W*(?:how|can i|can we|may i|could i)\b[^\d]*$/i.test(message))
      ? null
      : answerFromLedger(message, {
          ledger, members, member, canWrite, today,
          caps: effectiveAssistantCaps(member || { role: "viewer" }, clean),
        });
  // Names of entries and people, and fixed wording, never leave the server.
  if (direct?.local) return { answer: direct.answer, usedLlm: false, local: true, ...(direct.speak ? { speak: direct.speak } : {}), ...(direct.choices ? { choices: direct.choices } : {}) };
  const grounded =
    direct?.answer || groundedAnswerFromMessage(asked, { ledger, members, yearId, canWrite });
  const local = Boolean(direct?.named);
  const localeId = resolveAssistantVoiceLocale(locale, clean);
  const replyInstruction = voiceLocaleReplyInstruction(localeId);
  const availableYears = listLedgerYearIds(ledger);
  const yearsHint = availableYears.length
    ? `Years with figures: ${availableYears.join(", ")}.`
    : "No years are loaded yet.";

  const wantLlm =
    clean.enableChatLlm &&
    chatOrder(clean, grokApiKey).length > 0;

  if (!wantLlm || llmQuotaAvailable === false) {
    return { answer: grounded, usedLlm: false, local };
  }

  // Social replies are already local — do not ship household context out.
  if (isSocialChitchat(message)) {
    return { answer: grounded, usedLlm: false };
  }

  const roleHint = canWrite
    ? "You may help draft confirm-gated ledger changes when asked."
    : "This member is read-only. Never offer to add, edit, delete, or draft ledger changes; tell them to ask an owner or editor.";

  const outbound = prepareOutboundLlmPayload({
    userMessage: message,
    grounded,
    names: ledgerMemberRoles(members).map((m) => m.name),
  });

  const enrich =
    typeof grok === "function"
      ? grok
      : async ({ grounded: base, userMessage: userMsg, replyInstruction: instruction }) =>
          chatCompletion({
            policy: clean,
            grokApiKey,
            messages: [
              {
                role: "system",
                content: `You are the assistant for a family's money app called Barakah. Call each item a "transaction", say "fixed cost" (not fixed expense), "exchange rate" (not FX) and call the main page "Family" (never "the ledger"). For money questions, use only facts from the user context and answer for the year they asked about. Do not invent numbers. Amounts appear as placeholders like ⟦L1⟧ and household members as ⟦P1⟧ — keep those tokens exactly so values and names can be restored locally. Never ask for or echo emails, phone numbers, or secrets. ${yearsHint} ${roleHint} Format for a small chat bubble: keep replies short and scannable; prefer 3–6 bullet lines with **bold** labels (Markdown **bold** and - or • bullets); lead with one short sentence only when needed; avoid long paragraphs and tables. End with the facts: never end with a question or an offer to do more, because the app shows its own next steps. When the user asks for charts/diagrams or a breakdown helps, include one fenced \`\`\`mermaid pie, xychart-beta or flowchart. When several years are in the context, cover every one of them — never answer only the first year. For pie values use ONLY the ⟦Ln⟧ placeholders or plain digits — never $, ₹, commas, or words in the numeric slot. Keep the \`\`\`mermaid language tag. If the context already has a mermaid chart, copy it unchanged with every row, including "Everything else". Keep emails and URLs literal when present as placeholders. Inline \`code\` is fine for ids. ${instruction}`,
              },
              {
                role: "user",
                content: `User message: ${String(userMsg || "").trim()}\n\nGrounded reply context (PII redacted; amounts cloaked):\n${base}`,
              },
            ],
          });

  try {
    const polished = await enrich({
      grounded: outbound.grounded,
      userMessage: outbound.userMessage,
      locale: localeId,
      model: clean.chatLlmModel,
      replyInstruction,
    });
    const restored = outbound.restore(polished || "");
    // If the model dropped amount placeholders, keep the local grounded answer.
    let answer = restored || grounded;
    const groundedFence = firstDiagramFence(grounded);
    if (groundedFence && !hasDiagramFence(answer)) {
      answer = `${String(answer || "").trim()}\n\n${groundedFence}`;
    }
    return { answer, usedLlm: true, local };
  } catch {
    return { answer: grounded, usedLlm: false, local };
  }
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
  };
}