import {
  ASSISTANT_POLICY_CONSTRAINTS,
  ASSISTANT_ROLES,
  CHAT_VOICE_LOCALES,
} from "../../lib/assistant/policy.js";
import { getVoiceLocale } from "../../lib/assistant/voiceLocales.js";
import { editsFamily } from "../roles.js";
import { changesOn } from "./changes.js";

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

/** While the assistant changes nothing, there is nothing to choose about changes. What was chosen before is kept. */
const shownCaps = () => (changesOn() ? ROLE_CAP_KEYS : ["ask", "escalate"]);

const ROLE_CAP_LABELS = {
  ask: "Ask questions",
  add: "Add transactions",
  edit: "Change transactions",
  delete: "Delete transactions",
  categories: "Change categories",
  escalate: "Ask the household owner",
  ledgerOps: "Years, rate and zakat",
  ownerAdmin: "Invites, backup and reset",
};

/** What a household's owner still switches; the main features, limits and languages are the Barakah admin's. */
const HOUSEHOLD_TOGGLES = ["enableLiveReplyInbox", "chatShowSuggestions", "chatOfferLiveAgent"];
const OWNER_DECIDES = "The Barakah admin decides which assistant features your household has, how much each person can use, and its languages.";

const FEATURE_TOGGLES = [
  {
    key: "enableAssistant",
    label: "Assistant",
    desc: "Everything below needs this.",
  },
  {
    key: "enableChatLlm",
    label: "Smart answers",
    desc: "Grok or Claude reads most of what people ask, so Barakah understands more ways of asking. Each person must also turn it on. Amounts and the names of your household are hidden first.",
  },
  {
    key: "enableVoicePtt",
    label: "Ask aloud",
    desc: "Speak a question, hear the answer.",
  },
  {
    key: "enableVoiceS2s",
    label: "Live talk",
    desc: "A spoken conversation. Costs the most.",
  },
  {
    key: "enableLiveReplyInbox",
    label: "Chats with you",
    desc: "Family members can reach you, and you can reply in Messages.",
  },
  {
    key: "chatShowSuggestions",
    label: "Suggested questions",
    desc: "Examples to tap when the assistant opens.",
  },
  {
    key: "chatOfferLiveAgent",
    label: "Offer you when unsure",
    desc: "The assistant suggests a chat with you.",
  },
];

const QUOTA_FIELDS = [
  {
    key: "chatMaxQuestionsPerMember",
    label: "Questions",
    minKey: "chatMaxQuestionsPerMemberMin",
    maxKey: "chatMaxQuestionsPerMemberMax",
  },
  {
    key: "chatMaxLlmPerMember",
    label: "Smart answers",
    minKey: "chatMaxLlmPerMemberMin",
    maxKey: "chatMaxLlmPerMemberMax",
  },
  {
    key: "chatMaxLiveSessionsPerMember",
    label: "Chats with you",
    minKey: "chatMaxLiveSessionsPerMemberMin",
    maxKey: "chatMaxLiveSessionsPerMemberMax",
  },
  {
    key: "chatMaxVoiceTurnsPerMember",
    label: "Questions aloud",
    minKey: "chatMaxVoiceTurnsPerMemberMin",
    maxKey: "chatMaxVoiceTurnsPerMemberMax",
  },
  {
    key: "chatMaxVoiceRealtimeSessionsPerMember",
    label: "Live talks",
    minKey: "chatMaxVoiceRealtimeSessionsPerMemberMin",
    maxKey: "chatMaxVoiceRealtimeSessionsPerMemberMax",
  },
  {
    key: "chatMaxVoiceRealtimeMinutesPerMember",
    label: "Live talk minutes",
    minKey: "chatMaxVoiceRealtimeMinutesPerMemberMin",
    maxKey: "chatMaxVoiceRealtimeMinutesPerMemberMax",
  },
  {
    key: "chatRateWindowHours",
    label: "Starts again after, in hours",
    minKey: "chatRateWindowHoursMin",
    maxKey: "chatRateWindowHoursMax",
  },
];

const ALERT_TOGGLES = [
  { key: "alertEmailEnabled", label: "Email me", desc: "Sent to the owner email set where the app is hosted." },
  { key: "alertEmailLiveAgent", label: "Someone asks for me", desc: "" },
  { key: "alertEmailQuotaHit", label: "Someone reaches a limit", desc: "" },
  { key: "alertEmailFailedWrite", label: "A change could not be saved", desc: "" },
];

function boolAttr(checked) {
  return checked ? "checked" : "";
}

