/**
 * Assistant Site Controls policy: defaults, sanitize, and public status slice.
 */

import {
  DEFAULT_VOICE_LOCALE_ID,
  sanitizeEnabledVoiceLocales,
  sanitizeVoiceLocaleDefault,
  VOICE_LOCALE_IDS,
} from "./voiceLocales.js";

export const CHAT_VOICE_LOCALES = [...VOICE_LOCALE_IDS];

export const ASSISTANT_ROLES = ["owner", "editor", "contributor", "viewer"];

const ROLE_CAP_KEYS = [
  "ask",
  "add",
  "edit",
  "delete",
  "categories",
  "escalate",
  "ledgerOps",
  "ownerAdmin",
];

const ROLE_CAP_ALIASES = {
  canAsk: "ask",
  canAdd: "add",
  canEdit: "edit",
  canDelete: "delete",
  canCategories: "categories",
  canEscalate: "escalate",
  canLedgerOps: "ledgerOps",
};

export const ASSISTANT_POLICY_CONSTRAINTS = {
  incidentMessageMaxLength: 300,
  maintenanceMessageMaxLength: 300,
  modelIdMaxLength: 64,
  memberIdMaxLength: 64,
  chatMaxQuestionsPerMemberMin: 1,
  chatMaxQuestionsPerMemberMax: 200,
  chatMaxLlmPerMemberMin: 0,
  chatMaxLlmPerMemberMax: 100,
  chatMaxLiveSessionsPerMemberMin: 0,
  chatMaxLiveSessionsPerMemberMax: 50,
  chatMaxVoiceTurnsPerMemberMin: 0,
  chatMaxVoiceTurnsPerMemberMax: 50,
  chatMaxVoiceRealtimeSessionsPerMemberMin: 0,
  chatMaxVoiceRealtimeSessionsPerMemberMax: 20,
  chatMaxVoiceRealtimeMinutesPerMemberMin: 0,
  chatMaxVoiceRealtimeMinutesPerMemberMax: 120,
  chatRateWindowHoursMin: 1,
  chatRateWindowHoursMax: 168,
};

const EMPTY_ROLE_CAPS = Object.fromEntries(ROLE_CAP_KEYS.map((k) => [k, false]));

function defaultRoleCaps({ owner = false, editor = false, contributor = false, viewer = false } = {}) {
  return {
    owner: {
      ...EMPTY_ROLE_CAPS,
      ask: true,
      add: true,
      edit: true,
      delete: true,
      categories: true,
      // Owners receive handoffs in the inbox — they do not escalate to themselves.
      escalate: false,
      ledgerOps: true,
      ownerAdmin: true,
      ...owner,
    },
    editor: {
      ...EMPTY_ROLE_CAPS,
      ask: true,
      add: true,
      escalate: true,
      ledgerOps: true,
      ...editor,
    },
    // Looks at Family like a Viewer; what they add goes in their own Daily.
    contributor: {
      ...EMPTY_ROLE_CAPS,
      ask: true,
      escalate: true,
      ...contributor,
    },
    viewer: {
      ...EMPTY_ROLE_CAPS,
      ask: true,
      escalate: true,
      ...viewer,
    },
  };
}

/** The chat services the owner can choose from, and the Claude models offered first to last. */
export const CHAT_PROVIDERS = ["grok", "claude"];
export const CLAUDE_MODELS = [
  ["claude-opus-5-5", "Opus 5.5, the best answers for the price"],
  ["claude-fable-5-2", "Fable 5.2, the most capable, costs twice Opus"],
  ["claude-fable-5-1", "Fable 5.1, earlier Fable"],
  ["claude-fable-5", "Fable 5, earlier Fable"],
  ["claude-opus-5", "Opus 5, earlier Opus"],
  ["claude-opus-4-8", "Opus 4.8, earlier Opus"],
  ["claude-opus-4-7", "Opus 4.7, earlier Opus"],
  ["claude-opus-4-6", "Opus 4.6, earlier Opus"],
  ["claude-sonnet-5-5", "Sonnet 5.5, half the price of Opus"],
  ["claude-sonnet-5", "Sonnet 5, earlier Sonnet"],
  ["claude-sonnet-4-6", "Sonnet 4.6, earlier Sonnet"],
  ["claude-haiku-5-5", "Haiku 5.5, the cheapest"],
];
export const DEFAULT_CLAUDE_MODEL = CLAUDE_MODELS[0][0];
/** xAI's text models, newest first. The server adds any newer one xAI lists. */
export const GROK_MODELS = [
  ["grok-4.7", "Grok 4.7, the most capable"],
  ["grok-4.6", "Grok 4.6, made for code"],
  ["grok-4.5", "Grok 4.5, earlier Grok"],
];
export const DEFAULT_GROK_MODEL = GROK_MODELS[0][0];

