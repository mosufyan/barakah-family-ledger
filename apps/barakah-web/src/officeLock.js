/**
 * Locks an Excel workbook with a password the way Excel itself does (Office "agile" encryption:
 * AES-256, SHA-512 stretched 100,000 times, and a checksum over the locked file), so Excel, Numbers
 * and Google Sheets open it with the password, and Barakah opens it again to bring it back in.
 *
 * The file is a Compound File (the container older Office files use) holding two parts:
 * EncryptionInfo, which says how it was locked, and EncryptedPackage, the locked workbook.
 *
 * The cipher comes from outside, so the website (Web Crypto) and the iPhone (CryptoKit) each use
 * their own, and both share this file through ledger-core.js:
 *   { random(n), sha512(bytes), hmac512(key, bytes), aes(key, iv, bytes, lock: boolean), spin(salt, password, count) }
 * Each may answer a value or a promise of one. `aes` is AES-CBC with no padding.
 */

export const SPIN = 100_000;
const SEGMENT = 4096;
const BLOCK = {
  verifierInput: [0xfe, 0xa7, 0xd2, 0x76, 0x3b, 0x4b, 0x9e, 0x79],
  verifierHash: [0xd7, 0xaa, 0x0f, 0x6d, 0x30, 0x61, 0x34, 0x4e],
  key: [0x14, 0x6e, 0x0b, 0xe7, 0xab, 0xac, 0xd0, 0xd6],
  hmacKey: [0x5f, 0xb2, 0xad, 0x01, 0x0c, 0xb9, 0xe1, 0xf6],
  hmacValue: [0xa0, 0x67, 0x7f, 0x02, 0xb2, 0x2c, 0x84, 0x33],
};
const readable = (words) => Object.assign(new Error(words), { readable: true });

/* ---------- Small helpers that need nothing from the browser ---------- */

const join = (...parts) => {
  const all = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
};
const u32 = (n) => Uint8Array.of(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255);
const read32 = (b, at) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;
const padTo = (bytes, size) => (bytes.length % size ? join(bytes, new Uint8Array(size - (bytes.length % size))) : bytes);
const fit = (bytes, size, fill = 0x36) => (bytes.length >= size ? bytes.slice(0, size) : join(bytes, new Uint8Array(size - bytes.length).fill(fill)));
const same = (a, b) => a.length === b.length && a.reduce((diff, x, i) => diff | (x ^ b[i]), 0) === 0;

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function toB64(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += ALPHABET[(n >> 18) & 63] + ALPHABET[(n >> 12) & 63] + (i + 1 < bytes.length ? ALPHABET[(n >> 6) & 63] : "=") + (i + 2 < bytes.length ? ALPHABET[n & 63] : "=");
  }
  return out;
}
export function fromB64(text) {
  const clean = String(text).replace(/[^A-Za-z0-9+/]/g, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let [at, bits, held] = [0, 0, 0];
  for (const c of clean) {
    held = ((held << 6) | ALPHABET.indexOf(c)) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[at++] = (held >> bits) & 255;
    }
  }
  return out.subarray(0, at);
}
/** A password as Excel hashes it: UTF-16, low byte first. */
export function utf16(text) {
  const out = new Uint8Array(text.length * 2);
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    [out[i * 2], out[i * 2 + 1]] = [code & 255, code >> 8];
  }
  return out;
}

/* ---------- Compound File ---------- */

const FREE = 0xffffffff;
const END = 0xfffffffe;
const FAT_MARK = 0xfffffffd;
const DIFAT_MARK = 0xfffffffc;
const SECTOR = 512;
const MINI = 64;
const CUTOFF = 4096;

function entry(name, { type, child = FREE, right = FREE, start = END, size = 0 }) {
  const out = new Uint8Array(128);
  const units = utf16(name);
  out.set(units.slice(0, 62), 0);
  out[64] = name ? Math.min(units.length, 62) + 2 : 0;
  out[66] = type;
  out[67] = 1;
  out.set(u32(FREE), 68);
  out.set(u32(right), 72);
  out.set(u32(child), 76);
  out.set(u32(start), 116);
  out.set(u32(size), 120);
  return out;
}

