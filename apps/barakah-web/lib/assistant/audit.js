import { household, sql } from "../db.js";
import { sealed, sealedText } from "../vault.js";

/**
 * @param {{ memberId: string, action: string, summary: string, meta?: object }} params
 * @returns {Promise<{ id: number }>}
 */
export async function appendAssistantAudit({
  memberId,
  action,
  summary,
  meta = {},
} = {}) {
  const mid = String(memberId || "").trim().slice(0, 64);
  const act = String(action || "").trim().slice(0, 120);
  const sum = String(summary || "").trim().slice(0, 2000);
  const safeMeta = meta && typeof meta === "object" ? meta : {};

  const rows = await sql(
    `insert into assistant_audit (member_id, action, summary, meta, household_id)
     values ($1, $2, $3, $4::jsonb, $5)
     returning id`,
    [mid, act, await sealedText(`audit:${mid}`, sum), JSON.stringify(await sealed(`audit:${mid}`, safeMeta)), household()]
  );

  return { id: Number(rows[0]?.id) || 0 };
}