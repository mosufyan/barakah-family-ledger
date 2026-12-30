import { describe, expect, it } from "vitest";
import {
  consumeRecoveryHash,
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCodes,
  matchTotpStep,
  otpauthUri,
  verifyTotp,
} from "../lib/totp.js";
import { createHmac } from "node:crypto";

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

function base32Decode(input) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of String(input).replace(/=+$/, "")) {
    const idx = alphabet.indexOf(ch);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

describe("totp", () => {
  it("verifies a current code for a generated secret", () => {
    const secret = generateTotpSecret();
    const key = base32Decode(secret);
    const step = Math.floor(Date.now() / 1000 / 30);
    const code = hotp(key, step);
    expect(verifyTotp(secret, code)).toBe(true);
    expect(verifyTotp(secret, "000000")).toBe(false);
  });

  it("builds an otpauth URI", () => {
    const uri = otpauthUri({ secret: "JBSWY3DPEHPK3PXP", email: "a@b.com" });
    expect(uri).toContain("otpauth://totp/");
    expect(uri).toContain("secret=JBSWY3DPEHPK3PXP");
  });

  it("consumes recovery codes once", () => {
    const codes = generateRecoveryCodes(2);
    const hashes = hashRecoveryCodes(codes);
    const next = consumeRecoveryHash(hashes, codes[0]);
    expect(next).not.toBeNull();
    expect(next.length).toBe(1);
    expect(consumeRecoveryHash(next, codes[0])).toBeNull();
    expect(consumeRecoveryHash(next, codes[1])).toEqual([]);
  });

  it("reports the matched step and refuses steps at or before the last used one", () => {
    const secret = generateTotpSecret();
    const key = base32Decode(secret);
    const now = Date.now();
    const step = Math.floor(now / 1000 / 30);
    const code = hotp(key, step);
    expect(matchTotpStep(secret, code, { now })).toBe(step);
    expect(matchTotpStep(secret, code, { now, afterStep: step })).toBeNull();
    expect(matchTotpStep(secret, hotp(key, step - 1), { now, afterStep: step })).toBeNull();
    expect(matchTotpStep(secret, hotp(key, step + 1), { now, afterStep: step })).toBe(step + 1);
    expect(matchTotpStep(secret, "000000", { now })).toBeNull();
  });
});
