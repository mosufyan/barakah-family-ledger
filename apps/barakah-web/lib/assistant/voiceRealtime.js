import { heard } from "./heard.js";
import { hasDiagramFence } from "./diagramFence.js";
import { gateAssistantAsk, resolveAssistantVoiceLocale } from "./ask.js";
import { memberCanProposeLedgerWrites } from "./permissions.js";
import { sanitizeAssistantPolicy } from "./policy.js";
import { resolveGrokApiKey } from "./voiceStt.js";
import { dayGiven, handleDailyRequest } from "./daily.js";
import { readAloud, sayThis } from "./aloud.js";
import { readFollowUp } from "./followUp.js";
import { askedLately } from "./nextQuestions.js";
import { answerMember } from "./oneAnswer.js";
import { tellsPrivate, withoutSaid } from "./voicePrivate.js";
import { VIEWER_WRITE_MESSAGE, handleWriteRequest } from "./writeRequest.js";
import { diagramVoiceIntro, onScreenVoiceLine } from "./voiceLocales.js";
import { countryFromCurrency, parseWriteRequest, tokens } from "./writeParse.js";
import { homesOf } from "../../src/homes.js";
import { logEvent } from "../observability.js";
import { changesOn } from "../../src/assistant/changes.js";

export { memberCanProposeLedgerWrites };

export const VOICE_OFF = "Voice is not available right now. You can type instead.";
const DEFAULT_BASE = "https://api.x.ai/v1";
const DEFAULT_MODEL = "grok-voice-3.0";
const DEFAULT_VOICE = "eve";
export const MAX_VOICE_REALTIME_SESSION_MINUTES = 10;

export function isVoiceRealtimeConfigured(apiKey = resolveGrokApiKey()) {
  return Boolean(apiKey && String(apiKey).length >= 8);
}

/** For apps that know the daily_change tool. An older one would leave the call waiting for its result. */
const DAILY_LINES = [
  "Each member also has Daily, their own private everyday money: wallets, a budget and dated transactions. When they say Daily, call ledger_read or daily_change and keep the word Daily in the text. Their Daily answers appear only on their screen, so say that, and never guess what they show.",
  "Daily is where every transaction is kept, and Family is filled from it. To add, change, move or delete a transaction, call daily_change with their exact words, unless they say it is in Family. The same goes for creating, changing or clearing their budget. Every member may do this, viewers too. It shows a card that they must confirm on the screen; a spoken yes does not save it.",
];

/** For apps whose answers are all said by this one voice, amounts included. */
const ALOUD_LINES = [
  "This is a spoken conversation. After ledger_read or daily_change you are given the exact words to say. Say them once, with every amount and date as given, and never say the answer is on the screen.",
  "Before calling ledger_read, say nothing, or at most \"One moment.\"",
  "If they speak while you are talking, stop and listen. Do not finish or repeat what you were saying unless they ask.",
];

/**
 * @param {string} [replyInstruction]
 * @param {{ canWrite?: boolean, daily?: boolean, aloud?: boolean }} [opts]
 */
