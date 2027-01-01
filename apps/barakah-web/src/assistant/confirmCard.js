/** Destructive draft actions require an exact typed confirmation token (mirrors lib/assistant/drafts.js). */
const TYPED_CONFIRM_BY_ACTION = {
  reset_ledger: "RESET",
  restore_backup: "RESTORE",
  member_remove: "CONFIRM",
  member_revoke_sessions: "CONFIRM",
};

/**
 * @param {{ action?: string } | null | undefined} intent
 * @returns {string}
 */
export function typedConfirmTokenForIntent(intent) {
  const action = intent && typeof intent === "object" ? String(intent.action || "").trim() : "";
  return TYPED_CONFIRM_BY_ACTION[action] || "";
}

const RISK_BY_ACTION = {
  txn_add: "low",
  daily_txn_add: "low",
  daily_txn_edit: "medium",
  daily_txn_delete: "high",
  daily_budget_add: "low",
  daily_budget_set: "medium",
  daily_budget_clear: "high",
  category_add: "low",
  zakat_asset_add: "low",
  year_add: "low",
  backup_download: "low",
  export_trigger: "low",
  txn_edit: "medium",
  fx_set: "medium",
  fx_fetch: "medium",
  fx_freeze: "medium",
  zakat_asset_edit: "medium",
  bring_from_prior: "medium",
  invest_target_set: "medium",
  year_switch: "medium",
  invite_create: "medium",
  access_approve: "medium",
  access_deny: "medium",
  txn_delete: "high",
  category_remove: "high",
  year_delete: "high",
  zakat_asset_delete: "high",
  member_remove: "high",
  member_set_role: "high",
  member_revoke_sessions: "high",
  reset_ledger: "high",
  restore_backup: "high",
};

const RISK_COPY = {
  low: { emoji: "🟢", label: "Low risk", hint: "Adds something new. Easy to undo." },
  medium: { emoji: "🟠", label: "Medium risk", hint: "Changes existing data or access. Check the values." },
  high: { emoji: "🔴", label: "High risk", hint: "Deletes something or changes who can get in. Hard to undo." },
};

/**
 * Unknown actions are medium so nothing new ever looks safer than it is.
 * @param {{ action?: string } | null | undefined} intent
 * @returns {{ level: "low" | "medium" | "high", emoji: string, label: string, hint: string }}
 */
export function writeRiskForIntent(intent) {
  const action = intent && typeof intent === "object" ? String(intent.action || "").trim() : "";
  const level = RISK_BY_ACTION[action] || "medium";
  return { level, ...RISK_COPY[level] };
}

/**
 * The new intent after someone changes the Edit form.
 * @param {{ intent?: any, details?: { form?: Array<{ name: string, type: string, value: unknown }> } }} draft
 * @param {Record<string, string>} values
 */
export function intentWithEdits(draft, values) {
  const intent = { ...(draft?.intent || {}) };
  const payload = { ...(intent.payload || {}) };
  for (const field of draft?.details?.form || []) {
    const value = values[field.name];
    // Untouched fields stay out, so the server keeps what is already there.
    if (value == null || value === String(field.value ?? "")) continue;
    const next = field.type === "number" ? Number(value) : String(value).trim();
    // Which list a transaction belongs to sits beside its details.
    if (field.name === "kind") intent.kind = next;
    else payload[field.name] = next;
  }
  return { ...intent, payload };
}

function renderField(field, values, { escapeHtml: esc, escapeAttr }) {
  const value = String(values[field.name] ?? field.value ?? "");
  const name = escapeAttr(field.name);
  if (field.type === "select") {
    const option = (id, label) =>
      `<option value="${escapeAttr(id)}"${id === value ? " selected" : ""}>${esc(label)}</option>`;
    // An old import can carry a choice that is no longer offered.
    const known = field.options.some((o) => o.id === value);
    return `<label>${esc(field.label)}
        <select name="${name}">${known ? "" : option(value, "Keep as it is")}${field.options
          .map((o) => option(o.id, o.label))
          .join("")}</select>
      </label>`;
  }
  const extra = {
    number: 'type="number" inputmode="decimal" min="0.01" step="any"',
    date: 'type="date" required',
    email: 'type="email" inputmode="email" autocapitalize="off" spellcheck="false" maxlength="200"',
  }[field.type] || 'type="text" maxlength="120"';
  return `<label>${esc(field.label)}${field.optional ? " (optional)" : ""}
        <input name="${name}" ${extra} autocomplete="off" value="${escapeAttr(value)}" />
      </label>`;
}

