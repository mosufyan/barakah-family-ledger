/**
 * The Barakah admin's assistant settings, as the console draws and reads them: the whole app's
 * services, models, voices and pause, and what a household may have. Pure: no requests here.
 */
import { CHAT_VOICE_LOCALES, CLAUDE_MODELS, GROK_MODELS, ASSISTANT_POLICY_CONSTRAINTS as C } from "../../lib/assistant/policy.js";
import { getVoiceLocale } from "../../lib/assistant/voiceLocales.js";
import { escapeHtml as e } from "../escapeHtml.js";
import { modelChoices } from "../assistant/siteControlsUi.js";

/** Plain words for what the assistant keeps a count of: changes people confirmed, and what was used of the day's allowance. */
const USE_WORDS = {
  draft_confirmed: "Confirmed changes",
  question: "Questions asked", voice: "Questions asked aloud", llm: "Smart answers",
  live: "Chats with the owner started", s2s_session: "Live voice calls", s2s_minutes: "Minutes on live voice calls",
};
/** A kind with no words of its own is still shown as words, never as its code name. */
export const useWords = (kind) => USE_WORDS[kind] || String(kind || "Other").replace(/[_-]+/g, " ").replace(/^./, (c) => c.toUpperCase());

/**
 * The lines of the console's Assistant card. The log keeps confirmed changes for a month; questions
 * and spoken turns are only counted against the day's allowance, so those are for the last day.
 * @returns {[string, number][]}
 */
export function assistantUseFacts(assistant = {}) {
  const other = (assistant.byKind || []).filter((k) => k.kind !== "draft_confirmed");
  return [
    ["Confirmed changes today", assistant.today],
    ["Confirmed changes this month", assistant.last30],
    ...other.slice(0, 4).map((k) => [`${useWords(k.kind)} this month`, k.count]),
    ["Chats with the owner this month", assistant.liveTalksLast30],
    ...(assistant.usedToday || []).filter((k) => k.kind !== "live").slice(0, 6).map((k) => [`${useWords(k.kind)} today`, k.count]),
  ].map(([words, value]) => [words, Number(value) || 0]);
}

export const SERVICES = [["grok", "Grok", "GROK_API_KEY"], ["claude", "Claude", "ANTHROPIC_API_KEY"]];

/** What a household may have, in the order the console shows it. */
export const FEATURE_WORDS = [
  ["assistant", "Assistant", "Everything else here needs this."],
  ["smart", "Smart answers", "Grok or Claude reads most of what people ask, so Barakah understands more ways of asking. Each person must also turn it on. Costs money each time it helps."],
  ["aloud", "Ask aloud", "Speak a question, hear the answer."],
  ["live", "Live talk", "A spoken conversation. Costs the most."],
  ["shares", "Sharing files", "Sending a year or a report to someone by link."],
];

/** Each daily limit, the most a person may use, and the highest the app allows. */
export const LIMIT_WORDS = [
  ["questions", "Questions", C.chatMaxQuestionsPerMemberMax],
  ["smart", "Smart answers", C.chatMaxLlmPerMemberMax],
  ["chats", "Chats with the owner", C.chatMaxLiveSessionsPerMemberMax],
  ["aloud", "Questions aloud", C.chatMaxVoiceTurnsPerMemberMax],
  ["liveTalks", "Live talks", C.chatMaxVoiceRealtimeSessionsPerMemberMax],
  ["liveMinutes", "Live talk minutes", C.chatMaxVoiceRealtimeMinutesPerMemberMax],
];

const checked = (on) => (on ? "checked" : "");
const option = (value, name, chosen) => `<option value="${e(value)}" ${chosen === value ? "selected" : ""}>${e(name)}</option>`;

function switchRow(name, title, about, on, { prefix }) {
  const id = `${prefix}-${name}`;
  return `<label class="c-switch" for="${e(id)}">
      <span class="c-switch-words"><span class="c-switch-title">${e(title)}</span><small>${e(about)}</small></span>
      <input type="checkbox" role="switch" id="${e(id)}" name="${e(name)}" ${checked(on)} />
    </label>`;
}

