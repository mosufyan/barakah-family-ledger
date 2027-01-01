import { household, sql } from "./db.js";
import { isHostedApp } from "./totpCrypto.js";
import { logEvent } from "./observability.js";
import { columns, read } from "./personal.js";
import { liveRates, yearRates } from "./rates.js";
import { opened, protectOnce, sealed } from "./vault.js";
import { firstRates, withTodaysRates } from "./yearRates.js";
import { keepZakat } from "../src/zakatYear.js";

const PLACE = "ledger";

/**
 * Save the household ledger, but only if it is still the version the caller read.
 * Checking and writing in one statement stops two people who save at the same
 * moment from overwriting each other.
 *
 * @param {{ ledger: object, memberId: string, baseUpdatedAt?: string | Date | null }} params
 *   `baseUpdatedAt` null/empty writes unconditionally.
 * @returns {Promise<{ updatedAt: string | Date, zakatKept: string[], ledger: object } | null>} null when someone else saved first.
 *   `zakatKept`: years whose Zakat was not taken from this save, because it is frozen or only the owner may freeze it
 */
export async function writeLedger({ ledger, memberId, baseUpdatedAt = null }) {
  const base = baseUpdatedAt ? new Date(baseUpdatedAt).toISOString() : null;
  // Data this server cannot open must never be replaced by something new.
  const before = await readLedgerRow();
  const who = await whoIs(memberId);
  // Every save in Barakah comes through here, so a frozen Zakat cannot be changed by any other way.
  const zakat = keepZakat(before.payload, ledger, who);
  ledger = stampAudit(before.payload, zakat.ledger, who);
  // Clients only see milliseconds and Postgres stores microseconds, so each version is at least one later.
  const rows = await sql(
    `update household_ledger
     set payload = $1::jsonb, updated_by = $2,
       updated_at = greatest(now(), updated_at + interval '1 millisecond')
     where household_id = $4
       and ($3::timestamptz is null or date_trunc('milliseconds', updated_at) = $3::timestamptz)
     returning updated_at`,
    [JSON.stringify(await sealed(PLACE, ledger)), memberId, base, household()]
  );
  return rows[0] ? { updatedAt: rows[0].updated_at, zakatKept: zakat.kept, ledger } : null;
}

/** As many changes as Activity keeps (src/model.js). */
const AUDIT_MOST = 200;
const ROLE_NAME = { owner: "The owner", editor: "An editor", contributor: "A contributor", viewer: "A viewer" };

async function whoIs(memberId) {
  if (!memberId) return null;
  const rows = await sql(`select role, ${columns("member")} from household_members where id = $1 and household_id = $2`, [memberId, household()]);
  return rows[0] ? { id: memberId, name: read("member", rows[0]).name, role: rows[0].role } : null;
}

/**
 * Each change in Activity says who made it. The server writes that, never the device:
 * a new change gets the saver's name and role, and a change already saved is kept exactly as it was.
 */
export function stampAudit(before, ledger, who) {
  const saved = Array.isArray(before?.audit) ? before.audit : [];
  // Only the Owner may start over or bring a backup in. Anyone else's save keeps every change already recorded.
  const keepsAll = Boolean(who) && who.role !== "owner" && ledger && typeof ledger === "object";
  if (!Array.isArray(ledger?.audit)) return keepsAll && saved.length ? { ...ledger, audit: saved } : ledger;
  const known = new Map(saved.filter((e) => e?.id).map((e) => [e.id, e]));
  const name = who ? String(who.name || "").trim().slice(0, 60) || ROLE_NAME[who.role] || "Someone" : "";
  const audit = ledger.audit.map((entry) => {
    if (!entry || typeof entry !== "object") return entry;
    // A change already saved stays exactly as it was: no device can reword it or move it to someone else.
    const old = entry.id ? known.get(entry.id) : null;
    if (old) return old;
    const { by: _by, role: _role, member: _member, ...rest } = entry;
    return who ? { ...rest, by: name, role: who.role, member: who.id } : rest;
  });
  if (!keepsAll) return { ...ledger, audit };
  const fresh = audit.filter((entry) => !(entry?.id && known.has(entry.id)) && !saved.includes(entry));
  // Daily keeping its totals up to date all day is one line: the newest takes the place of the same person's last.
  const last = saved[0];
  const again = fresh.length > 0 && last?.member === who.id && fresh.at(-1)?.message === last.message && /^Daily brought .+ up to date$/.test(last.message);
  return { ...ledger, audit: [...fresh, ...(again ? saved.slice(1) : saved)].slice(0, AUDIT_MOST) };
}

/** Today's rates, without making anyone wait for a slow answer: the next read has them. */
const soonRates = () => {
  let timer;
  const late = new Promise((done) => { timer = setTimeout(done, 1200, null); });
  return Promise.race([liveRates().catch(() => null), late]).finally(() => clearTimeout(timer));
};

/**
 * Puts today's rates into the years that follow them, and keeps them, so a year that ends has its last one.
 * The version stays the same: no one's change is refused because a rate moved, and a newer save always wins.
 */
export async function followToday(row, rates) {
  const today = withTodaysRates(row.payload, rates);
  const first = row.updated_at ? await firstRates(today.ledger, yearRates) : today;
  const ledger = first.ledger;
  if (!(today.moved || first.moved) || !row.updated_at) return;
  row.payload = ledger;
  try {
    await sql(
      `update household_ledger set payload = $1::jsonb
       where household_id = $2 and date_trunc('milliseconds', updated_at) = $3::timestamptz`,
      [JSON.stringify(await sealed(PLACE, ledger)), household(), new Date(row.updated_at).toISOString()]
    );
  } catch (reason) {
    logEvent("error", "year_rates_not_kept", { error: String(reason?.message || reason).slice(0, 200) });
  }
}

export async function readLedgerRow() {
  const rows = await sql(
    `select payload, updated_at, updated_by from household_ledger where household_id = $1`,
    [household()]
  );
  if (!rows[0]) return { payload: {}, updated_at: null, updated_by: null };
  const row = { ...rows[0], payload: opened(PLACE, rows[0].payload) };
  if (process.env.VITEST !== "true") await followToday(row, await soonRates());
  if (isHostedApp() && process.env.VITEST !== "true") void protectOnce((done) => logEvent("info", "data_protected", done));
  return row;
}
