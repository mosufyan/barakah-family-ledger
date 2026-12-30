/**
 * Household bootstrap is owner-only. Proof of ownership on public / hosted apps
 * is an emailed one-time setup token to the configured owner address.
 */

import { createHash, randomBytes } from "node:crypto";
import { countMembers, newId, normalizeEmail } from "./auth.js";
import { sql } from "./db.js";
import { cleanSecret, emailConfigured } from "./email.js";
import { isHosted } from "./hosting.js";
import { emailMatch, seal, withDetails } from "./personal.js";

const BOOTSTRAP_HOURS = 2;

function hashToken(token) {
  return createHash("sha256").update(String(token), "utf8").digest("hex");
}

/** Owner email allowed to bootstrap — from secrets only. */
export function bootstrapOwnerEmail() {
  return (
    normalizeEmail(cleanSecret(process.env.BOOTSTRAP_OWNER_EMAIL || "")) ||
    normalizeEmail(cleanSecret(process.env.OWNER_NOTIFY_EMAIL || "")) ||
    ""
  );
}

/**
 * Show “Create household” only while the household has zero members and an
 * owner email secret is configured.
 */
export async function maySeeNeedsBootstrap(_request) {
  const allowed = bootstrapOwnerEmail();
  if (!allowed) return false;
  const n = await countMembers();
  return n === 0;
}

/**
 * Public / hosted apps always require the emailed setup link.
 * Local/dev without mail transport may create the owner directly (email still must match).
 */
export function bootstrapRequiresEmailProof() {
  if (isHosted()) return true;
  if (process.env.NODE_ENV === "production") return true;
  return emailConfigured();
}

export function bootstrapExpiryIso() {
  return new Date(Date.now() + BOOTSTRAP_HOURS * 60 * 60 * 1000).toISOString();
}

/** Minimum gap between bootstrap setup emails to the same owner inbox. */
export const BOOTSTRAP_EMAIL_COOLDOWN_MS = 15 * 60 * 1000;

/** App-wide email volume cap for POST /api/auth/bootstrap/start. */
export const BOOTSTRAP_START_GLOBAL = { max: 3, windowMs: 60 * 60 * 1000 };
/** Per-visitor cap for POST /api/auth/bootstrap/start. */
export const BOOTSTRAP_START_VISITOR = { max: 2, windowMs: 60 * 60 * 1000 };

/**
 * True when an unused, still-valid bootstrap token was minted recently.
 * Used to skip re-sending mail under abuse / double-clicks.
 */
export async function hasRecentOpenBootstrapToken(
  email,
  withinMs = BOOTSTRAP_EMAIL_COOLDOWN_MS
) {
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  const secs = Math.max(1, Math.ceil(Number(withinMs) / 1000) || 1);
  const same = await emailMatch("bootstrap", "household_bootstrap_tokens", normalized, 2);
  const rows = await sql(
    `select 1
     from household_bootstrap_tokens
     where ${same.where}
       and used_at is null
       and expires_at > now()
       and created_at > now() - make_interval(secs => $1)
     limit 1`,
    [secs, ...same.params]
  );
  return rows.length > 0;
}

/** Revoke unused tokens and mint a new one for the configured owner email. */
export async function createBootstrapToken(email) {
  const normalized = normalizeEmail(email);
  const same = await emailMatch("bootstrap", "household_bootstrap_tokens", normalized, 1);
  await sql(
    `update household_bootstrap_tokens
     set used_at = coalesce(used_at, now())
     where ${same.where} and used_at is null`,
    same.params
  );
  const token = randomBytes(32).toString("hex");
  const id = newId();
  const expiresAt = bootstrapExpiryIso();
  const sealed = await seal("bootstrap", { id }, { email: normalized });
  await sql(
    `insert into household_bootstrap_tokens (id, personal, email_index, token_hash, expires_at)
     values ($1, $2, $3, $4, $5)`,
    [id, sealed.personal, sealed.index, hashToken(token), expiresAt]
  );
  return { id, token, expiresAt, email: normalized };
}

export async function findOpenBootstrapToken(token) {
  const rows = await sql(
    `select * from household_bootstrap_tokens
     where token_hash = $1
       and used_at is null
       and expires_at > now()
     limit 1`,
    [hashToken(token)]
  );
  return withDetails("bootstrap", rows[0] || null);
}

export async function consumeBootstrapToken(row, query = sql) {
  if (!row?.id) return false;
  const rows = await query(
    `update household_bootstrap_tokens
     set used_at = now()
     where id = $1 and used_at is null
     returning id`,
    [row.id]
  );
  return Boolean(rows[0]);
}