/** The list a service offers, with a saved model it no longer lists kept at the end so nothing changes by itself. */
export function modelChoices(list, saved) {
  const all = Array.isArray(list) && list.length ? list.filter((m) => Array.isArray(m) && typeof m[0] === "string") : [];
  return saved && !all.some(([id]) => id === saved) ? [...all, [saved, `${saved} (saved)`]] : all;
}

/** Words for something the Barakah admin has not made available to this household. */
const NOT_OFFERED = "Not available for your household. The Barakah admin decides this.";

function renderToggleGrid(toggles, policy, esc, allowed = null) {
  return toggles
    .map((item) => {
      const offered = allowed?.features?.[item.key] !== false;
      return `<label class="assistant-toggle-row${offered ? "" : " is-locked"}">
        <span class="assistant-toggle-copy">
          <span class="assistant-toggle-title">${esc(item.label)}</span>
          <span class="muted assistant-toggle-desc">${esc(offered ? item.desc || "" : NOT_OFFERED)}</span>
        </span>
        <input type="checkbox" data-assistant-toggle="${esc(item.key)}" ${boolAttr(offered && Boolean(policy[item.key]))} ${offered ? "" : 'disabled aria-disabled="true"'} />
      </label>`;
    })
    .join("");
}

const roleName = (role) => String(role).charAt(0).toUpperCase() + String(role).slice(1);

function renderRoleMatrix(policy, esc) {
  const header = `<tr><th scope="col">What they can do</th>${ASSISTANT_ROLES.map(
    (role) => `<th scope="col">${esc(roleName(role))}</th>`
  ).join("")}</tr>`;
  const rows = shownCaps().map((cap) => {
    const cells = ASSISTANT_ROLES.map((role) => {
      const caps = policy.roleDefaults?.[role] || {};
      const on = Boolean(caps[cap]);
      // A role that only looks at Family cannot be given more through the assistant; the server refuses it too.
      const never = (cap === "ownerAdmin" && role !== "owner") || (!editsFamily(role) && ["add", "edit", "delete", "categories", "ledgerOps"].includes(cap));
      const disabled = never ? "disabled" : "";
      const checked = never ? "" : boolAttr(on);
      return `<td class="assistant-perm-cell" data-role-label="${esc(roleName(role))}">
        <label class="assistant-perm-hit"><input type="checkbox" data-assistant-perm-matrix="1" data-assistant-role="${esc(role)}" data-assistant-cap="${esc(cap)}" aria-label="${esc(`${ROLE_CAP_LABELS[cap] || cap}: ${roleName(role)}`)}" ${checked} ${disabled} /></label>
      </td>`;
    });
    return `<tr><th scope="row">${esc(ROLE_CAP_LABELS[cap] || cap)}</th>${cells.join("")}</tr>`;
  }).join("");
  return `<div class="table-wrap assistant-perm-wrap"><table class="assistant-perm-table"><thead>${header}</thead><tbody>${rows}</tbody></table></div>`;
}

function renderMemberOverrideSection(policy, members, esc, escAttr) {
  const editable = members.filter((m) => m.role !== "owner");
  const options = editable
    .map(
      (m) =>
        `<option value="${escAttr(m.id)}" data-member-role="${escAttr(m.role)}">${esc(m.name || m.email || m.id)} · ${esc(m.role)}</option>`
    )
    .join("");
  const firstId = editable[0]?.id || "";
  const selectedCaps = firstId ? policy.memberOverrides?.[firstId] || {} : {};
  const capToggles = shownCaps().filter((k) => k !== "ownerAdmin")
    .map((cap) => {
      const roleDefault = editable[0]
        ? Boolean(policy.roleDefaults?.[editable[0].role]?.[cap])
        : false;
      const overrideVal = selectedCaps[cap];
      const checked =
        typeof overrideVal === "boolean" ? overrideVal : roleDefault;
      return `<label class="assistant-toggle-row">
        <span class="assistant-toggle-title">${esc(ROLE_CAP_LABELS[cap] || cap)}</span>
        <input type="checkbox" data-assistant-override-cap="${esc(cap)}" ${boolAttr(checked)} />
      </label>`;
    })
    .join("");
  return `<div class="field">
      <label>Person</label>
      <select data-assistant-override-member="1">${options}</select>
    </div>
    <div class="assistant-override-caps" data-assistant-override-caps="1">${capToggles}</div>
    <p class="muted assistant-override-hint">Changes here are for this person only. Invites, backup and starting over stay with the Owner.</p>`;
}

/**
 * @param {import("../../lib/assistant/policy.js").AssistantPolicy} policy
 * @param {Array<{id:string,name?:string,email?:string,role:string}>} members
 * @param {{ escapeHtml: (s:string)=>string, escapeAttr: (s:string)=>string, cloudBusy?: boolean }} opts
 */
