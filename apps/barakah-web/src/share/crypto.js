/**
 * Locks a file on this device before it is shared, and opens it on the other one.
 * The iPhone app does exactly the same in SecureShare.swift: change both together.
 */
const VERSION = "barakah-share-v1:";
export const PASSWORD_ROUNDS = 600_000;
const bytes = (text) => new TextEncoder().encode(text);
const random = (length) => crypto.getRandomValues(new Uint8Array(length));

export function toBase64(data) {
  let text = "";
  for (let i = 0; i < data.length; i += 0x8000) text += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return btoa(text);
}
export const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const toUrl = (data) => toBase64(data).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const fromUrl = (text) => fromBase64(text.replaceAll("-", "+").replaceAll("_", "/"));

function join(...parts) {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

async function lockKey(id, key, salt, password, use) {
  let secret = key;
  if (password) {
    const base = await crypto.subtle.importKey("raw", bytes(password.normalize("NFKC")), "PBKDF2", false, ["deriveBits"]);
    secret = join(key, new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PASSWORD_ROUNDS }, base, 256)));
  }
  const material = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt, info: bytes(VERSION + id) }, material, { name: "AES-GCM", length: 256 }, false, [use]);
}

/** @param {{ name: string, type: string, data: Uint8Array, password?: string }} file */
export async function lockFile({ name, type, data, password = "" }) {
  const [id, token, key, salt, iv] = [random(16), random(32), random(32), random(16), random(12)];
  const share = { id: toUrl(id), token: toUrl(token), key: toUrl(key), salt: toUrl(salt), hasPassword: Boolean(password) };
  const about = bytes(JSON.stringify({ name, type }));
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, about.length);
  const aes = await lockKey(share.id, key, salt, password, "encrypt");
  const locked = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: bytes(VERSION + share.id) }, aes, join(length, about, data));
  return { ...share, body: toBase64(join(iv, new Uint8Array(locked))) };
}

/** Fails when the password is wrong or anything was changed on the way. */
export async function unlockFile({ id, key, salt, body, password = "" }) {
  const locked = fromBase64(body);
  const aes = await lockKey(id, fromUrl(key), fromUrl(salt), password, "decrypt");
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: locked.subarray(0, 12), additionalData: bytes(VERSION + id) }, aes, locked.subarray(12)));
  const length = new DataView(plain.buffer).getUint32(0);
  const { name, type } = JSON.parse(new TextDecoder().decode(plain.subarray(4, 4 + length)));
  return { name: String(name), type: String(type), data: plain.slice(4 + length) };
}

export const shareLink = (origin, { id, token, key }) => `${origin}/#share=${id}.${token}.${key}`;

/** The parts of a link's hash, or null. */
export function readShareLink(hash) {
  const found = /^#share=([\w-]{22})\.([\w-]{43})\.([\w-]{43})$/.exec(hash || "");
  return found ? { id: found[1], token: found[2], key: found[3] } : null;
}
