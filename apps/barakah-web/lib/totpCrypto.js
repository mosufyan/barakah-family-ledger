/**
 * AES-256-GCM encryption for TOTP secrets at rest.
 * Ciphertext format: enc:v1:<iv_b64url>:<tag_b64url>:<ct_b64url>
 * Legacy plaintext Base32 secrets are still accepted by decrypt (lazy re-encrypt on write).
 */

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { cleanSecret } from "./email.js";
import { isHosted } from "./hosting.js";

const PREFIX = "enc:v1:";
const ALGO = "aes-256-gcm";
/** Full-length tag only: a shortened one would be easier to forge. */
const TAG_LEN = 16;
const IV_LEN = 12;

/** True when running on Cursor Live Apps or production Node. */
export function isHostedApp() {
  return isHosted() || process.env.NODE_ENV === "production";
}

function b64url(buf) {
  return Buffer.from(buf)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromB64url(s) {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const b64 = String(s).replace(/-/g, "+").replace(/_/g, "/") + pad;
  return Buffer.from(b64, "base64");
}

/**
 * Process-local random key for unhosted local/dev when TOTP_ENCRYPTION_KEY is unset.
 * Never a fixed public string — secrets encrypted in one process stay local to it.
 */
let localDevTotpKey = null;

function localDevKey() {
  if (!localDevTotpKey) localDevTotpKey = randomBytes(32);
  return localDevTotpKey;
}

/**
 * Resolve a 32-byte AES key from TOTP_ENCRYPTION_KEY.
 * Accepts 64-char hex or standard/base64url 32-byte encodings.
 * Local/dev without a key uses a process-stable random key (never for hosted).
 */
export function resolveTotpKey() {
  const key = totpKeyFrom(process.env.TOTP_ENCRYPTION_KEY);
  if (key) return key;
  if (isHostedApp()) return null;
  // Local/PGlite tests only — not used when CURSOR_APP_ID / production is set.
  return localDevKey();
}

/**
 * The 32-byte AES key a TOTP_ENCRYPTION_KEY value stands for, or null when it is empty.
 * Accepts 64-char hex or standard/base64url 32-byte encodings.
 * @param {string | undefined} value
 */
export function totpKeyFrom(value) {
  const raw = cleanSecret(value || "");
  if (!raw) return null;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, "hex");
  try {
    const asB64 = fromB64url(raw);
    if (asB64.length === 32) return asB64;
  } catch {
    // fall through
  }
  // Last resort: SHA-256 of the secret string (always 32 bytes).
  return createHash("sha256").update(raw, "utf8").digest();
}

export function totpEncryptionConfigured() {
  return Boolean(resolveTotpKey());
}

export function isEncryptedTotpSecret(value) {
  return String(value || "").startsWith(PREFIX);
}

/** @param {string} plaintext @param {Buffer | null} [key] another key than this server's, for the move to a new server */
export function encryptTotpSecret(plaintext, key = resolveTotpKey()) {
  if (!key) {
    throw new Error("TOTP_ENCRYPTION_KEY is not configured");
  }
  const plain = String(plaintext || "")
    .trim()
    .replace(/\s+/g, "")
    .toUpperCase();
  if (!plain) throw new Error("empty TOTP secret");
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALGO, key, iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${b64url(iv)}:${b64url(tag)}:${b64url(ct)}`;
}

/**
 * Decrypt an at-rest TOTP secret. Legacy plaintext Base32 passes through.
 * @returns {string} Base32 secret
 */
export function decryptTotpSecret(stored, key = resolveTotpKey()) {
  const value = String(stored || "").trim();
  if (!value) return "";
  if (!isEncryptedTotpSecret(value)) {
    return value.replace(/\s+/g, "").toUpperCase();
  }
  if (!key) {
    throw new Error("TOTP_ENCRYPTION_KEY is not configured");
  }
  const body = value.slice(PREFIX.length);
  const parts = body.split(":");
  if (parts.length !== 3) throw new Error("invalid encrypted TOTP secret");
  const [ivB, tagB, ctB] = parts;
  const iv = fromB64url(ivB);
  const tag = fromB64url(tagB);
  const ct = fromB64url(ctB);
  const decipher = createDecipheriv(ALGO, key, iv, { authTagLength: TAG_LEN });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
}
