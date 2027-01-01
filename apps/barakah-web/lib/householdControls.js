/**
 * What the Barakah admin decides about the assistant. Two layers, and households can change neither:
 *  - the whole app: which AI service and models answer, the voices, and the pause switches;
 *  - each household: which assistant features it has, the languages it speaks, and how much each
 *    person may use. These are the Barakah admin's alone; a household's owner chooses only who in the
 *    family may use the assistant and what it may change for each of them.
 * Households with nothing set of their own follow the Barakah admin's defaults for every household.
 */
import { DEFAULT_ASSISTANT_POLICY, CHAT_PROVIDERS, CHAT_VOICE_LOCALES, ASSISTANT_POLICY_CONSTRAINTS as C, sanitizeAssistantPolicy } from "./assistant/policy.js";
import { household, sql, insideHousehold } from "./db.js";

const KEY = "app_owner";
export const PER_DAY_MAX = 500;

/** Settings that only the Barakah admin sets, for every household at once. */
export const APP_ONLY_KEYS = [
  "chatProvider", "chatFallbackEnabled", "chatLlmModel", "chatClaudeModel",
  "voiceSttModel", "voiceTtsVoiceId", "voiceRealtimeModel",
  "incidentMode", "incidentMessage", "maintenanceMode", "maintenanceMessage",
];

/** The features a household may have, and the household's own switch for each. */
export const FEATURES = { assistant: "enableAssistant", smart: "enableChatLlm", aloud: "enableVoicePtt", live: "enableVoiceS2s" };

/** Daily limits the Barakah admin caps, and the household's own number for each. */
export const LIMITS = {
  questions: ["chatMaxQuestionsPerMember", C.chatMaxQuestionsPerMemberMax],
  smart: ["chatMaxLlmPerMember", C.chatMaxLlmPerMemberMax],
  chats: ["chatMaxLiveSessionsPerMember", C.chatMaxLiveSessionsPerMemberMax],
  aloud: ["chatMaxVoiceTurnsPerMember", C.chatMaxVoiceTurnsPerMemberMax],
  liveTalks: ["chatMaxVoiceRealtimeSessionsPerMember", C.chatMaxVoiceRealtimeSessionsPerMemberMax],
  liveMinutes: ["chatMaxVoiceRealtimeMinutesPerMember", C.chatMaxVoiceRealtimeMinutesPerMemberMax],
};

const whole = (value, max) => (Number.isInteger(value) && value >= 0 && value <= max ? value : null);

/** What a household may have, every part checked. Missing parts stay missing, so defaults fill them. */
export function cleanAllowance(input, { sparse = false } = {}) {
  const src = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const out = {};
  for (const name of [...Object.keys(FEATURES), "shares"]) {
    if (typeof src[name] === "boolean") out[name] = src[name];
    // Unset means the app's usual: the paid features (smart answers, voice) start off.
    else if (!sparse) out[name] = name === "shares" || DEFAULT_ASSISTANT_POLICY[FEATURES[name]] !== false;
  }
  if (src.perDay === null || whole(src.perDay, PER_DAY_MAX) !== null) out.perDay = src.perDay ?? null;
  else if (!sparse) out.perDay = null;
  if (src.limits && typeof src.limits === "object" && !Array.isArray(src.limits)) {
    out.limits = {};
    for (const [name, [, max]] of Object.entries(LIMITS)) {
      const n = whole(src.limits[name], max);
      if (n !== null) out.limits[name] = n;
    }
  } else if (!sparse) out.limits = {};
  if (Array.isArray(src.languages)) out.languages = [...new Set(src.languages.filter((x) => CHAT_VOICE_LOCALES.includes(x)))];
  else if (src.languages === null || !sparse) out.languages = null;
  return out;
}

/** Why the Barakah admin's change cannot be used as sent, or null when every part of it can. */
export function allowanceProblem(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return "Say what this household may have";
  const known = new Set([...Object.keys(FEATURES), "shares", "perDay", "limits", "languages"]);
  const keys = Object.keys(input);
  if (!keys.length) return "Nothing to change";
  for (const key of keys) {
    if (!known.has(key)) return "Unknown setting";
    const value = input[key];
    if (key === "perDay" && value !== null && whole(value, PER_DAY_MAX) === null) return `Choose a daily limit from 0 to ${PER_DAY_MAX}`;
    if (key === "languages" && value !== null && (!Array.isArray(value) || value.some((x) => !CHAT_VOICE_LOCALES.includes(x)))) return "Choose languages from the list";
    if (key === "limits") {
      if (!value || typeof value !== "object" || Array.isArray(value)) return "Say the limits as numbers";
      for (const [name, n] of Object.entries(value)) {
        if (!LIMITS[name]) return "Unknown limit";
        if (whole(n, LIMITS[name][1]) === null) return `Choose a number from 0 to ${LIMITS[name][1]}`;
      }
    }
    if ((key in FEATURES || key === "shares") && typeof value !== "boolean") return "Say on or off";
  }
  return null;
}

