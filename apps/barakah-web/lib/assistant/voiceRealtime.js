import { hasDiagramFence } from "./diagramFence.js";
import { answerAssistantQuestion, gateAssistantAsk } from "./ask.js";
import { memberCanProposeLedgerWrites } from "./permissions.js";
import { sanitizeAssistantPolicy } from "./policy.js";
import { resolveGrokApiKey } from "./voiceStt.js";
import { resolveAssistantVoiceLocale } from "./ask.js";
import { handleDailyRequest } from "./daily.js";
import { READ_ALOUD, readAloud } from "./aloud.js";
import { answerFollowUp } from "./followUp.js";
import { answerFromGuides } from "./guideAnswers.js";
import { VIEWER_WRITE_MESSAGE, handleWriteRequest } from "./writeRequest.js";
import { diagramVoiceIntro } from "./voiceLocales.js";
import { logEvent } from "../observability.js";

export { memberCanProposeLedgerWrites };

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
  "Daily is where every transaction is kept, and Family is filled from it. To add, change, move or delete a transaction, call daily_change with their exact words, unless they say it is in Family. Every member may do this, viewers too. It shows a card that they must confirm on the screen; a spoken yes does not save it.",
];

/** For apps that read money answers aloud themselves, so the voice service never needs the amounts. */
const ALOUD_LINES = [
  "This is a spoken conversation. The app itself reads money answers aloud, in its own voice, straight after ledger_read or daily_change. You are never told the amounts. Do not repeat, guess or introduce an answer, and never say it is on the screen.",
  "Before calling ledger_read, say nothing, or at most \"One moment.\"",
];

/**
 * @param {string} [replyInstruction]
 * @param {{ canWrite?: boolean, daily?: boolean, aloud?: boolean }} [opts]
 */