export const DEFAULT_ASSISTANT_POLICY = {
  enableAssistant: true,
  enableChatLlm: false,
  enableVoicePtt: false,
  enableVoiceS2s: false,
  enableLiveReplyInbox: true,
  chatShowSuggestions: true,
  chatOfferLiveAgent: true,
  chatMaxQuestionsPerMember: 40,
  chatMaxLlmPerMember: 10,
  chatMaxLiveSessionsPerMember: 5,
  chatMaxVoiceTurnsPerMember: 12,
  chatMaxVoiceRealtimeSessionsPerMember: 3,
  chatMaxVoiceRealtimeMinutesPerMember: 10,
  chatRateWindowHours: 24,
  chatProvider: "grok",
  /** When the first service cannot answer, ask the other one. */
  chatFallbackEnabled: true,
  chatLlmModel: "",
  chatClaudeModel: "",
  voiceSttModel: "",
  voiceTtsVoiceId: "",
  voiceRealtimeModel: "",
  chatVoiceLocalesEnabled: [...CHAT_VOICE_LOCALES],
  chatVoiceLocaleDefault: DEFAULT_VOICE_LOCALE_ID,
  roleDefaults: defaultRoleCaps(),
  memberOverrides: {},
  incidentMode: false,
  incidentMessage:
    "Something is being fixed. The assistant can do less for now.",
  maintenanceMode: false,
  maintenanceMessage:
    "Barakah is being looked after right now. The assistant may do less for a while.",
  alertEmailEnabled: true,
  alertEmailLiveAgent: true,
  alertEmailQuotaHit: true,
  alertEmailFailedWrite: true,
};

const PRIVATE_STATUS_KEYS = new Set([
  "chatProvider",
  "chatFallbackEnabled",
  "chatClaudeModel",
  "chatLlmModel",
  "voiceSttModel",
  "voiceTtsVoiceId",
  "voiceRealtimeModel",
  "alertEmailEnabled",
  "alertEmailLiveAgent",
  "alertEmailQuotaHit",
  "alertEmailFailedWrite",
  "memberOverrides",
  "roleDefaults",
]);

function clampString(value, maxLen) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function clampInt(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

/** Model / voice ids: letters, digits, `.` `_` `-` only. */
export function sanitizeModelId(value, maxLen = ASSISTANT_POLICY_CONSTRAINTS.modelIdMaxLength) {
  const raw = clampString(value, maxLen);
  return raw.replace(/[^a-zA-Z0-9._-]/g, "");
}

function sanitizeBoolean(value, fallback) {
  return typeof value === "boolean" ? value : fallback;
}

function sanitizeMemberId(raw) {
  const id = clampString(raw, ASSISTANT_POLICY_CONSTRAINTS.memberIdMaxLength);
  if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) return "";
  return id;
}

function sanitizeRoleCapsPartial(input, { allowOwnerAdmin, sparse = false } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return sparse ? {} : { ...EMPTY_ROLE_CAPS };
  }
  const out = sparse ? {} : { ...EMPTY_ROLE_CAPS };
  for (const key of ROLE_CAP_KEYS) {
    if (sparse && key === "ownerAdmin") continue;
    if (typeof input[key] === "boolean") {
      out[key] = input[key];
    }
  }
  for (const [alias, canonical] of Object.entries(ROLE_CAP_ALIASES)) {
    if (typeof input[alias] === "boolean") {
      out[canonical] = input[alias];
    }
  }
  if (sparse) {
    delete out.ownerAdmin;
  } else if (!allowOwnerAdmin) {
    out.ownerAdmin = false;
  }
  return out;
}