const sameValue = (a, b) => {
  const plain = (x) => JSON.stringify(Array.isArray(x) ? [...x].sort() : (x === "" || x === undefined ? null : x));
  return plain(a) === plain(b);
};

/**
 * Only what the Barakah admin really changed, put onto the settings as they are now. A form holds every setting, so one
 * opened earlier would otherwise put back what was changed since, such as switching off a pause.
 * @param {object} now the settings as they are
 * @param {object} was what the form showed when it was opened
 * @param {object} sent the form as it was sent, already checked
 */
export function onlyChanged(now, was, sent) {
  const out = { ...now };
  for (const [key, value] of Object.entries(sent)) {
    if (key !== "limits") {
      if (!sameValue(value, was[key])) out[key] = value;
      continue;
    }
    // Each daily limit on its own; one left out was cleared.
    const limits = { ...(now.limits || {}) };
    for (const name of Object.keys(LIMITS)) {
      if (sameValue(value?.[name], was.limits?.[name])) continue;
      if (value?.[name] === undefined) delete limits[name];
      else limits[name] = value[name];
    }
    out.limits = limits;
  }
  return out;
}

/** What the form showed, when the console says so. An older app does not, and its whole form is taken as sent. */
export const shownBefore = (body) => (body?.was && typeof body.was === "object" && !Array.isArray(body.was) ? body.was : null);

