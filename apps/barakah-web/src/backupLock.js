/**
 * Locks a backup with a password before it is saved, and opens it again.
 * The iPhone app does exactly the same in ShareLock.swift: change both together.
 */
import { fromBase64, PASSWORD_ROUNDS, toBase64 } from "./share/crypto.js";

const FORMAT = "barakah-backup-v1";
export const BACKUP_PASSWORD_LENGTH = 10;
const bytes = (text) => new TextEncoder().encode(text);

async function keyFrom(password, salt, use) {
  const base = await crypto.subtle.importKey("raw", bytes(password.normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PASSWORD_ROUNDS }, base, { name: "AES-GCM", length: 256 }, false, [use]);
}

/** @param {{ ledger: object, daily?: object|null }} content @returns {Promise<string>} the file */
export async function lockBackup(content, password) {
  const [salt, iv] = [crypto.getRandomValues(new Uint8Array(16)), crypto.getRandomValues(new Uint8Array(12))];
  const locked = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: bytes(FORMAT) }, await keyFrom(password, salt, "encrypt"), bytes(JSON.stringify(content))));
  const all = new Uint8Array(iv.length + locked.length);
  all.set(iv);
  all.set(locked, iv.length);
  return JSON.stringify({ format: FORMAT, salt: toBase64(salt), data: toBase64(all) });
}

/** What a chosen file is. Backups from before passwords can still be restored. */
export function readBackup(text) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    file = null;
  }
  if (file?.format === FORMAT && file.salt && file.data) return { locked: file };
  if (file?.years && Object.keys(file.years).length) return { content: { ledger: file, daily: null } };
  throw new Error("That file is not a Barakah backup.");
}

export async function openBackup(file, password) {
  let content;
  try {
    const all = fromBase64(file.data);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.subarray(0, 12), additionalData: bytes(FORMAT) }, await keyFrom(password, fromBase64(file.salt), "decrypt"), all.subarray(12));
    content = JSON.parse(new TextDecoder().decode(plain));
  } catch {
    throw new Error("That password does not open this backup, or the file is damaged.");
  }
  if (!content?.ledger?.years) throw new Error("That file is not a Barakah backup.");
  return content;
}
