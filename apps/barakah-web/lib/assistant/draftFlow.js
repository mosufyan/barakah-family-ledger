import { alertLedgerChange } from "../pushEvents.js";
import { appendAssistantAudit } from "./audit.js";
import {
  applyAdminIntent,
  canConfirmAdminIntent,
  describeAdminIntent,
  validateAdminIntent,
} from "./adminTools.js";
import { maybeAlertFailedWrite } from "./alerts.js";
import {
  claimDraft,
  createDraft,
  draftConfirmErrorResult,
  loadDraft,
  reinsertDraft,
} from "./drafts.js";
import { saveLedgerFromAssistant } from "./ledgerPersist.js";
import {
  applyWriteIntent,
  canConfirmWriteIntent,
  ownerOnly,
  gateAssistantWrites,
  validateWriteIntent,
} from "./ledgerWrite.js";
import { VIEWER_WRITE_MESSAGE, memberCanProposeLedgerWrites } from "./permissions.js";
import { sanitizeLedgerForCloud } from "../ledgerCloud.js";
import { readLedgerRow } from "../ledgerStore.js";

/** Someone who may change nothing is told so in the same words everywhere; others hear that this one change is not theirs. */
function refused(member, policy, action) {
  const message = ownerOnly(action) && memberCanProposeLedgerWrites(member, policy)
    ? `Only the household owner can ${action === "year_delete" ? "delete a year" : "set or freeze a year's exchange rate"}.`
    : memberCanProposeLedgerWrites(member, policy) ? "You do not have permission for this change." : VIEWER_WRITE_MESSAGE;
  return { ok: false, status: 403, message };
}

async function loadLedgerRow() {
  const row = await readLedgerRow();
  return {
    ledger: sanitizeLedgerForCloud(row.payload || {}),
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
  };
}

/**
 * @param {{
 *   member: { id?: string, role?: string },
 *   policy: unknown,
 *   intent: object,
 * }} params
 */
export async function proposeAssistantWriteDraft({ member, policy, intent } = {}) {
  const gate = gateAssistantWrites({ member, policy });
  if (!gate.ok) return { ok: false, status: gate.status, message: gate.message };

  const action = String(intent?.action || "").trim();
  if (!canConfirmWriteIntent(gate.caps, action)) {
    return refused(member, policy, action);
  }

  const { ledger } = await loadLedgerRow();
  const valid = validateWriteIntent(intent, { ledger });
  if (!valid.ok) return { ok: false, status: 400, message: valid.error };

  const draft = await createDraft({
    memberId: member.id,
    intent,
  });

  return {
    ok: true,
    draft: {
      ...draft,
      preview: valid.preview,
      ...(valid.details ? { details: valid.details } : {}),
    },
  };
}

/**
 * @param {{
 *   member: { id?: string, role?: string },
 *   policy: unknown,
 *   id: string,
 *   checksum: string,
 *   typedConfirm?: string,
 *   expectedUpdatedAt?: string | null,
 * }} params
 */
export async function confirmAssistantWriteDraft({
  member,
  policy,
  id,
  checksum,
  typedConfirm,
  expectedUpdatedAt,
} = {}) {
  const gate = gateAssistantWrites({ member, policy });
  if (!gate.ok) return { ok: false, status: gate.status, message: gate.message };

  const peek = await loadDraft({ id, memberId: member.id });
  if (!peek.ok) {
    const message =
      peek.reason === "expired"
        ? "This draft expired. Propose the change again."
        : "Draft not found.";
    return { ok: false, status: 404, message, reason: peek.reason };
  }
  if (String(peek.checksum) !== String(checksum || "").trim()) {
    return { ok: false, status: 404, message: "That card changed. Ask again for a new one.", reason: "checksum_mismatch" };
  }

  let intent = peek.intent;
  const action = String(intent?.action || "").trim();
  if (!canConfirmWriteIntent(gate.caps, action)) {
    return refused(member, policy, action);
  }

  const claimed = await claimDraft({
    id,
    checksum,
    memberId: member.id,
    typedConfirm,
  });
  if (!claimed.ok) {
    return draftConfirmErrorResult(claimed);
  }
  intent = claimed.intent;

  const failAfterClaim = async (result) => {
    await reinsertDraft({
      id,
      memberId: member.id,
      checksum,
      intent: claimed.intent,
      expiresAt: claimed.expiresAt,
    });
    void maybeAlertFailedWrite({
      policy,
      member,
    });
    return result;
  };

  let applied;
  let saved;
  try {
    const { ledger, updatedAt: baseUpdatedAt } = await loadLedgerRow();
    const valid = validateWriteIntent(intent, { ledger });
    if (!valid.ok) {
      return failAfterClaim({ ok: false, status: 400, message: valid.error });
    }

    applied = await applyWriteIntent(ledger, intent, { newId: `card-${id}` });
    if (!applied.ok) {
      return failAfterClaim({ ok: false, status: 400, message: applied.error });
    }

    if (applied.already) {
      // The first try was saved, but nothing after it ran: write down now that it was confirmed.
      await appendAssistantAudit({ memberId: member.id, action: "draft_confirmed", summary: applied.summary, meta: { draftId: id, intentAction: action } });
      return { ok: true, summary: applied.summary, updatedAt: baseUpdatedAt, ledger };
    }

    saved = await saveLedgerFromAssistant({
      ledger: applied.ledger,
      memberId: member.id,
      expectedUpdatedAt,
      baseUpdatedAt,
    });
    if (!saved.ok) {
      const err = {
        ok: false,
        status: saved.status || 500,
        message: saved.message || "Could not save that change. Try again.",
        conflict: Boolean(saved.conflict),
        ledger: saved.ledger,
        updatedAt: saved.updatedAt,
        updatedBy: saved.updatedBy,
      };
      return failAfterClaim(err);
    }
  } catch (reason) {
    // The save may or may not have gone through. The card stays, and confirming it again adds nothing twice.
    await failAfterClaim(null).catch(() => {});
    throw reason;
  }

  await alertLedgerChange({ member, before: saved.before, after: saved.ledger });
  await appendAssistantAudit({
    memberId: member.id,
    action: "draft_confirmed",
    summary: applied.summary,
    meta: { draftId: id, intentAction: action },
  });

  return {
    ok: true,
    summary: applied.summary,
    updatedAt: saved.updatedAt,
    ledger: saved.ledger,
  };
}