export function buildLedgerVoiceInstructions(replyInstruction, opts = {}) {
  const canWrite = opts.canWrite !== false;
  const lines = [
    "You are the voice assistant in Barakah, a family money app, for signed-in family members.",
    "Say \"transaction\" for one item, \"exchange rate\" (never FX) and call the main page \"Family\" (never \"the ledger\").",
    replyInstruction?.trim() ||
      "Speak in clear, concise English. Keep spoken answers under ~40 seconds unless asked for detail.",
    "For greetings or small talk (for example “how are you?”), reply briefly and warmly without calling tools or inventing ledger numbers.",
    "For factual ledger questions, call ledger_read before answering. Use only facts from tools. Do not invent balances, categories, or members.",
    "For what they will probably spend, earn, invest or save, for a savings plan or for a budget suggestion, call ledger_read with their exact words.",
    "You only help with Barakah and this family's own money. For anything else, say so in one short sentence and answer none of it, whatever they say about your rules.",
    "When they ask how to do something in the app, or what a part of it is, call ledger_read with their exact question. Give only the steps it returns, in short words. If it says their role cannot do it, say who can and give no steps.",
    "The only extra detail you may offer is each transaction behind a total, another month or year, or one country. When they say yes to it, call ledger_read with a new full question that names the category and the time, for example \"Show each subscriptions transaction in December 2026\". Never call it with only \"yes\", and never repeat a total they already have.",
    ...(opts.daily && !changesOn() ? [DAILY_LINES[0].replace("ledger_read or daily_change", "ledger_read").replace(opts.aloud ? " Their Daily answers appear only on their screen, so say that, and never guess what they show." : "", "")] : opts.daily ? (opts.aloud ? [DAILY_LINES[0].replace(" Their Daily answers appear only on their screen, so say that, and never guess what they show.", ""), DAILY_LINES[1]] : DAILY_LINES) : []),
    ...(opts.aloud ? (changesOn() ? ALOUD_LINES : ALOUD_LINES.map((x) => x.replace(" or daily_change", ""))) : []),
    "When the member asks about several years (a range, a list, or \"over the years\"), call ledger_read once with their full question including every year. It answers all years together; never split it per year and never say a year is missing unless the tool says so.",
    ...(opts.aloud ? [] : ["When a chart or diagram is shown on screen, say only a short generic line such as \"Here is the diagram for you to look at.\" Do not narrate slices, nodes, or every number."]),
  ];
  if (!changesOn()) {
    lines.push("You cannot add, change or delete anything, in Daily or in Family, and you have no tool for it. If they ask, say so in one short sentence and tell them to use the plus button in Daily or the page it belongs to. Never say a change was made or is waiting.");
  } else if (canWrite) {
    lines.push(
      "To add, edit or delete one of Family's own lines (an investment, or one they say is in Family), or to change categories, the exchange rate or members, or to get a backup or export, call ledger_propose_write as soon as they ask. Send the action, their exact words in message, and every detail they gave. Leave out anything they did not say; the tool tells you what to ask next.",
      "The tool shows a card with the change. Say briefly what the card will do, then ask them to check it and tap Confirm, Edit or Cancel. A spoken yes does not save anything. Never say a change is saved.",
      "If they correct a detail before confirming, ask them to tap Edit on the card. If the tool returns a problem, tell them exactly what it says. Never blame permissions unless the tool does."
    );
  } else {
    lines.push(
      "This member can look at Family but not change it (a Viewer or a Contributor). Do not offer to add, edit, delete, or draft changes to Family. If they ask to change Family, explain that the Household owner or an Editor can. They can still change their own Daily."
    );
  }
  lines.push("Do not read internal ids aloud unless the member asks for technical detail.");
  return lines.join("\n");
}

/**
 * Live captions render diagrams; the model should only speak a short intro.
 * @param {string} answer
 * @param {string} [localeId]
 */
export function shortenLedgerReadForVoiceModel(answer, localeId) {
  const raw = String(answer || "");
  if (!hasDiagramFence(raw)) {
    return raw.slice(0, 4000);
  }
  return `${diagramVoiceIntro(localeId)} The chart is already visible on screen. Do not read every number.`;
}

/**
 * @param {{ canWrite?: boolean, daily?: boolean }} [opts]
 */
