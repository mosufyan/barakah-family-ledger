import { createHmac } from "node:crypto";

/** An authenticator code, written apart from the app's own code (RFC 6238, SHA-1, 6 digits, 30 s). */
export function codeFor(secretBase32, { now = Date.now(), stepOffset = 0 } = {}) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secretBase32.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30000) + stepOffset));
  const mac = createHmac("sha1", key).update(counter).digest();
  const at = mac[19] & 15;
  const n = ((mac[at] & 127) << 24) | (mac[at + 1] << 16) | (mac[at + 2] << 8) | mac[at + 3];
  return String(n % 1_000_000).padStart(6, "0");
}