/** @param {[string, Uint8Array][]} streams at most a few, all at the top @returns {Uint8Array} */
export function writeCompound(streams) {
  // Names sort by length, then letters; with so few, a chain to the right is a valid tree.
  const sorted = [...streams].sort(([a], [b]) => a.length - b.length || (a.toUpperCase() < b.toUpperCase() ? -1 : 1));
  const small = sorted.filter(([, bytes]) => bytes.length < CUTOFF);
  const big = sorted.filter(([, bytes]) => bytes.length >= CUTOFF);
  const miniFat = [];
  const miniStarts = new Map();
  for (const [name, bytes] of small) {
    const count = Math.ceil(bytes.length / MINI) || 0;
    miniStarts.set(name, count ? miniFat.length : END);
    for (let i = 0; i < count; i += 1) miniFat.push(i === count - 1 ? END : miniFat.length + 1);
  }
  const miniStream = join(...small.map(([, bytes]) => padTo(bytes, MINI)));
  const count = (bytes) => Math.ceil(bytes / SECTOR);
  const plan = { mini: count(miniStream.length), miniFat: count(miniFat.length * 4), dir: count((sorted.length + 1) * 128), big: big.map(([, b]) => count(b.length)) };
  const data = plan.mini + plan.miniFat + plan.dir + plan.big.reduce((s, n) => s + n, 0);
  let [fats, difats] = [0, 0];
  for (;;) {
    const nextFats = Math.ceil((data + fats + difats) / 128);
    const nextDifats = nextFats > 109 ? Math.ceil((nextFats - 109) / 127) : 0;
    if (nextFats === fats && nextDifats === difats) break;
    [fats, difats] = [nextFats, nextDifats];
  }
  const fat = [];
  const chain = (sectors) => {
    const start = sectors ? fat.length : END;
    for (let i = 0; i < sectors; i += 1) fat.push(i === sectors - 1 ? END : fat.length + 1);
    return start;
  };
  const miniAt = chain(plan.mini);
  const miniFatAt = chain(plan.miniFat);
  const dirAt = chain(plan.dir);
  const bigAt = plan.big.map(chain);
  const fatSectors = Array.from({ length: fats }, () => (fat.push(FAT_MARK), fat.length - 1));
  const difatSectors = Array.from({ length: difats }, () => (fat.push(DIFAT_MARK), fat.length - 1));

  const names = sorted.map(([name]) => name);
  const startOf = (name) => (miniStarts.has(name) ? miniStarts.get(name) : bigAt[big.findIndex(([n]) => n === name)]);
  const dir = join(
    entry("Root Entry", { type: 5, child: sorted.length ? 1 : FREE, start: miniStream.length ? miniAt : END, size: miniStream.length }),
    ...sorted.map(([name, bytes], i) => entry(name, { type: 2, right: i + 1 < names.length ? i + 2 : FREE, start: startOf(name), size: bytes.length }))
  );

  const head = new Uint8Array(SECTOR);
  head.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], 0);
  head.set([0x3e, 0, 3, 0, 0xfe, 0xff, 9, 0, 6, 0], 24);
  head.set(u32(fats), 44);
  head.set(u32(dirAt), 48);
  head.set(u32(CUTOFF), 56);
  head.set(u32(plan.miniFat ? miniFatAt : END), 60);
  head.set(u32(plan.miniFat), 64);
  head.set(u32(difats ? difatSectors[0] : END), 68);
  head.set(u32(difats), 72);
  for (let i = 0; i < 109; i += 1) head.set(u32(fatSectors[i] ?? FREE), 76 + i * 4);

  const words = (list, sectors) => {
    const out = new Uint8Array(sectors * SECTOR).fill(255);
    list.forEach((n, i) => out.set(u32(n), i * 4));
    return out;
  };
  const difatBytes = difatSectors.map((_, d) => {
    const list = fatSectors.slice(109 + d * 127, 109 + (d + 1) * 127);
    const out = words(list, 1);
    out.set(u32(difatSectors[d + 1] ?? END), 508);
    return out;
  });
  return join(
    head,
    padTo(miniStream, SECTOR),
    words(miniFat, plan.miniFat),
    padTo(dir, SECTOR),
    ...big.map(([, bytes]) => padTo(bytes, SECTOR)),
    words(fat, fats),
    ...difatBytes
  );
}