async function appValue(key) {
  const rows = await sql(`select value from app_settings where key = $1`, [key]).catch(() => []);
  const value = rows[0]?.value;
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

async function saveAppValue(key, value) {
  await sql(
    `insert into app_settings (key, value, updated_at) values ($1, $2::jsonb, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [key, JSON.stringify(value)]
  );
}

/** The assistant settings for the whole app, every value checked. */
export async function appAssistant() {
  const clean = sanitizeAssistantPolicy({ ...DEFAULT_ASSISTANT_POLICY, ...(await appValue("assistant")) });
  return Object.fromEntries(APP_ONLY_KEYS.map((k) => [k, clean[k]]));
}

export async function saveAppAssistant(partial) {
  const src = partial && typeof partial === "object" && !Array.isArray(partial) ? partial : {};
  const picked = Object.fromEntries(APP_ONLY_KEYS.filter((k) => k in src).map((k) => [k, src[k]]));
  if ("chatProvider" in picked && !CHAT_PROVIDERS.includes(picked.chatProvider)) delete picked.chatProvider;
  const next = { ...(await appAssistant()), ...picked };
  const clean = sanitizeAssistantPolicy({ ...DEFAULT_ASSISTANT_POLICY, ...next });
  const saved = Object.fromEntries(APP_ONLY_KEYS.map((k) => [k, clean[k]]));
  await saveAppValue("assistant", saved);
  return saved;
}

/** What every household may have, unless the Barakah admin sets one apart. */
export async function householdDefaults() {
  return cleanAllowance(await appValue("household_defaults"));
}

export async function saveHouseholdDefaults(partial) {
  const next = cleanAllowance({ ...(await householdDefaults()), ...cleanAllowance(partial, { sparse: true }) });
  await saveAppValue("household_defaults", next);
  return next;
}

async function ownAllowance(home) {
  const rows = await insideHousehold(home, () => sql(`select value from household_settings where household_id = $1 and key = $2`, [home, KEY]));
  return cleanAllowance(rows[0]?.value, { sparse: true });
}

/** What this household may have: its own settings from the Barakah admin over the defaults for every household. */
export async function appOwnerSettings(home = household()) {
  const [defaults, own] = await Promise.all([householdDefaults(), ownAllowance(home)]);
  return { ...defaults, ...own, limits: { ...defaults.limits, ...(own.limits || {}) } };
}

/** Only what the Barakah admin set for this household itself, so the console can show what differs. */
export const appOwnerOwn = ownAllowance;

/** Only what differs from the defaults, so the household keeps following the defaults for the rest. */
export function differences(allowance, defaults) {
  const clean = cleanAllowance(allowance, { sparse: true });
  const out = {};
  for (const key of [...Object.keys(FEATURES), "shares", "perDay"]) if (key in clean && clean[key] !== defaults[key]) out[key] = clean[key];
  if ("languages" in clean && JSON.stringify(clean.languages) !== JSON.stringify(defaults.languages)) out.languages = clean.languages;
  if (clean.limits) {
    const limits = {};
    for (const name of Object.keys(LIMITS)) if (clean.limits[name] !== defaults.limits?.[name] && clean.limits[name] !== undefined) limits[name] = clean.limits[name];
    if (Object.keys(limits).length) out.limits = limits;
  }
  return out;
}

/**
 * Saves what the Barakah admin set for this household. With `replace`, what is sent becomes the whole of
 * it (the console sends only what differs from the defaults); otherwise it is laid over what was there.
 */
export async function saveAppOwnerSettings(home, partial, { replace = false } = {}) {
  const own = replace ? {} : await ownAllowance(home);
  const patch = cleanAllowance(partial, { sparse: true });
  const next = { ...own, ...patch, ...(patch.limits ? { limits: { ...(own.limits || {}), ...patch.limits } } : {}) };
  await insideHousehold(home, () => sql(
    `insert into household_settings (household_id, key, value, updated_by, updated_at) values ($1, $2, $3::jsonb, 'app_owner', now())
     on conflict (household_id, key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
    [home, KEY, JSON.stringify(next)]
  ));
  return appOwnerSettings(home);
}

/** The most this household may set for each daily limit, given what the Barakah admin allows. */
export function limitCaps(settings) {
  const caps = {};
  for (const [name, [key, max]] of Object.entries(LIMITS)) {
    let cap = settings.limits?.[name] ?? max;
    if (settings.perDay !== null && settings.perDay !== undefined) cap = Math.min(cap, settings.perDay);
    caps[key] = cap;
  }
  return caps;
}

/**
 * The household's own assistant settings, inside what the Barakah admin allows, with the app-wide
 * settings on top. This is what every part of the assistant reads.
 */
export function withinAppOwner(stored, settings, defaults, app = {}) {
  const out = { ...stored };
  for (const key of APP_ONLY_KEYS) if (key in app) out[key] = app[key];
  // The Barakah admin's choice, not the household's: a feature is on unless the Barakah admin turned it off.
  for (const [name, key] of Object.entries(FEATURES)) out[key] = settings[name] !== false;
  // Each limit is the Barakah admin's number, or the app's usual one when the Barakah admin set none.
  for (const [name, [key, max]] of Object.entries(LIMITS)) {
    let n = settings.limits?.[name] ?? (Number(defaults[key]) || 0);
    if (settings.perDay !== null && settings.perDay !== undefined) n = Math.min(n, settings.perDay);
    out[key] = Math.max(0, Math.min(Number(n) || 0, max));
  }
  out.chatRateWindowHours = settings.perDay !== null && settings.perDay !== undefined ? 24 : defaults.chatRateWindowHours;
  const languages = Array.isArray(settings.languages) ? settings.languages : defaults.chatVoiceLocalesEnabled;
  out.chatVoiceLocalesEnabled = [...languages];
  // With none allowed, nothing is spoken: voice turns off rather than speaking a language not allowed.
  if (!out.chatVoiceLocalesEnabled.length) {
    out.enableVoicePtt = false;
    out.enableVoiceS2s = false;
  }
  out.chatVoiceLocaleDefault = out.chatVoiceLocalesEnabled.includes(defaults.chatVoiceLocaleDefault)
    ? defaults.chatVoiceLocaleDefault : out.chatVoiceLocalesEnabled[0] ?? defaults.chatVoiceLocaleDefault;
  return out;
}

/** Per household, but the Barakah admin's to set: the main features, every limit, and the languages. */
export const APP_OWNER_HOUSEHOLD_KEYS = [
  ...Object.values(FEATURES), ...Object.values(LIMITS).map(([key]) => key),
  "chatRateWindowHours", "chatVoiceLocalesEnabled", "chatVoiceLocaleDefault",
];

/** Takes out of a household owner's change anything that is the Barakah admin's to set. */
export function householdPart(patch) {
  const src = patch && typeof patch === "object" && !Array.isArray(patch) ? { ...patch } : {};
  for (const key of [...APP_ONLY_KEYS, ...APP_OWNER_HOUSEHOLD_KEYS]) delete src[key];
  return src;
}