function sanitizeRoleDefaults(input) {
  const defaults = defaultRoleCaps();
  const raw = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const out = {};
  for (const role of ASSISTANT_ROLES) {
    const merged = {
      ...defaults[role],
      ...sanitizeRoleCapsPartial(raw[role], { allowOwnerAdmin: role === "owner" }),
    };
    if (role === "owner") {
      merged.ownerAdmin = true;
    } else {
      merged.ownerAdmin = false;
    }
    out[role] = merged;
  }
  return out;
}

function sanitizeMemberOverrides(input) {
  const raw = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const out = {};
  for (const [memberKey, capsRaw] of Object.entries(raw)) {
    const memberId = sanitizeMemberId(memberKey);
    if (!memberId) continue;
    const caps = sanitizeRoleCapsPartial(capsRaw, {
      allowOwnerAdmin: false,
      sparse: true,
    });
    if (Object.keys(caps).length > 0) {
      out[memberId] = caps;
    }
  }
  return out;
}

/**
 * Merge a partial policy patch onto stored policy (before sanitize).
 * Nested `roleDefaults` and `memberOverrides` merge per-key.
 * @param {unknown} stored
 * @param {unknown} partial
 */
export function mergeAssistantPolicyPartial(stored, partial) {
  const base = stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
  const patch = partial && typeof partial === "object" && !Array.isArray(partial) ? partial : {};
  const merged = { ...base, ...patch };

  if (
    patch.roleDefaults &&
    typeof patch.roleDefaults === "object" &&
    !Array.isArray(patch.roleDefaults)
  ) {
    merged.roleDefaults = { ...(base.roleDefaults || {}) };
    for (const role of ASSISTANT_ROLES) {
      const rolePatch = patch.roleDefaults[role];
      if (rolePatch && typeof rolePatch === "object" && !Array.isArray(rolePatch)) {
        merged.roleDefaults[role] = {
          ...(base.roleDefaults?.[role] || {}),
          ...rolePatch,
        };
      }
    }
  }

  if (
    patch.memberOverrides &&
    typeof patch.memberOverrides === "object" &&
    !Array.isArray(patch.memberOverrides)
  ) {
    merged.memberOverrides = { ...(base.memberOverrides || {}) };
    for (const [memberKey, caps] of Object.entries(patch.memberOverrides)) {
      if (caps && typeof caps === "object" && !Array.isArray(caps)) {
        merged.memberOverrides[memberKey] = {
          ...(base.memberOverrides?.[memberKey] || {}),
          ...caps,
        };
      }
    }
  }

  return merged;
}

/**
 * Deep-clamp a partial policy document onto defaults.
 * @param {unknown} input
 */