/** @returns {Map<string, Uint8Array>} each stream at the top of a Compound File */
export function readCompound(bytes) {
  if (bytes.length < SECTOR || read32(bytes, 0) !== 0xe011cfd0 || read32(bytes, 4) !== 0xe11ab1a1) throw readable("This file is not a locked Excel file.");
  const shift = bytes[30] | (bytes[31] << 8);
  if (shift !== 9 && shift !== 12) throw readable("This file is damaged.");
  const size = 1 << shift;
  const sector = (n) => {
    const at = (n + 1) * size;
    if (n >= 0xfffffffa || at + size > bytes.length + size) throw readable("This file is damaged.");
    return bytes.subarray(at, Math.min(at + size, bytes.length));
  };
  const fatList = [];
  for (let i = 0; i < 109; i += 1) {
    const n = read32(bytes, 76 + i * 4);
    if (n !== FREE) fatList.push(n);
  }
  for (let d = read32(bytes, 68), hops = 0; d !== END && d !== FREE; hops += 1) {
    if (hops > 10_000) throw readable("This file is damaged.");
    const s = sector(d);
    for (let i = 0; i < size / 4 - 1; i += 1) {
      const n = read32(s, i * 4);
      if (n !== FREE) fatList.push(n);
    }
    d = read32(s, size - 4);
  }
  const fat = [];
  for (const n of fatList) {
    const s = sector(n);
    for (let i = 0; i < s.length / 4; i += 1) fat.push(read32(s, i * 4));
  }
  const follow = (start, table, read, unit) => {
    const parts = [];
    for (let n = start, hops = 0; n !== END; hops += 1) {
      if (n >= table.length || hops > table.length) throw readable("This file is damaged.");
      parts.push(read(n));
      n = table[n];
    }
    return join(...parts).subarray(0, parts.length * unit);
  };
  const dir = follow(read32(bytes, 48), fat, sector, size);
  const entries = [];
  for (let at = 0; at + 128 <= dir.length; at += 128) {
    const nameLength = Math.max(0, Math.min(64, dir[at + 64] | (dir[at + 65] << 8)) - 2);
    let name = "";
    for (let i = 0; i < nameLength; i += 2) name += String.fromCharCode(dir[at + i] | (dir[at + i + 1] << 8));
    entries.push({ name, type: dir[at + 66], start: read32(dir, at + 116), size: read32(dir, at + 120) });
  }
  const root = entries[0];
  if (!root || root.type !== 5) throw readable("This file is damaged.");
  const miniFat = [];
  const miniFatStart = read32(bytes, 60);
  if (miniFatStart !== END && miniFatStart !== FREE) {
    const table = follow(miniFatStart, fat, sector, size);
    for (let i = 0; i < table.length / 4; i += 1) miniFat.push(read32(table, i * 4));
  }
  const miniStream = root.start === END ? new Uint8Array() : follow(root.start, fat, sector, size);
  const cutoff = read32(bytes, 56);
  const streams = new Map();
  for (const e of entries.slice(1)) {
    if (e.type !== 2) continue;
    const whole = e.size < cutoff
      ? follow(e.start, miniFat, (n) => miniStream.subarray(n * MINI, n * MINI + MINI), MINI)
      : follow(e.start, fat, sector, size);
    if (whole.length < e.size) throw readable("This file is cut short.");
    streams.set(e.name, whole.subarray(0, e.size));
  }
  return streams;
}