/**
 * What a household may have. `prefix` keeps ids apart when two forms share a page.
 * An empty limit box means no limit beyond the app's own most.
 */
export function allowanceHtml(allowance, { prefix = "a", save = "Save" } = {}) {
  const features = FEATURE_WORDS.map(([name, title, about]) => switchRow(name, title, about, allowance[name] !== false, { prefix })).join("");
  const limits = LIMIT_WORDS.map(([name, title, max]) => {
    const id = `${prefix}-limit-${name}`;
    const value = allowance.limits?.[name];
    return `<label class="c-field c-limit" for="${e(id)}"><span>${e(title)}</span>
        <input id="${e(id)}" name="limit-${e(name)}" type="number" inputmode="numeric" min="0" max="${max}" step="1" value="${value ?? ""}" placeholder="Usual" aria-describedby="${e(prefix)}-limits-hint" /></label>`;
  }).join("");
  const allowed = Array.isArray(allowance.languages) ? new Set(allowance.languages) : null;
  const languages = CHAT_VOICE_LOCALES.map((loc) => `<label class="c-chip"><input type="checkbox" name="lang" value="${e(loc)}" ${checked(!allowed || allowed.has(loc))} /><span>${e(getVoiceLocale(loc)?.label || loc)}</span></label>`).join("");
  return `<fieldset class="c-set"><legend>Features</legend><div class="c-switches">${features}</div></fieldset>
    <fieldset class="c-set"><legend>How much each person can use in a day</legend>
      <p class="c-muted" id="${e(prefix)}-limits-hint">Leave a box empty for the app's usual number. Only you set these; a household's owner chooses only who in the family uses the assistant.</p>
      <div class="c-limits">${limits}</div></fieldset>
    <fieldset class="c-set"><legend>Languages the assistant speaks</legend><div class="c-chips">${languages}</div></fieldset>
    <div class="c-save-row"><button type="submit" class="c-btn c-btn--gold">${e(save)}</button><p class="c-problem" role="alert" data-problem></p></div>`;
}

/** Reads the allowance form. Works on any object shaped like a form's `elements`. */
export function allowanceFromForm(form) {
  const field = (name) => form.elements.namedItem(name);
  const out = { perDay: null, limits: {} };
  for (const [name] of FEATURE_WORDS) out[name] = Boolean(field(name)?.checked);
  for (const [name] of LIMIT_WORDS) {
    const raw = String(field(`limit-${name}`)?.value ?? "").trim();
    if (raw !== "") out.limits[name] = Number(raw);
  }
  const boxes = [...form.querySelectorAll('input[name="lang"]')];
  const on = boxes.filter((b) => b.checked).map((b) => b.value);
  out.languages = on.length === boxes.length ? null : on;
  return out;
}

