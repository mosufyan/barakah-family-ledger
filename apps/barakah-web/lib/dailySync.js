import { barakahAsks, countryOf, dailySums } from "../src/daily/book.js";
import { currencyOf } from "../src/countries.js";
import { applyDailySend } from "../src/daily/send.js";
import { normalizeState } from "../src/model.js";
import { LEDGER_MAX_BYTES, ledgerPayloadBytes, prepareLedgerForCloud } from "./ledgerCloud.js";
import { readLedgerRow, writeLedger } from "./ledgerStore.js";
import { logEvent } from "./observability.js";
import { liveRates } from "./rates.js";
import { sql } from "./db.js";

/**
 * Today's rates, the same on every server copy: the first copy to fetch them for the day keeps them,
 * and every other copy reads those. So a reload never moves the family's totals; they change at most once a day.
 * @returns {Promise<Record<string, number> | null>}
 */
export async function dayRates(day = new Date().toISOString().slice(0, 10)) {
  const kept = await sql(`select rates from rate_days where day = $1`, [day]);
  if (kept[0]?.rates) return kept[0].rates;
  const fresh = await liveRates();
  if (!fresh) return null;
  await sql(`insert into rate_days (day, rates) values ($1, $2::jsonb) on conflict (day) do nothing`, [day, JSON.stringify(fresh)]);
  return (await sql(`select rates from rate_days where day = $1`, [day]))[0]?.rates ?? fresh;
}

/** The member's own day, which can be one off from the server's. */
export function dayGiven(value) {
  const now = Date.now();
  const near = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Math.abs(Date.parse(value) - now) < 2 * 86_400_000;
  return near ? value : new Date(now).toISOString().slice(0, 10);
}

/**
 * "Keep Barakah up to date": puts the totals of someone's Daily into the family ledger,
 * for every country they have a wallet in. Only category totals go in, never an entry, a note or a wallet.
 * What Daily saved stays saved when this cannot be done; the next change or visit tries again.
 * @param {{ member: { id: string, role: string }, book: object | null, today?: string }} given the signed-in member and their own book
 * @returns {Promise<boolean>} whether the ledger changed
 */
export async function keepBarakahCurrent({ member, book, today }) {
  if (!book?.wallets?.length || !["owner", "editor"].includes(member.role)) return false;
  try {
    // Every country with a wallet: Barakah's years always follow Daily.
    const kept = new Set(book.wallets.map(countryOf));
    const mixed = book.wallets.some((w) => w.country && kept.has(w.country) && w.currency !== currencyOf(w.country));
    const live = mixed ? await dayRates() : null;
    // A guessed rate must not change the family's totals.
    if (mixed && !live) return false;
    for (let left = 3; left > 0; left -= 1) {
      const row = await readLedgerRow();
      if (!row.updated_at || !row.payload?.years) return false;
      const state = normalizeState(structuredClone(row.payload));
      const asks = barakahAsks(book, dailySums(book, live ?? {}, dayGiven(today)));
      const done = applyDailySend(state, { auto: true, asks: asks.map((ask) => ({ ...ask, member: member.id, owner: member.role === "owner" })) });
      if (!done.ok) return false;
      const ledger = prepareLedgerForCloud(state);
      if (ledgerPayloadBytes(ledger) > LEDGER_MAX_BYTES) return false;
      if (await writeLedger({ ledger, memberId: member.id, baseUpdatedAt: row.updated_at })) return true;
    }
  } catch (reason) {
    logEvent("error", "daily_sync_failed", { error: String(reason?.message || reason).slice(0, 200) });
  }
  return false;
}
