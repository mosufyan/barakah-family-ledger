/**
 * Household names, the addresses alerts are sent to, and the second lock on authenticator secrets.
 *
 * They are kept in the columns they always had. This version reads both forms there, readable and
 * sealed, but writes the sealed one only after `node scripts/personal.mjs seal-rest --yes`: until
 * then the version before this one still reads everything, so going back to it loses nothing.
 */
import { isSealed, openText, parseText, sealText } from "./dataCrypto.js";
import { sql } from "./db.js";

const KEY = "sealing";

/** Whether new rows are written sealed. @param {Function} [query] the query of a transaction it is part of */
export async function sealsRest(query = sql) {
  const rows = await query(`select value from app_settings where key = $1`, [KEY]);
  return rows[0]?.value?.rest === true;
}

export async function setSealsRest(on) {
  await sql(
    `insert into app_settings (key, value, updated_at) values ($1, $2::jsonb, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [KEY, JSON.stringify({ rest: on === true })]
  );
}

/** Whether a text column holds a sealed record. */
export const isSealedText = (stored) => {
  if (typeof stored !== "string" || !stored.startsWith("pq1:")) return false;
  try {
    return isSealed(parseText(stored));
  } catch {
    return false;
  }
};

/** A name from its column. One that does not open is left out: a name must never stop a page or a sign-in. */
export function openName(place, stored) {
  if (typeof stored !== "string" || !stored.startsWith("pq1:")) return String(stored || "");
  try {
    return String(openText(place, stored) || "");
  } catch {
    return "";
  }
}

/** The text to store for a name: sealed once that is switched on. An empty one says nothing and stays empty. */
export async function nameToStore(place, name, recovery = null, query = sql) {
  // Typed words that only look sealed would not be readable again.
  const text = String(name || "").trim().replace(/^(?:pq1:)+/, "").slice(0, 80);
  return text && (await sealsRest(query)) ? sealText(place, text, recovery) : text;
}
