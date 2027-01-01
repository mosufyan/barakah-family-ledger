/**
 * One time, when the assistant's features, limits and languages became the Barakah admin's alone.
 * Before, a household's owner could narrow what the Barakah admin allowed. This copies what each
 * household actually had into the Barakah admin's settings, so nothing changes for anyone that day.
 */
import { DEFAULT_ASSISTANT_POLICY as D, CHAT_VOICE_LOCALES, sanitizeAssistantPolicy } from "./assistant/policy.js";
import { FEATURES, LIMITS, cleanAllowance, differences } from "./householdControls.js";

/** What a household had under the old rule: its own choices inside the Barakah admin's allowance. */
function hadBefore(stored, settings) {
  const own = sanitizeAssistantPolicy({ ...D, ...(stored || {}) });
  const features = {};
  for (const [name, key] of Object.entries(FEATURES)) features[name] = settings[name] !== false && own[key] !== false;
  const limits = {};
  for (const [name, [key, max]] of Object.entries(LIMITS)) {
    let cap = settings.limits?.[name] ?? max;
    if (settings.perDay !== null && settings.perDay !== undefined) cap = Math.min(cap, settings.perDay);
    limits[name] = Math.max(0, Math.min(Number(own[key] ?? D[key]) || 0, cap));
  }
  const offered = Array.isArray(settings.languages) ? settings.languages : CHAT_VOICE_LOCALES;
  const languages = (Array.isArray(own.chatVoiceLocalesEnabled) ? own.chatVoiceLocalesEnabled : D.chatVoiceLocalesEnabled).filter((x) => offered.includes(x));
  return { ...features, shares: settings.shares !== false, perDay: settings.perDay ?? null, limits, languages: languages.length ? languages : offered.slice(0, 1) };
}

/**
 * @param {{ defaults: object, households: { id: string, own: object, stored: object }[] }} input
 * @returns {{ defaults: object, own: Record<string, object> }} the new defaults, and each household's own part
 */
/** Under the old rule a feature the Barakah admin never set was allowed. */
const oldRule = (allowance) => Object.fromEntries(Object.keys(FEATURES).map((name) => [name, allowance?.[name] !== false]));

export function upgradedAllowances({ defaults, households }) {
  const base = { ...cleanAllowance(defaults), ...oldRule(defaults) };
  // A household that never chose anything had the app's usual for each, inside the defaults.
  // New installs start with the paid features off, so the defaults use the app's usual, not the old rule.
  const nextDefaults = hadBefore({}, cleanAllowance(defaults));
  const own = {};
  for (const home of households) {
    const ownPart = cleanAllowance(home.own, { sparse: true });
    const settings = { ...base, ...ownPart, limits: { ...base.limits, ...(ownPart.limits || {}) } };
    own[home.id] = differences(hadBefore(home.stored, settings), nextDefaults);
  }
  return { defaults: nextDefaults, own };
}
