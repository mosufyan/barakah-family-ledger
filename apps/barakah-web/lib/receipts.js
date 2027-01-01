/**
 * Receipts on Daily transactions, such as a donation's tax receipt.
 * Each file and its name are sealed with the server's post-quantum key before they are stored.
 * Only the member whose Daily it is can add, open or remove one: someone shown a shared Daily
 * never reaches them, and every query is bound to the session's member and household.
 */
import { randomBytes } from "node:crypto";
import { LIMITS } from "../src/limits.js";
import { household, lockFor, sql, withTransaction } from "./db.js";
import { opened, sealed } from "./vault.js";

// Base64 adds a third, and the whole request must stay under the server's 2 MB cap.
export const RECEIPT_MAX_BYTES = LIMITS.receiptBytes;
/** Base64 grows a file by a third, plus the rest of the request. */
export const RECEIPT_MAX_BODY = Math.ceil((RECEIPT_MAX_BYTES * 4) / 3) + 4096;
export const RECEIPTS_PER_ENTRY = LIMITS.receiptsEach;
export const RECEIPTS_PER_MEMBER = LIMITS.receiptsPerson;

const ENTRY = /^[A-Za-z0-9_-]{1,64}$/;
const ID = /^[A-Za-z0-9_-]{22}$/;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const place = (memberId, id) => `receipt:${memberId}:${id}`;

/** What a file really is, from its first bytes. Anything else, SVG and HTML included, is refused. */
export function kindOf(bytes) {
  const starts = (...b) => b.every((x, i) => bytes[i] === x);
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf";
  return "";
}

/** A file name to show, with no path, control characters or surrounding space. */
export const cleanName = (raw) =>
  [...String(raw ?? "")].filter((c) => c.charCodeAt(0) > 0x1f && c !== "\u007f" && c !== "/" && c !== "\\").join("").replace(/\s+/g, " ").trim().slice(0, 80) || "Receipt";
export const isEntryId = (id) => typeof id === "string" && ENTRY.test(id);
export const isReceiptId = (id) => typeof id === "string" && ID.test(id);

/** @returns {{ problem: string, status?: number } | { receipt: { entry: string, name: string, kind: string, bytes: Buffer } }} */
export function checkReceipt(raw) {
  if (!isEntryId(raw?.entry)) return { problem: "That transaction is not valid" };
  const data = typeof raw?.data === "string" ? raw.data : "";
  if (!data || !BASE64.test(data)) return { problem: "The file is not valid" };
  if (data.length > RECEIPT_MAX_BODY) return { problem: "A receipt can be up to 1.4 MB.", status: 413 };
  const bytes = Buffer.from(data, "base64");
  if (!bytes.length || bytes.length > RECEIPT_MAX_BYTES) return { problem: "A receipt can be up to 1.4 MB.", status: 413 };
  const kind = kindOf(bytes);
  if (!kind) return { problem: "Choose a photo (JPEG, PNG or WebP) or a PDF." };
  return { receipt: { entry: raw.entry, name: cleanName(raw.name), kind, bytes } };
}

/** The receipts on one of the member's own transactions, without their files. */
export async function listReceipts(memberId, entryId) {
  const rows = await sql(
    `select id, kind, size, body, created_at from daily_receipts where household_id = $1 and member_id = $2 and entry_id = $3 order by created_at, id`,
    [household(), memberId, entryId]
  );
  return rows.map((row) => ({ id: row.id, name: opened(place(memberId, row.id), row.body).name, kind: row.kind, size: row.size, createdAt: row.created_at }));
}

/** Which of the member's transactions have a receipt, for a small mark in lists. */
export async function entriesWithReceipts(memberId) {
  const rows = await sql(`select entry_id, count(*)::int as n from daily_receipts where household_id = $1 and member_id = $2 group by entry_id`, [household(), memberId]);
  return Object.fromEntries(rows.map((r) => [r.entry_id, r.n]));
}