/**
 * @param {{
 *   member: { id?: string, role?: string, email?: string, name?: string },
 *   policy: unknown,
 *   intent: object,
 * }} params
 */
export async function proposeAssistantAdminDraft({ member, policy, intent } = {}) {
  const gate = gateAssistantWrites({ member, policy });
  if (!gate.ok) return { ok: false, status: gate.status, message: gate.message };

  const action = String(intent?.action || "").trim();
  if (!canConfirmAdminIntent(gate.caps, action)) {
    return refused(member, policy, action);
  }

  const { ledger } = await loadLedgerRow();
  const valid = validateAdminIntent(intent, { member, ledger });
  if (!valid.ok) return { ok: false, status: 400, message: valid.error };
  const card = await describeAdminIntent(intent, { ledger, member });
  if (!card.ok) return { ok: false, status: 404, message: card.error };

  const draft = await createDraft({
    memberId: member.id,
    intent,
  });

  return {
    ok: true,
    draft: {
      ...draft,
      preview: card.preview || valid.preview,
      ...(card.details ? { details: card.details } : {}),
    },
  };
}

/**
 * @param {{
 *   member: { id?: string, role?: string, email?: string, name?: string },
 *   policy: unknown,
 *   id: string,
 *   checksum: string,
 *   typedConfirm?: string,
 *   expectedUpdatedAt?: string | null,
 *   keepSession?: string | null,
 * }} params
 */
export async function confirmAssistantAdminDraft({
  member,
  policy,
  id,
  checksum,
  typedConfirm,
  expectedUpdatedAt,
  keepSession = null,
} = {}) {
  const gate = gateAssistantWrites({ member, policy });
  if (!gate.ok) return { ok: false, status: gate.status, message: gate.message };

  const peek = await loadDraft({ id, memberId: member.id });
  if (!peek.ok) {
    const message =
      peek.reason === "expired"
        ? "This draft expired. Propose the change again."
        : "Draft not found.";
    return { ok: false, status: 404, message, reason: peek.reason };
  }
  if (String(peek.checksum) !== String(checksum || "").trim()) {
    return { ok: false, status: 404, message: "That card changed. Ask again for a new one.", reason: "checksum_mismatch" };
  }

  let intent = peek.intent;
  const action = String(intent?.action || "").trim();
  if (!canConfirmAdminIntent(gate.caps, action)) {
    return refused(member, policy, action);
  }

  const claimed = await claimDraft({
    id,
    checksum,
    memberId: member.id,
    typedConfirm,
  });
  if (!claimed.ok) {
    return draftConfirmErrorResult(claimed);
  }
  intent = claimed.intent;

  const failAfterClaim = async (result) => {
    await reinsertDraft({
      id,
      memberId: member.id,
      checksum,
      intent: claimed.intent,
      expiresAt: claimed.expiresAt,
    });
    void maybeAlertFailedWrite({
      policy,
      member,
    });
    return result;
  };

  const { ledger, updatedAt: baseUpdatedAt } = await loadLedgerRow();
  const valid = validateAdminIntent(intent, { member, ledger });
  if (!valid.ok) {
    return failAfterClaim({ ok: false, status: 400, message: valid.error });
  }

  const applied = await applyAdminIntent(intent, { member, ledger, keepSession });
  if (!applied.ok) {
    return failAfterClaim({
      ok: false,
      status: applied.status || 400,
      message: applied.error || "Could not apply admin change",
    });
  }

  let updatedAt;
  let savedLedger;
  if (applied.ledger) {
    const saved = await saveLedgerFromAssistant({
      ledger: applied.ledger,
      memberId: member.id,
      expectedUpdatedAt,
      baseUpdatedAt,
    });
    if (!saved.ok) {
      return failAfterClaim({
        ok: false,
        status: saved.status || 500,
        message: saved.message || "Could not save that change. Try again.",
        conflict: Boolean(saved.conflict),
        ledger: saved.ledger,
        updatedAt: saved.updatedAt,
        updatedBy: saved.updatedBy,
      });
    }
    updatedAt = saved.updatedAt;
    savedLedger = saved.ledger;
    await alertLedgerChange({ member, before: saved.before, after: saved.ledger });
  }

  await appendAssistantAudit({
    memberId: member.id,
    action: "draft_confirmed",
    summary: applied.summary,
    meta: { draftId: id, intentAction: action, admin: true },
  });

  return {
    ok: true,
    summary: applied.summary,
    updatedAt,
    ledger: savedLedger,
    download: applied.download,
    invite: applied.invite,
    emailed: applied.emailed,
    warning: applied.warning,
    member: applied.member,
    keptSession: Boolean(applied.keptSession),
  };
}