export function sanitizeAssistantPolicy(input) {
  const src = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const enabledLocales = sanitizeEnabledVoiceLocales(
    src.chatVoiceLocalesEnabled ?? DEFAULT_ASSISTANT_POLICY.chatVoiceLocalesEnabled,
  );

  return {
    enableAssistant: sanitizeBoolean(
      src.enableAssistant,
      DEFAULT_ASSISTANT_POLICY.enableAssistant,
    ),
    enableChatLlm: sanitizeBoolean(src.enableChatLlm, DEFAULT_ASSISTANT_POLICY.enableChatLlm),
    enableVoicePtt: sanitizeBoolean(src.enableVoicePtt, DEFAULT_ASSISTANT_POLICY.enableVoicePtt),
    enableVoiceS2s: sanitizeBoolean(src.enableVoiceS2s, DEFAULT_ASSISTANT_POLICY.enableVoiceS2s),
    enableLiveReplyInbox: sanitizeBoolean(
      src.enableLiveReplyInbox,
      DEFAULT_ASSISTANT_POLICY.enableLiveReplyInbox,
    ),
    chatShowSuggestions: sanitizeBoolean(
      src.chatShowSuggestions,
      DEFAULT_ASSISTANT_POLICY.chatShowSuggestions,
    ),
    chatOfferLiveAgent: sanitizeBoolean(
      src.chatOfferLiveAgent,
      DEFAULT_ASSISTANT_POLICY.chatOfferLiveAgent,
    ),
    chatMaxQuestionsPerMember: clampInt(
      src.chatMaxQuestionsPerMember,
      DEFAULT_ASSISTANT_POLICY.chatMaxQuestionsPerMember,
      ASSISTANT_POLICY_CONSTRAINTS.chatMaxQuestionsPerMemberMin,
      ASSISTANT_POLICY_CONSTRAINTS.chatMaxQuestionsPerMemberMax,
    ),
    chatMaxLlmPerMember: clampInt(
      src.chatMaxLlmPerMember,
      DEFAULT_ASSISTANT_POLICY.chatMaxLlmPerMember,
      ASSISTANT_POLICY_CONSTRAINTS.chatMaxLlmPerMemberMin,
      ASSISTANT_POLICY_CONSTRAINTS.chatMaxLlmPerMemberMax,
    ),
    chatMaxLiveSessionsPerMember: clampInt(
      src.chatMaxLiveSessionsPerMember,
      DEFAULT_ASSISTANT_POLICY.chatMaxLiveSessionsPerMember,
      ASSISTANT_POLICY_CONSTRAINTS.chatMaxLiveSessionsPerMemberMin,
      ASSISTANT_POLICY_CONSTRAINTS.chatMaxLiveSessionsPerMemberMax,
    ),
    chatMaxVoiceTurnsPerMember: clampInt(
      src.chatMaxVoiceTurnsPerMember,
      DEFAULT_ASSISTANT_POLICY.chatMaxVoiceTurnsPerMember,
      ASSISTANT_POLICY_CONSTRAINTS.chatMaxVoiceTurnsPerMemberMin,
      ASSISTANT_POLICY_CONSTRAINTS.chatMaxVoiceTurnsPerMemberMax,
    ),
    chatMaxVoiceRealtimeSessionsPerMember: clampInt(
      src.chatMaxVoiceRealtimeSessionsPerMember,
      DEFAULT_ASSISTANT_POLICY.chatMaxVoiceRealtimeSessionsPerMember,
      ASSISTANT_POLICY_CONSTRAINTS.chatMaxVoiceRealtimeSessionsPerMemberMin,
      ASSISTANT_POLICY_CONSTRAINTS.chatMaxVoiceRealtimeSessionsPerMemberMax,
    ),
    chatMaxVoiceRealtimeMinutesPerMember: clampInt(
      src.chatMaxVoiceRealtimeMinutesPerMember,
      DEFAULT_ASSISTANT_POLICY.chatMaxVoiceRealtimeMinutesPerMember,
      ASSISTANT_POLICY_CONSTRAINTS.chatMaxVoiceRealtimeMinutesPerMemberMin,
      ASSISTANT_POLICY_CONSTRAINTS.chatMaxVoiceRealtimeMinutesPerMemberMax,
    ),
    chatRateWindowHours: clampInt(
      src.chatRateWindowHours,
      DEFAULT_ASSISTANT_POLICY.chatRateWindowHours,
      ASSISTANT_POLICY_CONSTRAINTS.chatRateWindowHoursMin,
      ASSISTANT_POLICY_CONSTRAINTS.chatRateWindowHoursMax,
    ),
    chatProvider: CHAT_PROVIDERS.includes(src.chatProvider) ? src.chatProvider : DEFAULT_ASSISTANT_POLICY.chatProvider,
    chatFallbackEnabled: sanitizeBoolean(src.chatFallbackEnabled, DEFAULT_ASSISTANT_POLICY.chatFallbackEnabled),
    chatClaudeModel: sanitizeModelId(src.chatClaudeModel ?? DEFAULT_ASSISTANT_POLICY.chatClaudeModel),
    chatLlmModel: sanitizeModelId(
      src.chatLlmModel ?? DEFAULT_ASSISTANT_POLICY.chatLlmModel,
    ),
    voiceSttModel: sanitizeModelId(
      src.voiceSttModel ?? DEFAULT_ASSISTANT_POLICY.voiceSttModel,
    ),
    voiceTtsVoiceId: sanitizeModelId(
      src.voiceTtsVoiceId ?? DEFAULT_ASSISTANT_POLICY.voiceTtsVoiceId,
    ),
    voiceRealtimeModel: sanitizeModelId(
      src.voiceRealtimeModel ?? DEFAULT_ASSISTANT_POLICY.voiceRealtimeModel,
    ),
    chatVoiceLocalesEnabled: enabledLocales,
    chatVoiceLocaleDefault: sanitizeVoiceLocaleDefault(
      clampString(
        src.chatVoiceLocaleDefault ?? DEFAULT_ASSISTANT_POLICY.chatVoiceLocaleDefault,
        16,
      ) || DEFAULT_ASSISTANT_POLICY.chatVoiceLocaleDefault,
      enabledLocales,
    ),
    roleDefaults: sanitizeRoleDefaults(src.roleDefaults),
    memberOverrides: sanitizeMemberOverrides(src.memberOverrides),
    incidentMode: sanitizeBoolean(
      src.incidentMode,
      DEFAULT_ASSISTANT_POLICY.incidentMode,
    ),
    incidentMessage:
      clampString(
        src.incidentMessage ?? DEFAULT_ASSISTANT_POLICY.incidentMessage,
        ASSISTANT_POLICY_CONSTRAINTS.incidentMessageMaxLength,
      ) || DEFAULT_ASSISTANT_POLICY.incidentMessage,
    maintenanceMode: sanitizeBoolean(
      src.maintenanceMode,
      DEFAULT_ASSISTANT_POLICY.maintenanceMode,
    ),
    maintenanceMessage:
      clampString(
        src.maintenanceMessage ?? DEFAULT_ASSISTANT_POLICY.maintenanceMessage,
        ASSISTANT_POLICY_CONSTRAINTS.maintenanceMessageMaxLength,
      ) || DEFAULT_ASSISTANT_POLICY.maintenanceMessage,
    alertEmailEnabled: sanitizeBoolean(
      src.alertEmailEnabled,
      DEFAULT_ASSISTANT_POLICY.alertEmailEnabled,
    ),
    alertEmailLiveAgent: sanitizeBoolean(
      src.alertEmailLiveAgent,
      DEFAULT_ASSISTANT_POLICY.alertEmailLiveAgent,
    ),
    alertEmailQuotaHit: sanitizeBoolean(
      src.alertEmailQuotaHit,
      DEFAULT_ASSISTANT_POLICY.alertEmailQuotaHit,
    ),
    alertEmailFailedWrite: sanitizeBoolean(
      src.alertEmailFailedWrite,
      DEFAULT_ASSISTANT_POLICY.alertEmailFailedWrite,
    ),
  };
}