/* ---------- Locking and opening ---------- */

const ATTRS = 'saltSize="16" blockSize="16" keyBits="256" hashSize="64" cipherAlgorithm="AES" cipherChaining="ChainingModeCBC" hashAlgorithm="SHA512"';

async function keysFor(cipher, password, salt, spinCount) {
  const stretched = await cipher.spin(salt, utf16(password), spinCount);
  const key = async (block) => fit(await cipher.sha512(join(stretched, Uint8Array.from(block))), 32);
  return { verifierInput: await key(BLOCK.verifierInput), verifierHash: await key(BLOCK.verifierHash), key: await key(BLOCK.key) };
}
const ivFor = async (cipher, salt, block) => fit(await cipher.sha512(join(salt, block)), 16);

async function packageCrypt(cipher, key, salt, bytes, lock) {
  const parts = [];
  for (let at = 0, n = 0; at < bytes.length; at += SEGMENT, n += 1) {
    const piece = bytes.subarray(at, at + SEGMENT);
    parts.push(await cipher.aes(key, await ivFor(cipher, salt, u32(n)), lock ? padTo(piece, 16) : piece, lock));
  }
  return join(...parts);
}

/** @param {Uint8Array} workbook the .xlsx file @param {string} password @returns {Promise<Uint8Array>} the locked file */
export async function lockWorkbook(workbook, password, cipher) {
  if (!password) throw readable("Choose a password to lock the file.");
  const [packageKey, dataSalt, keySalt, verifier, hmacKey] = await Promise.all([cipher.random(32), cipher.random(16), cipher.random(16), cipher.random(16), cipher.random(64)]);
  const size = new Uint8Array(8);
  size.set(u32(workbook.length), 0);
  size.set(u32(Math.floor(workbook.length / 2 ** 32)), 4);
  const encryptedPackage = join(size, await packageCrypt(cipher, packageKey, dataSalt, workbook, true));
  const hmacValue = await cipher.hmac512(hmacKey, encryptedPackage);
  const keys = await keysFor(cipher, password, keySalt, SPIN);
  const lockWith = (key, iv, bytes) => cipher.aes(key, iv, padTo(bytes, 16), true);
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<encryption xmlns="http://schemas.microsoft.com/office/2006/encryption" xmlns:p="http://schemas.microsoft.com/office/2006/keyEncryptor/password" xmlns:c="http://schemas.microsoft.com/office/2006/keyEncryptor/certificate"><keyData ${ATTRS} saltValue="${toB64(dataSalt)}"/><dataIntegrity encryptedHmacKey="${toB64(await lockWith(packageKey, await ivFor(cipher, dataSalt, Uint8Array.from(BLOCK.hmacKey)), hmacKey))}" encryptedHmacValue="${toB64(await lockWith(packageKey, await ivFor(cipher, dataSalt, Uint8Array.from(BLOCK.hmacValue)), hmacValue))}"/><keyEncryptors><keyEncryptor uri="http://schemas.microsoft.com/office/2006/keyEncryptor/password"><p:encryptedKey spinCount="${SPIN}" ${ATTRS} saltValue="${toB64(keySalt)}" encryptedVerifierHashInput="${toB64(await lockWith(keys.verifierInput, keySalt, verifier))}" encryptedVerifierHashValue="${toB64(await lockWith(keys.verifierHash, keySalt, await cipher.sha512(verifier)))}" encryptedKeyValue="${toB64(await lockWith(keys.key, keySalt, packageKey))}"/></keyEncryptor></keyEncryptors></encryption>`;
  const info = join(Uint8Array.of(4, 0, 4, 0, 0x40, 0, 0, 0), new TextEncoderLite().encode(xml));
  return writeCompound([["EncryptionInfo", info], ["EncryptedPackage", encryptedPackage]]);
}

/** True for a password-locked Office file, so the import can ask for the password first. */
export const isLocked = (bytes) => bytes.length >= 8 && read32(bytes, 0) === 0xe011cfd0 && read32(bytes, 4) === 0xe11ab1a1;

const attr = (xml, tag, name) => new RegExp(`<${tag}\\b[^>]*\\s${name}="([^"]*)"`).exec(xml)?.[1] ?? "";

