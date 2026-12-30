import { createHash, randomBytes } from "node:crypto";
import { household, sql } from "../db.js";
import { opened, sealed } from "../vault.js";

const DEFAULT_TTL_MS = 10 * 60 * 1000;

/** Destructive draft actions require an exact typed confirmation token. */
const TYPED_CONFIRM_BY_ACTION = {
  reset_ledger: "RESET",
  restore_backup: "RESTORE",
  member_remove: "CONFIRM",
  member_revoke_sessions: "CONFIRM",
};

function stableIntentJson(intent) {
  return JSON.stringify(intent ?? {});
}

function draftChecksum({ id, memberId, intent }) {
  return createHash("sha256")
    .update(id)
    .update("\0")
    .update(memberId)
    .update("\0")
    .update(stableIntentJson(intent))
    .digest("hex");
}

function draftAction(intent) {
  if (!intent || typeof intent !== "object") return "";
  const action = intent.action;
  return typeof action === "string" ? action.trim() : "";
}

function requiredTypedConfirm(intent) {
  return TYPED_CONFIRM_BY_ACTION[draftAction(intent)] || "";
}

/**
 * @param {{ memberId: string, intent: object, ttlMs?: number }} params
 * @returns {Promise<{ id: string, checksum: string, expiresAt: string, intent: object }>}
 */
export async function createDraft({ memberId, intent, ttlMs = DEFAULT_TTL_MS } = {}) {
  const mid = String(memberId || "").trim().slice(0, 64);
  if (!mid) throw new Error("memberId required");
  const safeIntent = intent && typeof intent === "object" ? intent : {};
  const id = randomBytes(16).toString("hex");
  const checksum = draftChecksum({ id, memberId: mid, intent: safeIntent });
  const ttl = Math.max(60_000, Math.min(Number(ttlMs) || DEFAULT_TTL_MS, 60 * 60 * 1000));

  const rows = await sql(
    `insert into assistant_drafts (id, member_id, checksum, intent, expires_at, household_id)
     values ($1, $2, $3, $4::jsonb, now() + make_interval(secs => $5), $6)
     returning expires_at`,
    [id, mid, checksum, JSON.stringify(await sealed(`draft:${id}`, safeIntent)), Math.ceil(ttl / 1000), household()]
  );

  return {
    id,
    checksum,
    expiresAt: rows[0]?.expires_at
      ? new Date(rows[0].expires_at).toISOString()
      : new Date(Date.now() + ttl).toISOString(),
    intent: safeIntent,
  };
}

/**
 * Validate draft for confirm without deleting (apply/save should run before consume).
 * @param {{ id: string, checksum: string, memberId: string, typedConfirm?: string }} params
 * @returns {Promise<
 *   { ok: true, intent: object }
 *   | { ok: false, reason: string }
 * >}
 */
export async function validateDraftForConsume({ id, checksum, memberId, typedConfirm } = {}) {
  const draftId = String(id || "").trim();
  const sum = String(checksum || "").trim();
  const mid = String(memberId || "").trim().slice(0, 64);
  if (!draftId || !sum || !mid) return { ok: false, reason: "not_found" };

  const rows = await sql(
    `select member_id, checksum, intent, expires_at
     from assistant_drafts where household_id = $2 and id = $1`,
    [draftId, household()]
  );
  const row = rows[0];
  if (!row) return { ok: false, reason: "not_found" };
  if (String(row.member_id) !== mid) return { ok: false, reason: "member_mismatch" };
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await sql(`delete from assistant_drafts where household_id = $2 and id = $1`, [draftId, household()]);
    return { ok: false, reason: "expired" };
  }
  if (String(row.checksum) !== sum) return { ok: false, reason: "checksum_mismatch" };

  const intent = readIntent(draftId, row);

  const required = requiredTypedConfirm(intent);
  if (required) {
    const typed = typeof typedConfirm === "string" ? typedConfirm.trim() : "";
    if (!typed) return { ok: false, reason: "typed_confirm_required" };
    if (typed !== required) return { ok: false, reason: "typed_confirm_invalid" };
  }

  return { ok: true, intent };
}

function draftConfirmErrorResult(consumed) {
  const status =
    consumed.reason === "typed_confirm_required" || consumed.reason === "typed_confirm_invalid"
      ? 400
      : 404;
  const message =
    consumed.reason === "typed_confirm_required"
      ? "Typed confirmation required."
      : consumed.reason === "typed_confirm_invalid"
        ? "Typed confirmation did not match."
        : "Draft not found.";
  return { ok: false, status, message, reason: consumed.reason };
}