function renderEditForm(form, values, esc) {
  return `<form class="assistant-confirm-form" data-assistant-edit-form="1" novalidate>
      ${form.map((field) => renderField(field, values, esc)).join("")}
      <div class="assistant-confirm-actions">
        <button type="button" class="ghost" data-assistant-edit-back="1">Back</button>
        <button type="submit" class="primary">Update</button>
      </div>
    </form>`;
}

/**
 * @param {{
 *   id: string,
 *   checksum: string,
 *   preview?: string,
 *   intent?: { action?: string },
 *   details?: { title: string, rows: Array<{ label: string, value: string, was?: string }>, form?: Array<object> },
 * }} draft
 * @param {{ escapeHtml: (s: string) => string, escapeAttr: (s: string) => string }} esc
 * @param {{ editing?: boolean, values?: Record<string, string>, error?: string, busy?: string }} [view]
 */
export function renderAssistantConfirmCard(draft, { escapeHtml, escapeAttr }, view = {}) {
  const esc = escapeHtml;
  const escAttr = escapeAttr;
  const id = escAttr(String(draft.id || ""));
  const checksum = escAttr(String(draft.checksum || ""));
  const typed = typedConfirmTokenForIntent(draft.intent);
  const risk = writeRiskForIntent(draft.intent);
  const typedBlock = typed
    ? `<label class="assistant-confirm-typed">
        <span class="muted">Type <strong>${esc(typed)}</strong> to confirm</span>
        <input type="text" data-assistant-typed-confirm="1" autocomplete="off" spellcheck="false" placeholder="${escAttr(typed)}" />
      </label>`
    : "";
  const details = draft.details;
  const summary = details
    ? `<p class="assistant-confirm-title">${esc(details.title)}</p>
    ${
      view.editing
        ? ""
        : `<dl class="assistant-confirm-rows">${details.rows
            .map(
              (r) =>
                `<div${r.label === "Amount" ? ' class="is-amount"' : ""}><dt>${esc(r.label)}</dt><dd>${r.was != null ? `<del>${esc(r.was)}</del> ` : ""}${esc(r.value)}</dd></div>`
            )
            .join("")}</dl>`
    }`
    : `<p class="assistant-confirm-preview">${esc(String(draft.preview || "Review this change before confirming."))}</p>`;
  const off = view.busy ? " disabled" : "";
  const body =
    view.editing && details?.form
      ? renderEditForm(details.form, view.values || {}, { escapeHtml, escapeAttr })
      : `${typedBlock}
    <div class="assistant-confirm-actions">
      <button type="button" class="ghost" data-assistant-cancel="1"${off}>Cancel</button>
      ${details?.form ? `<button type="button" class="ghost" data-assistant-edit="1"${off}>Change</button>` : ""}
      <button type="button" class="primary${risk.level === "high" ? " danger" : ""}" data-assistant-confirm="1"${off}>${view.busy ? esc(view.busy) : "Confirm"}</button>
    </div>`;

  return `<div class="assistant-confirm-card assistant-confirm-card--risk-${risk.level}" data-assistant-confirm-card="1" data-assistant-risk="${risk.level}" data-assistant-draft-id="${id}" data-assistant-draft-checksum="${checksum}">
    <div class="assistant-confirm-risk" role="note">
      <span class="assistant-confirm-risk-badge"><span aria-hidden="true">${risk.emoji}</span> ${esc(risk.label)}</span>
      <span class="assistant-confirm-risk-hint">${esc(risk.hint)}</span>
    </div>
    ${summary}
    ${view.error ? `<p class="warn" role="alert">${esc(view.error)}</p>` : ""}
    ${body}
  </div>`;
}