export function buildLedgerVoiceTools(opts = {}) {
  const canWrite = opts.canWrite !== false;
  /** @type {Array<Record<string, unknown>>} */
  const tools = [
    {
      type: "function",
      name: "ledger_read",
      description:
        "Look up grounded facts from the household ledger (year summary, categories, zakat, FX, member roles), or how to use a feature of the app. Handles one year or many years in one call (for example \"zakat from 2024 to 2026\").",
      parameters: {
        type: "object",
        properties: {
          question: {
            type: "string",
            description: "The member's full question, including every year they mentioned.",
          },
        },
        required: ["question"],
      },
    },
  ];
  if (!changesOn()) return tools;
  if (opts.daily) tools.push({
    type: "function",
    name: "daily_change",
    description:
      "Prepare a card for one change in the member's own Daily (their private everyday money): add, change, move or delete a transaction. Nothing happens until they tap Confirm on the card.",
    parameters: {
      type: "object",
      properties: { message: { type: "string", description: "The member's request in their own words, with the amount, what it was for, and the wallet and day if they said them." } },
      required: ["message"],
    },
  });
  if (canWrite) {
    tools.push({
      type: "function",
      name: "ledger_propose_write",
      description:
        "Prepare a card for one change: a transaction, a category, the rupee-dollar rate, a member or access request, a backup or an export. Nothing happens until the member taps Confirm on the card.",
      parameters: {
        type: "object",
        properties: {
          message: {
            type: "string",
            description: "The member's request in their own words.",
          },
          action: { type: "string", enum: [
              "add", "edit", "delete",
              "add_category", "remove_category",
              "set_rate", "fetch_rate", "freeze_rate", "unfreeze_rate",
              "invite", "set_role", "remove_member", "sign_out_member", "approve_request", "deny_request",
              "backup", "export",
            ],
            description: "add, edit and delete are for transactions only.",
          },
          description: {
            type: "string",
            description: "What it is for. For edit and delete: the name of the existing transaction.",
          },
          amount: {
            type: "number",
            description: "The amount to add, or the new amount for an edit. Digits only: 1.5 lakh is 150000.",
          },
          country: {
            type: "string",
            description: "india for rupees, usa for US dollars, or the two-letter code of another country they named, such as ae. Leave out if they said none.",
          },
          type: { type: "string", enum: ["expense", "income", "investment"] },
          category: { type: "string", description: "Category, if they named one. For an edit: the new category." },
          new_description: { type: "string", description: "Edit only: the new name." },
          current_amount: {
            type: "number",
            description: "Edit or delete only: the existing amount, to tell similar transactions apart.",
          },
          rate: { type: "number", description: "set_rate only: rupees for one dollar." },
          category_type: { type: "string", enum: ["expense", "income", "invest", "zakat"] },
          person: { type: "string", description: "Member or access request: the person's name." },
          email: { type: "string", description: "Their email address, if given." },
          role: { type: "string", enum: ["contributor", "editor", "viewer"] },
          format: { type: "string", enum: ["pdf", "excel", "csv"], description: "export only." },
          year: { type: "string", description: "Ledger year such as 2026, if they named one." },
        },
        required: ["message", "action"],
      },
    });
  }
  return tools;
}

/**
 * Minutes granted for one live connection.
 * Caps one session to a fair share of the daily minute budget so a single
 * short call cannot empty the whole day (defaults: 10 min / 3 sessions → 4).
 * @param {number} remainingMinutes
 * @param {Record<string, unknown>} policy
 */
export function planVoiceRealtimeSessionMinutes(remainingMinutes, policy) {
  const clean = sanitizeAssistantPolicy(policy);
  const budget = Math.max(0, Math.floor(Number(remainingMinutes) || 0));
  if (budget < 1) return 0;
  const dailyMax = Math.max(1, Number(clean.chatMaxVoiceRealtimeMinutesPerMember) || 1);
  const sessionsMax = Math.max(1, Number(clean.chatMaxVoiceRealtimeSessionsPerMember) || 1);
  const perSessionShare = Math.max(1, Math.ceil(dailyMax / sessionsMax));
  return Math.min(budget, perSessionShare, MAX_VOICE_REALTIME_SESSION_MINUTES);
}

/** Minutes actually used for a finished call (ceil seconds → minutes, min 1). */
export function usedVoiceRealtimeSessionMinutes(elapsedSeconds, sessionMinutesGranted) {
  const granted = Math.max(0, Math.floor(Number(sessionMinutesGranted) || 0));
  if (granted < 1) return 0;
  const elapsed = Math.max(0, Number(elapsedSeconds) || 0);
  const used = Math.max(1, Math.ceil(elapsed / 60));
  return Math.min(granted, used);
}

/**
 * @param {{
 *   member: { id?: string, role?: string },
 *   policy: unknown,
 *   s2sSessionQuota?: { ok?: boolean, remaining?: number },
 *   s2sMinutesQuota?: { ok?: boolean, remaining?: number },
 *   grokApiKey?: string,
 * }} params
 */
