/**
 * Encrypts what the household stores before it reaches Postgres.
 *
 * Every record gets its own random AES-256-GCM key. That key is wrapped with
 * ML-KEM-1024 (FIPS 203, the post-quantum standard), once for the server and once
 * for the owner's recovery key, so either one can open the record. The record's
 * place, such as "daily:<member>", is authenticated with it: a row copied over
 * another person's row does not open.
 *
 * The server's key pair comes from a secret kept outside the database.
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes } from "node:crypto";
import { ml_kem1024 } from "@noble/post-quantum/ml-kem.js";
import { cleanSecret } from "./email.js";
import { error } from "./http.js";
import { isHostedApp } from "./totpCrypto.js";

const TEXT = "pq1:";
const b64 = (bytes) => Buffer.from(bytes).toString("base64");
const raw = (text) => Buffer.from(String(text), "base64");
const derive = (secret, info, length) => Buffer.from(hkdfSync("sha512", secret, "barakah", info, length));

/** The stored data cannot be opened with any key this server has. */
export class DataLocked extends Error {
  constructor(message = "The stored data cannot be opened with this server's key.") {
    super(message);
    this.name = "DataLocked";
  }
}

/** The answer for a request that failed, saying so when the data only needs the recovery key. */
export const failed = (reason, message) =>
  reason instanceof DataLocked
    ? error(503, "Your data is locked and safe. The owner can unlock it with the recovery key.", { code: "data_locked" })
    : error(500, message);

/** A key pair, always the same one for the same secret. */
export function keyPair(secret) {
  const pair = ml_kem1024.keygen(new Uint8Array(derive(secret, "ml-kem-1024", 64)));
  return { ...pair, id: keyId(pair.publicKey) };
}
export const keyId = (publicKey) => createHash("sha256").update(publicKey).digest("hex").slice(0, 16);

const pairs = new Map();
let localSecret;

/** The server's secrets, the one in use first. */
function serverSecrets() {
  const names = ["DATA_ENCRYPTION_KEY", "DATA_ENCRYPTION_KEY_OLD", "TOTP_ENCRYPTION_KEY"];
  const secrets = names.map((name) => cleanSecret(process.env[name] || "")).filter(Boolean);
  if (!secrets.length) {
    // A key that is forgotten on restart must never lock a real database.
    if (isHostedApp() || process.env.DATABASE_URL?.trim()) throw new DataLocked("No data encryption key is configured.");
    localSecret ??= randomBytes(32).toString("hex");
    secrets.push(localSecret);
  }
  return secrets;
}

/** The first key writes. The others only read, so a key can be replaced without losing anything. */
export function serverKeys() {
  return serverSecrets().map((secret) => {
    if (!pairs.has(secret)) pairs.set(secret, keyPair(Buffer.from(secret, "utf8")));
    return pairs.get(secret);
  });
}

/** An email as it is compared and looked up: no spaces around it, one Unicode form, lower case. */
export const normalizeEmail = (email) => String(email || "").trim().normalize("NFKC").toLowerCase();

const indexKeys = new Map();
/**
 * What an email is found by, without storing it: HMAC-SHA-256 of the normalised address under a key
 * made from the server's secret for this purpose alone. The first is written; the others still
 * find a row written before the secret was replaced.
 * @returns {string[]} empty when there is no address
 */
export function emailIndexes(email) {
  const address = normalizeEmail(email);
  if (!address) return [];
  return serverSecrets().map((secret) => {
    if (!indexKeys.has(secret)) indexKeys.set(secret, derive(Buffer.from(secret, "utf8"), "email-index-v1", 32));
    // An email, never a password: passwords are hashed in lib/auth.js.
    // codeql[js/insufficient-password-hash]
    return createHmac("sha256", indexKeys.get(secret)).update(address, "utf8").digest("hex");
  });
}

const limitKeys = new Map();
/**
 * A short keyed fingerprint of something that must be counted or matched but never stored, such as
 * the email a sign-in was tried with. Without the server's secret nobody can test a guessed address
 * against it. A changed secret starts the counts afresh, which is harmless: none lasts over a day.
 */
export function quietHash(value) {
  const raw = String(value || "");
  if (!raw) return "";
  const [secret] = serverSecrets();
  if (!limitKeys.has(secret)) limitKeys.set(secret, derive(Buffer.from(secret, "utf8"), "limit-key-v1", 32));
  // Emails, addresses and ids, never a password.
  // codeql[js/insufficient-password-hash]
  return createHmac("sha256", limitKeys.get(secret)).update(raw, "utf8").digest("hex").slice(0, 32);
}