export function renderAssistantSiteControls(policy, members, opts) {
  const esc = opts.escapeHtml;
  const escAttr = opts.escapeAttr;
  const busy = opts.cloudBusy ? "disabled" : "";
  const allowed = opts.allowed || null;
  const offeredLocales = allowed?.languages ? CHAT_VOICE_LOCALES.filter((loc) => allowed.languages.includes(loc)) : CHAT_VOICE_LOCALES;
  const enabledLocales = new Set(policy.chatVoiceLocalesEnabled || CHAT_VOICE_LOCALES);
  const localeChecks = offeredLocales.map(
    (loc) => `<label class="assistant-locale-chip">
      <input type="checkbox" data-assistant-locale="${escAttr(loc)}" ${boolAttr(enabledLocales.has(loc))} />
      <span>${esc(getVoiceLocale(loc)?.label || loc)}</span>
    </label>`
  ).join("");
  const defaultOptions = offeredLocales.filter((loc) => enabledLocales.has(loc))
    .map(
      (loc) =>
        `<option value="${escAttr(loc)}" ${policy.chatVoiceLocaleDefault === loc ? "selected" : ""}>${esc(getVoiceLocale(loc)?.label || loc)}</option>`
    )
    .join("");

  const parts = {
    features: () => `<div class="summary-block">
        <h3>Options</h3>
        <p class="muted">${esc(OWNER_DECIDES)}</p>
        <div class="assistant-toggle-grid">${renderToggleGrid(FEATURE_TOGGLES.filter((t) => HOUSEHOLD_TOGGLES.includes(t.key)), policy, esc, allowed)}</div>
      </div>`,
    limits: () => `<div class="summary-block">
        <h3>Limits</h3>
        <p class="muted">How many each person can use before the count starts again. The Barakah admin sets the most for each.</p>
        <div class="fields-grid stack-mt-10">
          ${QUOTA_FIELDS.map((q) => {
            const min = ASSISTANT_POLICY_CONSTRAINTS[q.minKey];
            const cap = q.key === "chatRateWindowHours" ? null : allowed?.caps?.[q.key];
            const max = Math.min(ASSISTANT_POLICY_CONSTRAINTS[q.maxKey], cap ?? Infinity);
            const fixed = q.key === "chatRateWindowHours" && allowed?.resetHours;
            const id = `quota-${q.key}`;
            const hint = fixed ? `Set by the Barakah admin to ${allowed.resetHours} hours.` : cap !== null && cap !== undefined ? `Up to ${cap}.` : "";
            return `<div class="field">
              <label for="${escAttr(id)}">${esc(q.label)}</label>
              <input id="${escAttr(id)}" type="number" inputmode="numeric" data-assistant-quota="${escAttr(q.key)}" min="${min}" max="${max}" value="${escAttr(String(fixed ? allowed.resetHours : policy[q.key] ?? ""))}" ${fixed ? "disabled" : ""} ${hint ? `aria-describedby="${escAttr(id)}-hint"` : ""} />
              ${hint ? `<span class="muted s-hint" id="${escAttr(id)}-hint">${esc(hint)}</span>` : ""}
            </div>`;
          }).join("")}
        </div>
      </div>`,
    voice: () => `<div class="summary-block">
        <h3>Languages to speak</h3>
        ${allowed?.languages ? '<p class="muted">The Barakah admin chooses which languages your household can use.</p>' : ""}
        <div class="assistant-locale-grid">${localeChecks}</div>
        <div class="field stack-mt-10">
          <label>Starts in</label>
          <select data-assistant-locale-default="1">${defaultOptions}</select>
        </div>
      </div>`,
    permissions: () => `<div class="summary-block">
        <h3>What each role can do</h3>
        <p class="muted">${esc(OWNER_DECIDES)}</p>
        ${changesOn() ? `<p class="muted">Through the assistant. Changes always wait for a yes.</p>` : ""}
        ${renderRoleMatrix(policy, esc)}
      </div>
<div class="summary-block">
        <h3>For one person</h3>
        ${renderMemberOverrideSection(policy, members, esc, escAttr)}
      </div>`,
    emails: () => `<div class="summary-block">
        <h3>Email alerts</h3>
        <div class="assistant-toggle-grid">${ALERT_TOGGLES.map(
          (item) => `<label class="assistant-toggle-row">
        <span class="assistant-toggle-copy">
          <span class="assistant-toggle-title">${esc(item.label)}</span>
          ${item.desc ? `<span class="muted assistant-toggle-desc">${esc(item.desc)}</span>` : ""}
        </span>
        <input type="checkbox" data-assistant-alert="${esc(item.key)}" ${boolAttr(Boolean(policy[item.key]))} />
      </label>`
        ).join("")}</div>
      </div>`,
  };
  // One page at a time. What is not on the page is not in the save either.
  return `<div class="card section panel-card assistant-site-controls" data-assistant-site-controls="1">${(({ features: parts.features, permissions: parts.permissions, emails: parts.emails })[opts.part] || parts.permissions)()}</div>
    <div class="s-save" ${opts.unsaved ? "" : "hidden"} data-assistant-save><p class="muted" role="status" data-assistant-unsaved>${opts.unsaved ? "Not saved yet" : "Changes apply to everyone once you save."}</p>
      <button type="button" data-action="assistant-policy-reload" ${busy}>Undo changes</button>
      <button type="button" class="primary" data-action="assistant-policy-save" ${busy}>Save</button></div>`;
}