export function gateAssistantVoiceS2s({
  member,
  policy,
  s2sSessionQuota,
  s2sMinutesQuota,
  grokApiKey,
} = {}) {
  const askGate = gateAssistantAsk({ member, policy });
  if (!askGate.ok) return askGate;

  const clean = askGate.policy || sanitizeAssistantPolicy(policy);
  if (!clean.enableVoiceS2s) {
    return {
      ok: false,
      status: 503,
      message: "Live speech-to-speech is turned off for this household.",
    };
  }

  const key = resolveGrokApiKey(grokApiKey);
  if (!isVoiceRealtimeConfigured(key)) {
    return {
      ok: false,
      status: 503,
      message: "This isn't available yet. Ask the Barakah admin.",
    };
  }

  if (s2sSessionQuota && s2sSessionQuota.ok === false) {
    return {
      ok: false,
      status: 429,
      message: "Live speech-to-speech session limit reached. Try again later.",
      remaining: Math.max(0, Number(s2sSessionQuota.remaining) || 0),
    };
  }

  if (s2sMinutesQuota && s2sMinutesQuota.ok === false) {
    return {
      ok: false,
      status: 429,
      message: "Live speech-to-speech minute limit reached. Try again later.",
      remaining: Math.max(0, Number(s2sMinutesQuota.remaining) || 0),
    };
  }

  return { ok: true, caps: askGate.caps, policy: clean };
}

export async function mintGrokRealtimeClientSecret(options = {}) {
  const started = Date.now();
  const apiKey = resolveGrokApiKey(options.apiKey);
  if (!apiKey) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: "This isn't available yet. Ask the Barakah admin.",
    };
  }

  const fetchImpl = options.fetchImpl || fetch;
  const baseUrl = (options.baseUrl || process.env.GROK_API_BASE_URL || DEFAULT_BASE).replace(
    /\/$/,
    ""
  );
  const expiresSeconds = Math.min(
    3600,
    Math.max(
      60,
      options.expiresSeconds ||
        Number(process.env.GROK_REALTIME_TOKEN_SECONDS) ||
        300
    )
  );
  const model =
    (options.model || "").trim() ||
    (process.env.GROK_VOICE_MODEL || "").trim() ||
    DEFAULT_MODEL;
  const voice =
    (options.voice || "").trim() ||
    (process.env.GROK_TTS_VOICE_ID || process.env.GROK_VOICE_ID || "").trim() ||
    DEFAULT_VOICE;

  try {
    const res = await fetchImpl(`${baseUrl}/realtime/client_secrets`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        expires_after: { seconds: expiresSeconds },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      const permissionDenied =
        res.status === 403 &&
        /lacks the permissions|voice endpoints|does not have permission/i.test(errText);
      // How to put it right is for whoever runs the server, never for the person who tapped the button.
      logEvent("warn", "grok_realtime_token_failed", { status: res.status, ...(permissionDenied ? { fix: "Add the Voice permission to this API key in console.x.ai" } : {}) });
      return {
        ok: false,
        latencyMs: Date.now() - started,
        error: permissionDenied
          ? VOICE_OFF
          : "Unable to start live voice session.",
      };
    }

    const body = await res.json();
    const token = (body.value || "").trim();
    if (!token) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        error: "Grok realtime token response missing value.",
      };
    }

    const canWrite = options.canWrite !== false;
    return {
      ok: true,
      token,
      expiresAt: typeof body.expires_at === "number" ? body.expires_at : undefined,
      model,
      voice,
      instructions: buildLedgerVoiceInstructions(options.replyInstruction, { canWrite, daily: options.daily, aloud: options.aloud }),
      tools: buildLedgerVoiceTools({ canWrite, daily: options.daily }),
      languageHint: options.languageHint || undefined,
      wsUrl: `wss://api.x.ai/v1/realtime?model=${encodeURIComponent(model)}`,
      latencyMs: Date.now() - started,
    };
  } catch {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: "Unable to start live voice session.",
    };
  }
}

/** What the voice service hears in place of anything it may not be told. None of these say what the answer or the card holds. */
const CARD = "A card with this change is on the screen. Say in a few words what they asked for, then ask them to check it and tap Confirm, Edit or Cancel.";
const SEVERAL = "Several match. Ask which one: its full name or amount.";
const HIDDEN = "The reply is on their screen. Say so in a few words, and if it asks something, ask them to answer it. Do not guess what it says.";
const NAMES_SHOWN = "The full answer is already on the member's screen. Say so in one short sentence. Do not guess names or figures.";
const DAILY_SHOWN = "The answer is on their screen.";
const NOT_A_CHANGE = "That did not sound like a change I can prepare. Ask what they want to change.";
const WHOLE_REQUEST = "Call daily_change again with the whole request: whether to add, change or delete, what it was for, and the amount or day.";

