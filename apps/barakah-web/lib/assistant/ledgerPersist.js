import {
  LEDGER_MAX_BYTES,
  ledgerPayloadBytes,
  ledgerTimestampsMatch,
  sanitizeLedgerForCloud,
} from "../ledgerCloud.js";
import { readLedgerRow, writeLedger } from "../ledgerStore.js";
import { prepareLedgerForCloud } from "../ledgerCloud.js";

/**
 * @param {{
 *   ledger: Record<string, unknown>,
 *   memberId: string,
 *   expectedUpdatedAt?: string | null,
 *   baseUpdatedAt?: string | Date | null,
 * }} params
 * `expectedUpdatedAt` is the version on the member's screen; `baseUpdatedAt` is
 * the version the change was applied to.
 */
export async function saveLedgerFromAssistant({
  ledger,
  memberId,
  expectedUpdatedAt = null,
  baseUpdatedAt = null,
} = {}) {
  const clean = prepareLedgerForCloud(ledger);
  const bytes = ledgerPayloadBytes(clean);
  if (bytes > LEDGER_MAX_BYTES) {
    return { ok: false, status: 413, message: "Your family's books are too big to save. Delete some old years, or save a backup first." };
  }

  const expected =
    expectedUpdatedAt == null || expectedUpdatedAt === ""
      ? null
      : String(expectedUpdatedAt);

  const current = await readLedgerRow();
  const conflict = (row) => ({
    ok: false,
    status: 409,
    conflict: true,
    message: "Someone else just saved a change. Try again.",
    ledger: sanitizeLedgerForCloud(row.payload || {}),
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
  });

  const stale = (version) =>
    version && current.updated_at != null && !ledgerTimestampsMatch(version, current.updated_at);
  if (stale(expected) || stale(baseUpdatedAt)) return conflict(current);

  const saved = await writeLedger({
    ledger: clean,
    memberId: String(memberId || "").trim().slice(0, 64) || null,
    baseUpdatedAt: current.updated_at,
  });
  if (!saved) return conflict(await readLedgerRow());

  return { ok: true, ledger: clean, updatedAt: saved.updatedAt, before: current.payload };
}
