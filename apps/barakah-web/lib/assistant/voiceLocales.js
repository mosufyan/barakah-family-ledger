/**
 * Voice/chat locale catalog for multilingual replies (text + PTT + S2S).
 */

export const VOICE_LOCALE_IDS = [
  "en-US",
  "en-GB",
  "hi-IN",
  "te-IN",
  "kn-IN",
  "ta-IN",
  "ur-IN",
  "ar-SA",
];

export const DEFAULT_VOICE_LOCALE_ID = "en-US";

/** @typedef {(typeof VOICE_LOCALE_IDS)[number]} VoiceLocaleId */

/** @type {Record<string, { id: string, label: string, nativeLabel: string, replyLanguage: string, accent: string, sttLanguage: string, ttsLanguage: string, languageHint: string }>} */
const CATALOG = {
  "en-US": {
    id: "en-US",
    label: "English (US)",
    nativeLabel: "English (US)",
    replyLanguage: "English",
    accent: "clear American (USA) accent",
    sttLanguage: "en",
    ttsLanguage: "en",
    languageHint: "en",
  },
  "en-GB": {
    id: "en-GB",
    label: "English (UK)",
    nativeLabel: "English (UK)",
    replyLanguage: "English",
    accent: "clear British (UK) accent",
    sttLanguage: "en",
    ttsLanguage: "en",
    languageHint: "en",
  },
  "hi-IN": {
    id: "hi-IN",
    label: "Hindi",
    nativeLabel: "हिन्दी",
    replyLanguage: "Hindi",
    accent: "natural Indian Hindi accent",
    sttLanguage: "hi",
    ttsLanguage: "hi",
    languageHint: "hi",
  },
  "te-IN": {
    id: "te-IN",
    label: "Telugu",
    nativeLabel: "తెలుగు",
    replyLanguage: "Telugu",
    accent: "natural Indian Telugu accent",
    sttLanguage: "te",
    ttsLanguage: "te",
    languageHint: "te",
  },
  "kn-IN": {
    id: "kn-IN",
    label: "Kannada",
    nativeLabel: "ಕನ್ನಡ",
    replyLanguage: "Kannada",
    accent: "natural Indian Kannada accent",
    sttLanguage: "kn",
    ttsLanguage: "kn",
    languageHint: "kn",
  },
  "ta-IN": {
    id: "ta-IN",
    label: "Tamil",
    nativeLabel: "தமிழ்",
    replyLanguage: "Tamil",
    accent: "natural Indian Tamil accent",
    sttLanguage: "ta",
    ttsLanguage: "ta",
    languageHint: "ta",
  },
  "ur-IN": {
    id: "ur-IN",
    label: "Urdu",
    nativeLabel: "اردو",
    replyLanguage: "Urdu",
    accent: "natural Indian Urdu accent",
    sttLanguage: "ur",
    ttsLanguage: "ur",
    languageHint: "ur",
  },
  "ar-SA": {
    id: "ar-SA",
    label: "Arabic",
    nativeLabel: "العربية",
    replyLanguage: "Arabic",
    accent: "clear Modern Standard Arabic accent",
    sttLanguage: "ar",
    ttsLanguage: "ar",
    languageHint: "ar-SA",
  },
};

/**
 * @param {unknown} value
 * @returns {value is VoiceLocaleId}
 */
export function isVoiceLocaleId(value) {
  return typeof value === "string" && VOICE_LOCALE_IDS.includes(value);
}

/**
 * @param {string | null | undefined} id
 */
export function getVoiceLocale(id) {
  if (isVoiceLocaleId(id)) return CATALOG[id];
  return CATALOG[DEFAULT_VOICE_LOCALE_ID];
}