/**
 * Build a partial policy patch from a mounted Site Controls card.
 * @param {ParentNode} root
 */
export function assistantPolicyPatchFromDom(root) {
  const panel = root.querySelector?.('[data-assistant-site-controls="1"]') || root;
  const patch = {};

  // A locked control is the Barakah admin's to set: leave the household's own choice as it was.
  panel.querySelectorAll("[data-assistant-toggle]").forEach((el) => {
    const key = el.getAttribute("data-assistant-toggle");
    if (key && !el.disabled) patch[key] = el.checked;
  });

  panel.querySelectorAll("[data-assistant-quota]").forEach((el) => {
    const key = el.getAttribute("data-assistant-quota");
    if (!key || el.disabled) return;
    const n = Number(el.value);
    if (Number.isFinite(n)) patch[key] = n;
  });

  panel.querySelectorAll("[data-assistant-alert]").forEach((el) => {
    const key = el.getAttribute("data-assistant-alert");
    if (key) patch[key] = el.checked;
  });

  const locales = [];
  panel.querySelectorAll("[data-assistant-locale]").forEach((el) => {
    if (el.checked) locales.push(el.getAttribute("data-assistant-locale"));
  });
  if (panel.querySelector("[data-assistant-locale]")) patch.chatVoiceLocalesEnabled = locales.filter(Boolean);

  const defaultLoc = panel.querySelector('[data-assistant-locale-default="1"]');
  if (defaultLoc?.value) patch.chatVoiceLocaleDefault = defaultLoc.value;

  const roleDefaults = {};
  panel.querySelectorAll("[data-assistant-perm-matrix]").forEach((el) => {
    const role = el.getAttribute("data-assistant-role");
    const cap = el.getAttribute("data-assistant-cap");
    if (!role || !cap || el.disabled) return;
    if (!roleDefaults[role]) roleDefaults[role] = {};
    roleDefaults[role][cap] = el.checked;
  });
  if (Object.keys(roleDefaults).length) patch.roleDefaults = roleDefaults;

  const overridesTouched =
    panel.getAttribute("data-assistant-overrides-touched") === "1";
  if (overridesTouched) {
    const memberSelect = panel.querySelector('[data-assistant-override-member="1"]');
    const memberId = memberSelect?.value;
    const memberRole =
      memberSelect?.selectedOptions?.[0]?.getAttribute("data-member-role") || "viewer";
    const roleBase = roleDefaults[memberRole] || {};
    const sparseCaps = {};
    panel.querySelectorAll("[data-assistant-override-cap]").forEach((el) => {
      const cap = el.getAttribute("data-assistant-override-cap");
      if (!cap) return;
      const checked = el.checked;
      const defaultVal = Boolean(roleBase[cap]);
      if (checked !== defaultVal) sparseCaps[cap] = checked;
    });
    if (memberId && Object.keys(sparseCaps).length) {
      patch.memberOverrides = { [memberId]: sparseCaps };
    }
  }

  return patch;
}

/** Sync override cap checkboxes when the member select changes (call from main.js). */
export function syncAssistantOverrideCapsUi(panel, policy, members = []) {
  if (!panel || !policy) return;
  const memberId = panel.querySelector('[data-assistant-override-member="1"]')?.value;
  const memberMeta = members.find((m) => m.id === memberId);
  const role = memberMeta?.role || "viewer";
  const overrides = policy.memberOverrides?.[memberId] || {};
  const roleBase = policy.roleDefaults?.[role] || {};
  panel.querySelectorAll("[data-assistant-override-cap]").forEach((el) => {
    const cap = el.getAttribute("data-assistant-override-cap");
    if (!cap) return;
    const val = typeof overrides[cap] === "boolean" ? overrides[cap] : Boolean(roleBase[cap]);
    el.checked = val;
  });
}