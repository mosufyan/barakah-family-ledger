/** The website's cipher for officeLock.js: Web Crypto for AES and HMAC, and SHA-512 for the password stretch. */
import { sha512 } from "@noble/hashes/sha2.js";

const subtle = () => globalThis.crypto.subtle;
const aesKey = (key) => subtle().importKey("raw", key, "AES-CBC", false, ["encrypt", "decrypt"]);
const PAD = new Uint8Array(16).fill(16);

export const webCipher = {
  random: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
  sha512: (bytes) => sha512(bytes),
  async hmac512(key, bytes) {
    const k = await subtle().importKey("raw", key, { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
    return new Uint8Array(await subtle().sign("HMAC", k, bytes));
  },
  /** AES-CBC with no padding: Web Crypto always pads, so the padding is cut off or added for it. */
  async aes(key, iv, bytes, lock) {
    if (bytes.length % 16) throw new Error("AES needs whole blocks.");
    const k = await aesKey(key);
    if (lock) return new Uint8Array(await subtle().encrypt({ name: "AES-CBC", iv }, k, bytes)).subarray(0, bytes.length);
    const last = bytes.length ? bytes.subarray(bytes.length - 16) : iv;
    const tail = new Uint8Array(await subtle().encrypt({ name: "AES-CBC", iv: last }, k, PAD)).subarray(0, 16);
    const whole = new Uint8Array(bytes.length + 16);
    whole.set(bytes);
    whole.set(tail, bytes.length);
    return new Uint8Array(await subtle().decrypt({ name: "AES-CBC", iv }, k, whole));
  },
  spin(salt, password, count) {
    let hash = sha512(Uint8Array.from([...salt, ...password]));
    const step = new Uint8Array(68);
    for (let i = 0; i < count; i += 1) {
      step.set([i & 255, (i >>> 8) & 255, (i >>> 16) & 255, (i >>> 24) & 255], 0);
      step.set(hash, 4);
      hash = sha512(step);
    }
    return hash;
  },
};