/**
 * The settings as they hold for one person. The words of a question go to an AI service only when the household has
 * smart answers on and this person said yes to it themselves (lib/smartAnswers.js). Anything but a plain yes is a no.
 * @param {{ smartAnswers?: boolean } | null | undefined} member
 * @param {unknown} policy
 */
export function policyFor(member, policy) {
  const clean = sanitizeAssistantPolicy(policy);
  return { ...clean, enableChatLlm: clean.enableChatLlm && member?.smartAnswers === true };
}

/**
 * Member-facing status slice (no secrets or owner-only alert routing).
 * @param {Record<string, unknown>} policy
 */
export function publicAssistantStatus(policy) {
  const base = sanitizeAssistantPolicy(policy);
  /** @type {Record<string, unknown>} */
  const out = { ...base };
  for (const key of PRIVATE_STATUS_KEYS) {
    delete out[key];
  }
  return out;
}

/**
 * Household-wide banner state for incident / maintenance lockdown.
 * Incident mode forces the maintenance banner copy (portfolio parity).
 * @param {unknown} policy
 * @returns {{
 *   active: boolean,
 *   kind: "incident" | "maintenance" | null,
 *   label: string,
 *   message: string,
 *   incidentMode: boolean,
 *   maintenanceMode: boolean,
 * }}
 */
export function siteLockdownBanner(policy) {
  const clean = sanitizeAssistantPolicy(policy);
  if (clean.incidentMode) {
    return {
      active: true,
      kind: "incident",
      label: "Something is being fixed",
      message: clean.incidentMessage || DEFAULT_ASSISTANT_POLICY.incidentMessage,
      incidentMode: true,
      maintenanceMode: true,
    };
  }
  if (clean.maintenanceMode) {
    return {
      active: true,
      kind: "maintenance",
      label: "Being looked after",
      message: clean.maintenanceMessage || DEFAULT_ASSISTANT_POLICY.maintenanceMessage,
      incidentMode: false,
      maintenanceMode: true,
    };
  }
  return {
    active: false,
    kind: null,
    label: "",
    message: "",
    incidentMode: false,
    maintenanceMode: false,
  };
}