/**
 * The same file on the same transaction is the same receipt. The database can save one and still fail
 * to say so; the person then chooses the file again, and gets the receipt that is already there.
 * Files are compared as they are opened, so nothing about their contents is stored unsealed.
 */
async function alreadyThere(query, home, memberId, { entry, kind, bytes }) {
  const rows = await query(
    `select id, body, created_at from daily_receipts where household_id = $1 and member_id = $2 and entry_id = $3 and kind = $4 and size = $5 order by created_at, id`,
    [home, memberId, entry, kind, bytes.length]
  );
  for (const row of rows) {
    const { name, data } = opened(place(memberId, row.id), row.body);
    if (bytes.equals(Buffer.from(data, "base64"))) return { id: row.id, name, kind, size: bytes.length, createdAt: row.created_at };
  }
  return null;
}

/** `again` is true when the member already had this file on this transaction, and nothing was added.
 * @returns {Promise<{ problem: string, status: number } | { receipt: object, again?: boolean }>} */
export async function addReceipt(memberId, { entry, name, kind, bytes }) {
  const id = randomBytes(16).toString("base64url");
  const body = await sealed(place(memberId, id), { name, data: bytes.toString("base64") });
  const home = household();
  // Looked for, counted and added as one step per person, so receipts sent at once cannot pass the limit together or be added twice.
  return withTransaction(async (query) => {
    await lockFor(query, `receipts:${home}:${memberId}`);
    // Before the limits: a receipt that is already kept needs no more room.
    const there = await alreadyThere(query, home, memberId, { entry, kind, bytes });
    if (there) return { receipt: there, again: true };
    const [counts] = await query(
      `select count(*) filter (where entry_id = $3)::int as here, count(*)::int as all from daily_receipts where household_id = $1 and member_id = $2`,
      [home, memberId, entry]
    );
    if (counts.here >= RECEIPTS_PER_ENTRY) return { problem: `A transaction can have up to ${RECEIPTS_PER_ENTRY} receipts.`, status: 409 };
    if (counts.all >= RECEIPTS_PER_MEMBER) return { problem: "You have reached the most receipts Daily keeps. Remove some you no longer need.", status: 409 };
    const [{ kept }] = await query(`select count(*)::int as kept from daily_receipts where household_id = $1`, [home]);
    if (kept >= LIMITS.receiptsHousehold) return { problem: `Your household has reached ${LIMITS.receiptsHousehold.toLocaleString("en-US")} receipts, the most it can keep. Remove some you no longer need.`, status: 409 };
    const [row] = await query(
      `insert into daily_receipts (id, household_id, member_id, entry_id, kind, size, body) values ($1, $2, $3, $4, $5, $6, $7) returning created_at`,
      [id, home, memberId, entry, kind, bytes.length, JSON.stringify(body)]
    );
    return { receipt: { id, name, kind, size: bytes.length, createdAt: row.created_at } };
  });
}

/** The file itself, for its own member only. */
export async function readReceipt(memberId, id) {
  const [row] = await sql(`select kind, body from daily_receipts where household_id = $1 and member_id = $2 and id = $3`, [household(), memberId, id]);
  if (!row) return null;
  const { name, data } = opened(place(memberId, id), row.body);
  return { name, kind: row.kind, data };
}

export async function removeReceipt(memberId, id) {
  const rows = await sql(`delete from daily_receipts where household_id = $1 and member_id = $2 and id = $3 returning id`, [household(), memberId, id]);
  return rows.length > 0;
}

/**
 * After the member's Daily is saved: receipts whose transaction is gone go too. One added after that save is left alone:
 * its transaction may be newer than the book this save knows. The next save looks again.
 */
export async function keepReceiptsOf(memberId, book, savedAt) {
  const ids = [...new Set((book?.entries || []).map((e) => e.id).filter(isEntryId))];
  await sql(
    `delete from daily_receipts where household_id = $1 and member_id = $2 and not (entry_id = any($3::text[])) and created_at <= $4::timestamptz`,
    [household(), memberId, ids, new Date(savedAt).toISOString()]
  );
}
