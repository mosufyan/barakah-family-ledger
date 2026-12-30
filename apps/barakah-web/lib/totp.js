/**
 * RFC 6238 TOTP (SHA-1, 30s, 6 digits) + recovery codes.
 * No third-party OTP dependency — keeps the Live App pack small.
 */

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { hashToken } from "./auth.js";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function generateTotpSecret(bytes = 20) {
  const buf = randomBytes(bytes);
  return base32Encode(buf);
}

export function otpauthUri({ secret, email, issuer = "Barakah" }) {
  const label = encodeURIComponent(`${issuer}:${email}`);
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export function safeEqual(a, b) {
  const aa = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (aa.length !== bb.length) return false;
  return timingSafeEqual(aa, bb);
}

export function verifyTotp(secretBase32, code, opts = {}) {
  return matchTotpStep(secretBase32, code, opts) !== null;
}

/**
 * Time step the code matched, or null. Steps <= `afterStep` are refused so a
 * code that already signed someone in cannot be replayed inside its window.
 */
export function matchTotpStep(secretBase32, code, { window = 1, now = Date.now(), afterStep = null } = {}) {
  const cleaned = String(code || "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(cleaned)) return null;
  let key;
  try {
    key = base32Decode(String(secretBase32 || "").replace(/\s+/g, "").toUpperCase());
  } catch {
    return null;
  }
  if (!key.length) return null;
  const step = Math.floor(now / 1000 / 30);
  const floor = afterStep === null || afterStep === undefined ? -Infinity : Number(afterStep);
  for (let w = -window; w <= window; w++) {
    if (step + w <= floor) continue;
    if (safeEqual(hotp(key, step + w), cleaned)) return step + w;
  }
  return null;
}

/**
 * 80 random bits each: too many to try them all, even with a copy of the stored hashes. The hashes
 * use no server key on purpose, because these codes must still work if that key is lost.
 */
export function generateRecoveryCodes(count = 8) {
  const codes = [];
  for (let i = 0; i < count; i++) {
    const raw = randomBytes(10).toString("hex");
    codes.push(raw.match(/.{5}/g).join("-"));
  }
  return codes;
}

export function hashRecoveryCodes(codes) {
  return codes.map((c) => hashToken(normalizeRecovery(c)));
}

/** Consume one recovery code; returns remaining hashes or null if none matched. */
export function consumeRecoveryHash(hashes, code) {
  // As typed, and with the dashes put back where they were when the code was made.
  const typed = normalizeRecovery(code);
  const grouped = (typed.replace(/[^a-z0-9]/g, "").match(/.{1,5}/g) || []).join("-");
  const targets = [hashToken(typed), hashToken(grouped)];
  const list = Array.isArray(hashes) ? hashes.map(String) : [];
  const idx = list.findIndex((h) => targets.some((target) => safeEqual(h, target)));
  if (idx < 0) return null;
  return list.filter((_, i) => i !== idx);
}

function normalizeRecovery(code) {
  return String(code || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
}

function hotp(key, counter) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(bin % 1_000_000).padStart(6, "0");
}

function base32Encode(buf) {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(input) {
  const cleaned = String(input || "").replace(/=+$/, "");
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error("invalid base32");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}