/**
 * @param {{ id: string, checksum: string, memberId: string, typedConfirm?: string }} params
 * @returns {Promise<
 *   { ok: true, intent: object }
 *   | { ok: false, reason: string }
 * >}
 */
export async function consumeDraft({ id, checksum, memberId, typedConfirm } = {}) {
  const validated = await validateDraftForConsume({ id, checksum, memberId, typedConfirm });
  if (!validated.ok) return validated;

  const draftId = String(id || "").trim();
  await sql(`delete from assistant_drafts where household_id = $2 and id = $1`, [draftId, household()]);
  return validated;
}

function readIntent(draftId, row) {
  return opened(`draft:${draftId}`, row.intent) || {};
}

/**
 * Atomically claim a draft for confirm (TOCTOU-safe). Validates typed confirm and membership first.
 * @param {{ id: string, checksum: string, memberId: string, typedConfirm?: string }} params
 * @returns {Promise<
 *   { ok: true, intent: object, expiresAt: string }
 *   | { ok: false, reason: string }
 * >}
 */
export async function claimDraft({ id, checksum, memberId, typedConfirm } = {}) {
  const validated = await validateDraftForConsume({ id, checksum, memberId, typedConfirm });
  if (!validated.ok) return validated;

  const draftId = String(id || "").trim();
  const sum = String(checksum || "").trim();
  const mid = String(memberId || "").trim().slice(0, 64);

  const rows = await sql(
    `delete from assistant_drafts
     where household_id = $4 and id = $1 and member_id = $2 and checksum = $3 and expires_at > now()
     returning intent, expires_at`,
    [draftId, mid, sum, household()]
  );
  if (!rows[0]) return { ok: false, reason: "not_found" };

  const intent = readIntent(draftId, rows[0]);
  const expiresAt = rows[0].expires_at
    ? new Date(rows[0].expires_at).toISOString()
    : new Date().toISOString();
  return { ok: true, intent, expiresAt };
}

/**
 * Restore a draft after a failed apply/save (best-effort).
 * @param {{ id: string, memberId: string, checksum: string, intent: object, expiresAt: string }} params
 */
export async function reinsertDraft({ id, memberId, checksum, intent, expiresAt } = {}) {
  const draftId = String(id || "").trim();
  const mid = String(memberId || "").trim().slice(0, 64);
  const sum = String(checksum || "").trim();
  if (!draftId || !mid || !sum) return { ok: false, reason: "invalid" };
  const safeIntent = intent && typeof intent === "object" ? intent : {};
  const exp =
    expiresAt instanceof Date
      ? expiresAt
      : new Date(String(expiresAt || Date.now() + DEFAULT_TTL_MS));
  if (Number.isNaN(exp.getTime())) return { ok: false, reason: "invalid_expires" };

  await sql(
    `insert into assistant_drafts (id, member_id, checksum, intent, expires_at, household_id)
     values ($1, $2, $3, $4::jsonb, $5, $6)
     on conflict (id) do update set
       member_id = excluded.member_id,
       checksum = excluded.checksum,
       intent = excluded.intent,
       expires_at = excluded.expires_at
     where assistant_drafts.household_id = excluded.household_id`,
    [draftId, mid, sum, JSON.stringify(await sealed(`draft:${draftId}`, safeIntent)), exp, household()]
  );
  return { ok: true };
}

export { draftConfirmErrorResult };

/**
 * Load a draft without consuming it (for permission checks before confirm).
 * @param {{ id: string, memberId: string }} params
 */
export async function loadDraft({ id, memberId } = {}) {
  const draftId = String(id || "").trim();
  const mid = String(memberId || "").trim().slice(0, 64);
  if (!draftId || !mid) return { ok: false, reason: "not_found" };
  const rows = await sql(
    `select member_id, checksum, intent, expires_at
     from assistant_drafts where household_id = $2 and id = $1`,
    [draftId, household()]
  );
  const row = rows[0];
  if (!row) return { ok: false, reason: "not_found" };
  if (String(row.member_id) !== mid) return { ok: false, reason: "member_mismatch" };
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    return { ok: false, reason: "expired" };
  }
  const intent = readIntent(draftId, row);
  return { ok: true, checksum: String(row.checksum), intent };
}

/**
 * @param {{ id: string, memberId: string }} params
 */
export async function cancelDraft({ id, memberId } = {}) {
  const draftId = String(id || "").trim();
  const mid = String(memberId || "").trim().slice(0, 64);
  if (!draftId || !mid) return { ok: false, reason: "not_found" };
  const rows = await sql(
    `delete from assistant_drafts where household_id = $3 and id = $1 and member_id = $2 returning id`,
    [draftId, mid, household()]
  );
  if (!rows[0]) return { ok: false, reason: "not_found" };
  return { ok: true };
}