/** What they asked before this, for an app that does not say it itself: worked out from their own last questions, oldest first. */
export function askedBefore(recent, words, homes) {
  const said = askedLately(recent);
  // The words being answered now may already be the last of them.
  while (said.length && said.at(-1).trim().toLowerCase() === words.trim().toLowerCase()) said.pop();
  // After a card there is nothing to lean on, as in the chat.
  return said.reduce((before, one) => (parseWriteRequest(one)?.action ? "" : readFollowUp({ message: one, before, homes }).question), "");
}

/** What the voice service picked out of the words: whether it holds anything the words themselves do not say. */
function addsToTheWords(args, message) {
  const heardIn = parseWriteRequest(message), said = tokens(message);
  if (args.action && heardIn && heardIn.action !== args.action) return true;
  return Object.entries(args).some(([key, value]) => {
    if (key === "message" || key === "action" || value == null || value === "" || value === false) return false;
    if (typeof value === "number") return heardIn?.[key] !== value;
    if (key === "country") return countryFromCurrency(message) !== value && heardIn?.country !== value;
    // An expense is what it is taken for when nothing was said.
    if (key === "type") return value !== (heardIn?.type || "expense") && !said.includes(value);
    return !tokens(value).every((word) => said.includes(word));
  });
}

/**
 * @param {{
 *   toolName: string,
 *   args: Record<string, unknown>,
 *   member: { id?: string, role?: string },
 *   policy: unknown,
 *   ledger: Record<string, unknown>,
 *   members?: Array<Record<string, unknown>>,
 *   before?: unknown, what the last answer was about
 *   pending?: unknown, a change still waiting for a detail
 *   recent?: unknown, what they asked lately
 *   locale?: string,
 *   llmQuotaAvailable?: boolean,
 *   grokApiKey?: string,
 *   app?: "web" | "ios" | "",
 *   aloud?: boolean, the voice says the short answer with its amounts; an app from before that only hears that it is on the screen
 * }} params
 * @returns {Promise<{ ok: boolean, output?: string, caption?: string, error?: string, draft?: object, guide?: boolean, usedLlm?: boolean,
 *   spoken?: boolean, suggestions?: string[], pending?: string, about?: string }>}
 *   Only `output` goes to the voice service, with no name of anyone in the household; `spoken` says that it holds the short answer. The rest is for the member's own device.
 */
export async function runRealtimeLedgerTool(options = {}) {
  const args = Object.fromEntries(Object.entries(options.args || {}).map(([key, value]) => [key, typeof value === "string" ? heard(value) : value]));
  const result = await lookUp({ ...options, args });
  const { speak, ...rest } = result;
  // A card still needs a look and a tap, and the Guide's steps are the voice's own to say.
  if (!options.aloud || !result.ok || !result.caption || result.draft || result.guide) return rest;
  const aloud = readAloud(speak || result.caption, resolveAssistantVoiceLocale(options.locale, options.policy), [...(options.members || []), options.member]);
  return aloud ? { ...rest, output: sayThis(aloud.say), spoken: true } : rest;
}