/** Owner-enabled list; empty/invalid → `[en-US]`. Missing input → full catalog. */
export function sanitizeEnabledVoiceLocales(input) {
  if (input === undefined || input === null) return [...VOICE_LOCALE_IDS];
  if (!Array.isArray(input)) return [DEFAULT_VOICE_LOCALE_ID];
  const seen = new Set();
  /** @type {VoiceLocaleId[]} */
  const out = [];
  for (const item of input) {
    if (!isVoiceLocaleId(item) || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out.length > 0 ? out : [DEFAULT_VOICE_LOCALE_ID];
}

/**
 * @param {unknown} input
 * @param {readonly string[]} enabled
 */
export function sanitizeVoiceLocaleDefault(input, enabled) {
  const list = enabled.length > 0 ? enabled : [DEFAULT_VOICE_LOCALE_ID];
  if (isVoiceLocaleId(input) && list.includes(input)) return input;
  if (list.includes(DEFAULT_VOICE_LOCALE_ID)) return DEFAULT_VOICE_LOCALE_ID;
  return /** @type {VoiceLocaleId} */ (list[0]);
}

/**
 * @param {unknown} requested
 * @param {readonly string[]} enabled
 * @param {string} [fallback]
 */
export function resolveVoiceLocaleId(
  requested,
  enabled,
  fallback = DEFAULT_VOICE_LOCALE_ID
) {
  const list = enabled.length > 0 ? enabled : [DEFAULT_VOICE_LOCALE_ID];
  const defaultId = list.includes(fallback)
    ? fallback
    : list.includes(DEFAULT_VOICE_LOCALE_ID)
      ? DEFAULT_VOICE_LOCALE_ID
      : list[0];
  if (isVoiceLocaleId(requested) && list.includes(requested)) return requested;
  return /** @type {VoiceLocaleId} */ (defaultId);
}

/** @param {readonly string[]} enabled */
export function listPublicVoiceLocales(enabled) {
  return sanitizeEnabledVoiceLocales([...enabled]).map((id) => {
    const locale = CATALOG[id];
    return { id: locale.id, label: locale.label, nativeLabel: locale.nativeLabel };
  });
}

/** Instruction fragment for LLM / realtime voice system prompts. */
export function voiceLocaleReplyInstruction(id) {
  const locale = getVoiceLocale(id);
  if (locale.id === "en-US" || locale.id === "en-GB") {
    return `Reply in ${locale.replyLanguage} using a ${locale.accent}. Keep proper nouns (names, employers, product names) accurate.`;
  }
  if (locale.id === "ur-IN") {
    return `Reply only in Urdu (اردو) using Urdu/Nastaliq script and a ${locale.accent}. Never reply in Hindi and never use Devanagari script. Spoken Hindustani is not a reason to switch to Hindi — the member selected Urdu. Keep English proper nouns (names, employers, product names) accurate.`;
  }
  return `Reply in ${locale.replyLanguage} (${locale.nativeLabel}) using a ${locale.accent}. Keep English proper nouns (names, employers, certifications) accurate; do not invent translations for brand names.`;
}

const DIAGRAM_INTRO = {
  "en-US": "Here is the diagram for you to look at.",
  "en-GB": "Here is the diagram for you to look at.",
  "hi-IN": "यह आरेख आपके विश्लेषण के लिए है।",
  "te-IN": "మీ విశ్లేషణ కోసం ఈ రేఖాచిత్రం ఇక్కడ ఉంది.",
  "kn-IN": "ನಿಮ್ಮ ವಿಶ್ಲೇಷಣೆಗಾಗಿ ಈ ರೇಖಾಚಿತ್ರ ಇಲ್ಲಿದೆ.",
  "ta-IN": "உங்கள் பகுப்பாய்வுக்கான வரைபடம் இதோ.",
  "ur-IN": "یہ خاکہ آپ کے تجزیے کے لیے ہے۔",
  "ar-SA": "هذا المخطط لتحليله.",
};

/**
 * Short spoken line when a chart is on screen.
 * @param {string | null | undefined} id
 */
export function diagramVoiceIntro(id) {
  const locale = getVoiceLocale(id);
  return DIAGRAM_INTRO[locale.id] || DIAGRAM_INTRO["en-US"];
}

const ON_SCREEN = {
  "en-US": "The answer is on your screen.",
  "hi-IN": "जवाब आपकी स्क्रीन पर है।",
  "te-IN": "సమాధానం మీ స్క్రీన్‌పై ఉంది.",
  "kn-IN": "ಉತ್ತರ ನಿಮ್ಮ ಪರದೆಯ ಮೇಲಿದೆ.",
  "ta-IN": "பதில் உங்கள் திரையில் உள்ளது.",
  "ur-IN": "جواب آپ کی اسکرین پر ہے۔",
  "ar-SA": "الإجابة على شاشتك.",
};

/** Said instead of an answer with amounts, entries or people, for an app that does not ask for spoken amounts. */
export function onScreenVoiceLine(id) {
  return ON_SCREEN[getVoiceLocale(id).id] || ON_SCREEN["en-US"];
}

/** @param {string | null | undefined} id */
export function voiceLocaleNeedsTranslation(id) {
  const locale = getVoiceLocale(id);
  return locale.id !== "en-US" && locale.id !== "en-GB";
}