/** The whole app's assistant: who answers, with which models, the voices, and the pause. */
export function appAssistantHtml({ assistant: a, services, models }, { tests = null, testing = false } = {}) {
  // Nothing chosen stays nothing chosen, so saving something else here does not fix the model by name.
  const [grok, claude] = [a.chatLlmModel || "", a.chatClaudeModel || ""];
  const choices = (list, saved) => (saved ? modelChoices(list, saved) : [["", "The usual one"], ...list]);
  const grokList = choices(models?.grok || GROK_MODELS, grok);
  const claudeList = choices(models?.claude || CLAUDE_MODELS, claude);
  const other = a.chatProvider === "claude" ? "Grok" : "Claude";
  const states = SERVICES.map(([id, name, secret]) => {
    const test = tests?.[id];
    const words = test ? test.message : services?.[id] ? "Key is on the server." : `No key yet. Add ${secret} to the app's hosting secrets.`;
    const state = test ? (test.ok ? "ok" : "bad") : services?.[id] ? "ok" : "off";
    return `<li class="c-service c-service--${state}"><strong>${name}</strong><span>${e(words)}</span></li>`;
  }).join("");
  const alone = a.chatFallbackEnabled && services && !(services.grok && services.claude);
  const voice = [["voiceSttModel", "Listening model"], ["voiceTtsVoiceId", "Voice"], ["voiceRealtimeModel", "Live talk model"]]
    .map(([key, title]) => `<label class="c-field" for="app-${key}"><span>${title}</span><input id="app-${key}" name="${key}" type="text" maxlength="${C.modelIdMaxLength}" autocomplete="off" spellcheck="false" value="${e(a[key] || "")}" placeholder="The usual one" /></label>`).join("");
  const pause = (mode, message, title, about) => `<div class="c-pause ${a[mode] ? "is-on" : ""}">
      ${switchRow(mode, title, about, a[mode], { prefix: "app" })}
      <label class="c-field" for="app-${message}"><span>Message everyone sees</span><textarea id="app-${message}" name="${message}" rows="2" maxlength="${C.incidentMessageMaxLength}">${e(a[message] || "")}</textarea></label>
    </div>`;
  return `<fieldset class="c-set"><legend>Who helps to understand questions</legend>
      <div class="c-grid3">
        <label class="c-field" for="app-first"><span>Ask first</span><select id="app-first" name="chatProvider">${SERVICES.map(([id, name]) => option(id, name, a.chatProvider)).join("")}</select></label>
        <label class="c-field" for="app-grok"><span>Grok model</span><select id="app-grok" name="chatLlmModel">${grokList.map(([id, name]) => option(id, name, grok)).join("")}</select></label>
        <label class="c-field" for="app-claude"><span>Claude model</span><select id="app-claude" name="chatClaudeModel">${claudeList.map(([id, name]) => option(id, name, claude)).join("")}</select></label>
      </div>
      ${switchRow("chatFallbackEnabled", "Use the other one as backup", `If the first cannot answer, is too slow or runs out of credit, ${other} is asked instead.`, a.chatFallbackEnabled, { prefix: "app" })}
    </fieldset>
    <fieldset class="c-set"><legend>Connections</legend>
      <ul class="c-services" aria-live="polite">${states}</ul>
      ${alone ? '<p class="c-muted">The backup works once both have a key.</p>' : ""}
      <p class="c-muted">Keys stay on the server and are never shown here. A test sends one short sentence with none of anyone's data, using the saved models.</p>
      <div><button type="button" class="c-btn c-btn--quiet" data-test ${testing ? "disabled" : ""}>${testing ? "Testing…" : "Test connections"}</button></div>
    </fieldset>
    <fieldset class="c-set"><legend>Voice</legend>
      <p class="c-muted">Listening, speaking and live talk use Grok only. Claude has no voice service, so it cannot back these up. Leave a box empty for the usual one.</p>
      <div class="c-grid3">${voice}</div>
    </fieldset>
    <fieldset class="c-set"><legend>Pause the assistant for every household</legend>
      ${pause("incidentMode", "incidentMessage", "Pause for a problem", "Use when something is wrong. The assistant stops until you switch this off.")}
      ${pause("maintenanceMode", "maintenanceMessage", "Pause for maintenance", "Use while you work on the app.")}
    </fieldset>
    <div class="c-save-row"><button type="submit" class="c-btn c-btn--gold">Save for every household</button><p class="c-problem" role="alert" data-problem></p></div>`;
}

/** Reads the whole app's assistant form. */
export function appAssistantFromForm(form) {
  const field = (name) => form.elements.namedItem(name);
  const out = {};
  for (const key of ["chatProvider", "chatLlmModel", "chatClaudeModel", "voiceSttModel", "voiceTtsVoiceId", "voiceRealtimeModel", "incidentMessage", "maintenanceMessage"]) out[key] = String(field(key)?.value ?? "");
  for (const key of ["chatFallbackEnabled", "incidentMode", "maintenanceMode"]) out[key] = Boolean(field(key)?.checked);
  return out;
}