const encrypt = (key, bytes, about) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(about, "utf8"));
  return Buffer.concat([iv, cipher.update(bytes), cipher.final(), cipher.getAuthTag()]);
};
const decrypt = (key, bytes, about) => {
  const cipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12), { authTagLength: 16 });
  cipher.setAAD(Buffer.from(about, "utf8")).setAuthTag(bytes.subarray(-16));
  return Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()]);
};
const wrapKey = (shared, kem) => Buffer.from(hkdfSync("sha512", shared, createHash("sha256").update(kem).digest(), "wrap", 32));

export const isSealed = (stored) => Boolean(stored && typeof stored === "object" && stored.pq === 1 && Array.isArray(stored.keys));

/**
 * @param {string} place what the record is, and whose
 * @param {unknown} value anything JSON can hold
 * @param {{ id: string, publicKey: Uint8Array } | null} [recovery] the owner's recovery key
 */
export function seal(place, value, recovery = null) {
  const key = randomBytes(32);
  const readers = [serverKeys()[0], ...(recovery ? [recovery] : [])];
  return {
    pq: 1,
    keys: readers.map((reader) => {
      const { cipherText, sharedSecret } = ml_kem1024.encapsulate(reader.publicKey);
      return { id: reader.id, kem: b64(cipherText), key: b64(encrypt(wrapKey(sharedSecret, cipherText), key, place)) };
    }),
    data: b64(encrypt(key, Buffer.from(JSON.stringify(value), "utf8"), place)),
  };
}

/** Opens a record. One that was stored before encryption comes back as it is. */
export function open(place, stored, keys = serverKeys()) {
  if (!isSealed(stored)) return stored;
  for (const pair of keys) {
    const wrapped = stored.keys.find((x) => x.id === pair.id);
    if (!wrapped) continue;
    try {
      const kem = raw(wrapped.kem);
      const shared = ml_kem1024.decapsulate(new Uint8Array(kem), pair.secretKey);
      const key = decrypt(wrapKey(shared, kem), raw(wrapped.key), place);
      return JSON.parse(decrypt(key, raw(stored.data), place).toString("utf8"));
    } catch {
      throw new DataLocked("The stored data was changed or belongs to another record.");
    }
  }
  throw new DataLocked();
}

/** True when a record should be written again: never encrypted, or not for the keys now in use. */
export function isStale(stored, recovery = null) {
  if (!isSealed(stored)) return true;
  const ids = stored.keys.map((x) => x.id);
  return ids[0] !== serverKeys()[0].id || (ids[1] || "") !== (recovery?.id || "");
}

/** The same for a column that holds text. */
export const sealText = (place, text, recovery) => TEXT + Buffer.from(JSON.stringify(seal(place, text, recovery))).toString("base64");
export const parseText = (stored) =>
  typeof stored === "string" && stored.startsWith(TEXT) ? JSON.parse(raw(stored.slice(TEXT.length)).toString("utf8")) : stored;
export const openText = (place, stored, keys) => open(place, parseText(stored), keys);

// The recovery key is 32 random bytes written so a person can copy it from paper.
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const check = (letters) => {
  const sum = createHash("sha256").update(letters).digest();
  return LETTERS[sum[0] % 31] + LETTERS[sum[1] % 31];
};

/** 54 letters and digits, over 250 bits, without the ones that look alike. The last two catch typing mistakes. */
export function newRecoveryCode() {
  let letters = "";
  while (letters.length < 52) {
    for (const byte of randomBytes(64)) if (byte < 248 && letters.length < 52) letters += LETTERS[byte % 31];
  }
  return (letters + check(letters)).match(/.{1,6}/g).join("-");
}

/** The key pair for a typed recovery code, or null when it was mistyped. */
export function recoveryPair(code) {
  const letters = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (letters.length !== 54 || check(letters.slice(0, 52)) !== letters.slice(52)) return null;
  return keyPair(Buffer.from(`recovery:${letters.slice(0, 52)}`, "utf8"));
}

/**
 * Marks that only this server can make, one for each of its secrets, the one in use first. A mark says
 * that the server gave this out itself, so nothing has to be kept to recognise it.
 * @param {string} purpose keeps the marks of one use from working for another
 */
export const serverMarks = (purpose, text) => serverSecrets().map((secret) => createHmac("sha256", derive(secret, `mark:${purpose}`, 32)).update(text, "utf8").digest("hex"));
