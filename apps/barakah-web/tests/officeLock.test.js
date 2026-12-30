import { createDecipheriv, createHash, createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isLocked, lockWorkbook, openWorkbook, readCompound, writeCompound, SPIN } from "../src/officeLock.js";
import { webCipher } from "../src/officeCipher.js";
import { makeWorkbook } from "../src/workbook.js";
import { readWorkbook } from "../src/readWorkbook.js";

const PASSWORD = ["test", "lock", "only"].join("-");

describe("Compound File", () => {
  it("keeps small and big streams exactly, including files that need more than 109 table sectors", () => {
    for (const sizes of [[10, 5000], [4095, 4096], [0, 70], [100, 8_000_000]]) {
      const streams = sizes.map((n, i) => [i ? "EncryptedPackage" : "EncryptionInfo", Uint8Array.from({ length: n }, (_, j) => (j * 31 + i) & 255)]);
      const back = readCompound(writeCompound(streams));
      for (const [name, bytes] of streams) expect(Buffer.compare(Buffer.from(back.get(name)), Buffer.from(bytes))).toBe(0);
    }
  });

  it("refuses what is not one", () => {
    expect(() => readCompound(new Uint8Array(600))).toThrow(/not a locked Excel file/);
  });
});

describe("Excel password lock", () => {
  const book = makeWorkbook([["Summary", [["Field", "Value"], ["Income", 4200.5], ["Name", "بركة ₹"]]]]);

  it("locks and opens again, and the workbook inside is the same", async () => {
    const locked = await lockWorkbook(book, PASSWORD, webCipher);
    expect(isLocked(locked)).toBe(true);
    expect(Buffer.from(locked).includes(Buffer.from("Income"))).toBe(false);
    const opened = await openWorkbook(locked, PASSWORD, webCipher);
    expect(readWorkbook(opened)).toEqual(readWorkbook(book));
  }, 30_000);

  it("refuses a wrong password, and a file changed after locking", async () => {
    const locked = await lockWorkbook(book, PASSWORD, webCipher);
    await expect(openWorkbook(locked, "wrong-password", webCipher)).rejects.toThrow(/password is not right/);
    const streams = readCompound(locked);
    const pkg = new Uint8Array(streams.get("EncryptedPackage"));
    pkg[40] ^= 1;
    const changed = writeCompound([["EncryptionInfo", streams.get("EncryptionInfo")], ["EncryptedPackage", pkg]]);
    await expect(openWorkbook(changed, PASSWORD, webCipher)).rejects.toThrow(/changed after it was locked/);
  }, 30_000);

  /* An independent reading of the published format (MS-OFFCRYPTO 2.3.4.10 to 2.3.4.15), with Node's own crypto. */
  it("follows Excel's published format, checked with separate code", async () => {
    const locked = await lockWorkbook(book, PASSWORD, webCipher);
    const streams = readCompound(locked);
    const info = streams.get("EncryptionInfo");
    expect([...info.subarray(0, 8)]).toEqual([4, 0, 4, 0, 0x40, 0, 0, 0]);
    const xml = Buffer.from(info.subarray(8)).toString("utf8");
    const get = (tag, name) => Buffer.from(new RegExp(`<${tag}\\b[^>]*\\s${name}="([^"]*)"`).exec(xml)[1], "base64");
    expect(xml).toContain(`spinCount="${SPIN}"`);
    const sha = (...parts) => createHash("sha512").update(Buffer.concat(parts)).digest();
    const aes = (key, iv, data) => {
      const d = createDecipheriv("aes-256-cbc", key, iv);
      d.setAutoPadding(false);
      return Buffer.concat([d.update(data), d.final()]);
    };
    const salt = get("p:encryptedKey", "saltValue");
    let h = sha(salt, Buffer.from(PASSWORD, "utf16le"));
    for (let i = 0; i < SPIN; i += 1) {
      const n = Buffer.alloc(4);
      n.writeUInt32LE(i);
      h = sha(n, h);
    }
    const key = (block) => sha(h, Buffer.from(block, "hex")).subarray(0, 32);
    const input = aes(key("fea7d2763b4b9e79"), salt, get("p:encryptedKey", "encryptedVerifierHashInput")).subarray(0, 16);
    expect(aes(key("d7aa0f6d3061344e"), salt, get("p:encryptedKey", "encryptedVerifierHashValue")).subarray(0, 64)).toEqual(sha(input));
    const packageKey = aes(key("146e0be7abacd0d6"), salt, get("p:encryptedKey", "encryptedKeyValue")).subarray(0, 32);
    const dataSalt = get("keyData", "saltValue");
    const pkg = Buffer.from(streams.get("EncryptedPackage"));
    const ivOf = (extra) => sha(dataSalt, extra).subarray(0, 16);
    const hmacKey = aes(packageKey, ivOf(Buffer.from("5fb2ad010cb9e1f6", "hex")), get("dataIntegrity", "encryptedHmacKey")).subarray(0, 64);
    const hmac = aes(packageKey, ivOf(Buffer.from("a0677f02b22c8433", "hex")), get("dataIntegrity", "encryptedHmacValue")).subarray(0, 64);
    expect(createHmac("sha512", hmacKey).update(pkg).digest()).toEqual(hmac);
    const size = Number(pkg.readBigUInt64LE(0));
    const parts = [];
    for (let at = 8, n = 0; at < pkg.length; at += 4096, n += 1) {
      const idx = Buffer.alloc(4);
      idx.writeUInt32LE(n);
      parts.push(aes(packageKey, ivOf(idx), pkg.subarray(at, at + 4096)));
    }
    expect(Buffer.compare(Buffer.concat(parts).subarray(0, size), Buffer.from(book))).toBe(0);
  }, 60_000);
});