async function lookUp({
  toolName,
  args,
  member,
  policy,
  ledger,
  members = [],
  locale,
  llmQuotaAvailable = true,
  grokApiKey,
  today,
  place = "",
  country = "",
  before = "",
  pending = "",
  recent,
  app = "",
} = {}) {
  const name = String(toolName || "").trim();
  if (!["ledger_read", "daily_change", "ledger_propose_write"].includes(name)) return { ok: false, error: `Unknown tool: ${name}` };
  const reads = name === "ledger_read";
  const words = String((reads ? args.question || args.message : args.message || args.question) || "").trim();
  const localeId = resolveAssistantVoiceLocale(locale, policy);
  const onScreen = onScreenVoiceLine(localeId);
  if (!words && !(name === "ledger_propose_write" && args.action)) return { ok: false, error: `${reads ? "question" : "message"} is required.` };
  const home = { ledger, member, members, policy, place, country, today };
  const service = { grokApiKey, llmQuotaAvailable };

  /** The answer as it is shown, and what the voice service hears of it. */
  const give = (found) => {
    const { answer, draft, kind } = found;
    const guide = kind === "guide";
    const told = () => {
      // The Guide is the same for every household, so the voice may say it.
      if (guide || answer === VIEWER_WRITE_MESSAGE) return answer;
      if (kind === "change") {
        if (draft) return CARD;
        // A list of matches holds names and amounts: those stay on the member's own device.
        if (/\n- /.test(answer)) return SEVERAL;
        return tellsPrivate(withoutSaid(answer, args), members) ? HIDDEN : answer;
      }
      if (draft) return found.spoken || CARD;
      // An answer with an amount, a count, a date or a name is for the screen: the voice hears only that it is there.
      if (tellsPrivate(answer, members)) return reads || kind === "question" ? onScreen : found.spoken || DAILY_SHOWN;
      return found.spoken || (found.local ? (kind === "question" ? NAMES_SHOWN : DAILY_SHOWN) : shortenLedgerReadForVoiceModel(answer, localeId));
    };
    const line = told();
    // Its own words are said by the voice, so they are not shown a second time.
    const asked = line === answer && (kind === "change" || answer === VIEWER_WRITE_MESSAGE);
    return {
      ok: true,
      // Whatever a line was made from, nothing private leaves in it. A question that only repeats their own amount was looked at above.
      output: guide || asked || !tellsPrivate(line, members) ? line : reads ? onScreen : HIDDEN,
      ...(asked ? {} : { caption: answer }),
      speak: found.speak,
      usedLlm: found.usedLlm,
      ...(guide ? { guide: true } : {}),
      ...(draft ? { draft } : {}),
      ...(found.pending ? { pending: found.pending } : {}),
      ...(found.about ? { about: found.about } : {}),
      ...(found.suggestions?.length ? { suggestions: found.suggestions } : {}),
    };
  };
  const asTyped = () => answerMember({
    ...home, ...service, message: words, recent, app, pending,
    before: before || askedBefore(recent, words, homesOf(ledger)),
  });
  if (reads) return give(await asTyped());

  /** The change with the details the voice service picked out, for words that do not hold them all: "yes, for coffee". */
  const picked = async () => {
    if (name === "daily_change") {
      const daily = await handleDailyRequest({ ...home, message: words, fields: { place: "daily" } });
      return daily && { ...daily, kind: "daily" };
    }
    // The voice often picks this one for a transaction that is in their own Daily.
    const daily = !args.action || ["add", "edit", "delete"].includes(args.action) ? await handleDailyRequest({ ...home, message: words, fields: args.action ? args : null }) : null;
    if (daily) return { ...daily, kind: "daily" };
    const change = memberCanProposeLedgerWrites(member, policy) ? await handleWriteRequest({ ...home, message: words, fields: args, today: dayGiven(today) }) : { answer: VIEWER_WRITE_MESSAGE, usedLlm: false };
    return change && { ...change, kind: "change", suggestions: change.choices };
  };
  // Their own words come first, read as if they were typed. Only what the words leave out is taken from the voice service.
  // "USA", said to a change that waits for it, is all there is to say.
  const typed = words && (String(pending || "").trim() || !addsToTheWords(args, words)) ? await asTyped() : null;
  const other = typed && typed.kind !== "question" ? null : await picked();
  const found = other && !(typed && other.answer === VIEWER_WRITE_MESSAGE) ? other : typed || (words ? await asTyped() : null);
  const usedLlm = Boolean(typed?.usedLlm || found?.usedLlm);
  const again = name === "daily_change" ? WHOLE_REQUEST : NOT_A_CHANGE;
  if (!found) return { ok: true, output: again, usedLlm };
  // Not a change, a refusal or anything of theirs: the screen shows what typing it would, and the voice asks again.
  if (found.kind === "question" && found.answer !== VIEWER_WRITE_MESSAGE) return { ...give({ ...found, usedLlm }), output: again };
  return give({ ...found, usedLlm });
}