/** @returns {Promise<Uint8Array>} the .xlsx inside, after checking the password and that nothing was changed */
export async function openWorkbook(file, password, cipher) {
  const streams = readCompound(file);
  const info = streams.get("EncryptionInfo");
  const locked = streams.get("EncryptedPackage");
  if (!info || !locked) throw readable("This file is not a locked Excel file.");
  if (info[0] !== 4 || info[2] !== 4) throw readable("This file is locked in an older way Barakah cannot open. Open it in Excel and save it again.");
  let xml = "";
  for (let i = 8; i < info.length; i += 1) xml += String.fromCharCode(info[i]);
  const keyTag = "(?:p:)?encryptedKey";
  if (attr(xml, "keyData", "hashAlgorithm") !== "SHA512" || attr(xml, "keyData", "cipherAlgorithm") !== "AES" || attr(xml, keyTag, "hashAlgorithm") !== "SHA512" || Number(attr(xml, keyTag, "keyBits")) !== 256 || Number(attr(xml, "keyData", "keyBits")) !== 256) {
    throw readable("This file is locked in a way Barakah cannot open. Open it in Excel and save it again.");
  }
  const spinCount = Number(attr(xml, keyTag, "spinCount"));
  if (!Number.isInteger(spinCount) || spinCount < 1 || spinCount > 10_000_000) throw readable("This file is damaged.");
  const keySalt = fromB64(attr(xml, keyTag, "saltValue"));
  const dataSalt = fromB64(attr(xml, "keyData", "saltValue"));
  const keys = await keysFor(cipher, password, keySalt, spinCount);
  const verifier = await cipher.aes(keys.verifierInput, keySalt, fromB64(attr(xml, keyTag, "encryptedVerifierHashInput")), false);
  const expected = (await cipher.aes(keys.verifierHash, keySalt, fromB64(attr(xml, keyTag, "encryptedVerifierHashValue")), false)).subarray(0, 64);
  if (!same(await cipher.sha512(verifier.subarray(0, 16)), expected)) throw readable("That password is not right for this file.");
  const packageKey = (await cipher.aes(keys.key, keySalt, fromB64(attr(xml, keyTag, "encryptedKeyValue")), false)).subarray(0, 32);
  const hmacKey = (await cipher.aes(packageKey, await ivFor(cipher, dataSalt, Uint8Array.from(BLOCK.hmacKey)), fromB64(attr(xml, "dataIntegrity", "encryptedHmacKey")), false)).subarray(0, 64);
  const hmacValue = (await cipher.aes(packageKey, await ivFor(cipher, dataSalt, Uint8Array.from(BLOCK.hmacValue)), fromB64(attr(xml, "dataIntegrity", "encryptedHmacValue")), false)).subarray(0, 64);
  if (!same(await cipher.hmac512(hmacKey, locked), hmacValue)) throw readable("This file was changed after it was locked, so Barakah will not open it.");
  const size = read32(locked, 0) + read32(locked, 4) * 2 ** 32;
  const body = locked.subarray(8);
  if (body.length % 16 || size > body.length) throw readable("This file is damaged.");
  return (await packageCrypt(cipher, packageKey, dataSalt, body, false)).subarray(0, size);
}

/** UTF-8 without TextEncoder, which the iPhone's JavaScript does not have. */
class TextEncoderLite {
  encode(text) {
    if (typeof TextEncoder === "function") return new TextEncoder().encode(text);
    const out = [];
    for (const ch of text) {
      const c = ch.codePointAt(0);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return Uint8Array.from(out);
  }
}