export function buildLedgerVoiceInstructions(replyInstruction, opts = {}) {
  const canWrite = opts.canWrite !== false;
  const lines = [
    "You are the voice assistant in Barakah, a family money app, for signed-in family members.",
    "Say \"transaction\" for one item, \"fixed cost\", \"exchange rate\" (never FX) and call the main page \"Family\" (never \"the ledger\").",
    replyInstruction?.trim() ||
      "Speak in clear, concise English. Keep spoken answers under ~40 seconds unless asked for detail.",
    "For greetings or small talk (for example “how are you?”), reply briefly and warmly without calling tools or inventing ledger numbers.",
    "For factual ledger questions, call ledger_read before answering. Use only facts from tools. Do not invent balances, categories, or members.",
    "When they ask how to do something in the app, or what a part of it is, call ledger_read with their exact question. Give only the steps it returns, in short words. If it says their role cannot do it, say who can and give no steps.",
    "The only extra detail you may offer is each transaction behind a total, another month or year, or one country. When they say yes to it, call ledger_read with a new full question that names the category and the time, for example \"Show each subscriptions transaction in December 2026\". Never call it with only \"yes\", and never repeat a total they already have.",
    ...(opts.daily ? (opts.aloud ? [DAILY_LINES[0].replace(" Their Daily answers appear only on their screen, so say that, and never guess what they show.", ""), DAILY_LINES[1]] : DAILY_LINES) : []),
    ...(opts.aloud ? ALOUD_LINES : []),
    "When the member asks about several years (a range, a list, or \"over the years\"), call ledger_read once with their full question including every year. It answers all years together; never split it per year and never say a year is missing unless the tool says so.",
    ...(opts.aloud ? [] : ["When a chart or diagram is shown on screen, say only a short generic line such as \"Here is the diagram for you to look at.\" Do not narrate slices, nodes, or every number."]),
  ];
  if (canWrite) {
    lines.push(
      "To add, edit or delete one of Family's own lines (a fixed cost, an investment, or one they say is in Family), or to change categories, the exchange rate or members, or to get a backup or export, call ledger_propose_write as soon as they ask. Send the action, their exact words in message, and every detail they gave. Leave out anything they did not say; the tool tells you what to ask next.",
      "The tool shows a card with the change. Say briefly what the card will do, then ask them to check it and tap Confirm, Edit or Cancel. A spoken yes does not save anything. Never say a change is saved.",
      "If they correct a detail before confirming, ask them to tap Edit on the card. If the tool returns a problem, tell them exactly what it says. Never blame permissions unless the tool does."
    );
  } else {
    lines.push(
      "This member is read-only (viewer). Do not offer to add, edit, delete, or draft ledger changes. If they ask to change data, explain that viewers can only look things up and an owner or editor must make changes."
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
          type: { type: "string", enum: ["expense", "income", "fixed", "investment"] },
          category: { type: "string", description: "Category, if they named one. For an edit: the new category." },
          new_description: { type: "string", description: "Edit only: the new name." },
          current_amount: {
            type: "number",
            description: "Edit or delete only: the existing amount, to tell similar transactions apart.",
          },
          rate: { type: "number", description: "set_rate only: rupees for one dollar." },
          category_type: { type: "string", enum: ["expense", "income", "fixed", "invest", "zakat"] },
          person: { type: "string", description: "Member or access request: the person's name." },
          email: { type: "string", description: "Their email address, if given." },
          role: { type: "string", enum: ["viewer", "editor"] },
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
      message: "This isn't available yet. Ask the App owner.",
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
      error: "This isn't available yet. Ask the App owner.",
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
      logEvent("warn", "grok_realtime_token_failed", { status: res.status });
      return {
        ok: false,
        latencyMs: Date.now() - started,
        error: permissionDenied
          ? "Grok voice APIs are not enabled on this API key. In console.x.ai, edit the key and add Voice permissions, then retry."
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

/**
 * @param {{
 *   toolName: string,
 *   args: Record<string, unknown>,
 *   member: { id?: string, role?: string },
 *   policy: unknown,
 *   ledger: Record<string, unknown>,
 *   members?: Array<Record<string, unknown>>,
 *   locale?: string,
 *   llmQuotaAvailable?: boolean,
 *   grokApiKey?: string,
 *   app?: "web" | "ios" | "",
 *   aloud?: boolean, the app can read an answer aloud by itself
 * }} params
 */
export async function runRealtimeLedgerTool(options = {}) {
  const result = await lookUp(options);
  // A card still needs a look and a tap, and the Guide's steps are the voice's own to say.
  // Only for this device to read; an app that cannot does not need it.
  const { speak, ...plain } = result;
  if (!options.aloud || !result.ok || !result.caption || result.draft || result.guide) return plain;
  const aloud = readAloud(speak || result.caption, resolveAssistantVoiceLocale(options.locale, options.policy));
  return aloud ? { ...plain, ...aloud, output: READ_ALOUD } : plain;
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
  app = "",
} = {}) {
  const localeId = resolveAssistantVoiceLocale(locale, policy);
  const name = String(toolName || "").trim();
  if (name === "daily_change" || name === "ledger_read") {
    const words = String(args?.message || args?.question || "").trim();
    const guide = name === "ledger_read" ? answerFromGuides({ message: words, member, app }) : null;
    // The Guide is the same for every household, so the voice may say it.
    if (guide) return { ok: true, output: guide.answer, caption: guide.answer, guide: true, usedLlm: false };
    if (name === "ledger_read") {
      const { reply } = await answerFollowUp({ message: words, today, ledger, members, member, policy });
      if (reply) return { ok: true, output: reply.spoken, caption: reply.answer, usedLlm: false };
    }
    const daily = await handleDailyRequest({ message: words, fields: name === "daily_change" ? { place: "daily" } : null, today, ledger, member, members, policy });
    // The voice service hears only that the answer is there, never what it says.
    if (daily) return { ok: true, output: daily.spoken, caption: daily.answer, speak: daily.speak, usedLlm: false, ...(daily.draft ? { draft: daily.draft } : {}) };
    if (name === "daily_change") return words ? { ok: true, output: "Call daily_change again with the whole request: whether to add, change or delete, what it was for, and the amount or day." } : { ok: false, error: "message is required." };
  }
  if (name === "ledger_read") {
    const question = String(args?.question || "").trim();
    if (question.length < 2) {
      return { ok: false, error: "question is required." };
    }
    const { answer, usedLlm, local, speak } = await answerAssistantQuestion({
      message: question,
      locale: localeId,
      ledger,
      members,
      member,
      policy,
      grokApiKey,
      llmQuotaAvailable,
    });
    const caption = String(answer || "");
    return {
      ok: true,
      // Entry and member names stay on screen; the voice service only hears that they are there.
      output: local
        ? "The full answer is already on the member's screen. Say so in one short sentence. Do not guess names or figures."
        : shortenLedgerReadForVoiceModel(caption, localeId),
      caption,
      speak,
      usedLlm: Boolean(usedLlm),
    };
  }

  if (name === "ledger_propose_write") {
    // The voice often picks this one for a transaction that is in their own Daily.
    if (!args?.action || ["add", "edit", "delete"].includes(args.action)) {
      const daily = await handleDailyRequest({ message: String(args?.message || "").trim(), fields: args?.action ? args : null, today, ledger, member, members, policy });
      if (daily) return { ok: true, output: daily.spoken, caption: daily.answer, usedLlm: false, ...(daily.draft ? { draft: daily.draft } : {}) };
    }
    if (!memberCanProposeLedgerWrites(member, policy)) {
      return {
        ok: true,
        output: VIEWER_WRITE_MESSAGE,
      };
    }
    const message = String(args?.message || "").trim();
    if (message.length < 3 && !args?.action) {
      return { ok: false, error: "message is required." };
    }
    const result = await handleWriteRequest({
      message,
      fields: args,
      ledger,
      member,
      members,
      policy,
      grokApiKey,
      llmQuotaAvailable,
    });
    // A list of matches, and the card itself, hold names and amounts: those stay on the member's own device.
    const several = !result?.draft && /\n- /.test(result?.answer || "");
    return {
      ok: true,
      output: result?.draft
        ? "A card with this change is on the screen. Say in a few words what they asked for, then ask them to check it and tap Confirm, Edit or Cancel."
        : several
          ? "Several match. Ask which one: its full name or amount."
          : result?.answer || "That did not sound like a change I can prepare. Ask what they want to change.",
      ...(result?.draft || several ? { caption: result.answer } : {}),
      usedLlm: Boolean(result?.usedLlm),
      ...(result?.draft ? { draft: result.draft } : {}),
    };
  }

  return { ok: false, error: `Unknown tool: ${name}` };
}