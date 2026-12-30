import { createHash } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import {
  decryptTotpSecret,
  encryptTotpSecret,
  isEncryptedTotpSecret,
  resolveTotpKey,
  totpEncryptionConfigured,
} from "../lib/totpCrypto.js";

describe("totpCrypto", () => {
  const prevKey = process.env.TOTP_ENCRYPTION_KEY;
  const prevApp = process.env.CURSOR_APP_ID;
  const prevNode = process.env.NODE_ENV;

  afterEach(() => {
    if (prevKey == null) delete process.env.TOTP_ENCRYPTION_KEY;
    else process.env.TOTP_ENCRYPTION_KEY = prevKey;
    if (prevApp == null) delete process.env.CURSOR_APP_ID;
    else process.env.CURSOR_APP_ID = prevApp;
    if (prevNode == null) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNode;
  });

  it("encrypts and decrypts round-trip with hex key", () => {
    process.env.TOTP_ENCRYPTION_KEY = "a".repeat(64);
    delete process.env.CURSOR_APP_ID;
    const secret = "JBSWY3DPEHPK3PXP";
    const cipher = encryptTotpSecret(secret);
    expect(isEncryptedTotpSecret(cipher)).toBe(true);
    expect(decryptTotpSecret(cipher)).toBe(secret);
  });

  it("passes through legacy plaintext secrets", () => {
    process.env.TOTP_ENCRYPTION_KEY = "b".repeat(64);
    expect(decryptTotpSecret("JBSWY3DPEHPK3PXP")).toBe("JBSWY3DPEHPK3PXP");
  });

  it("uses a process-local random key when unhosted and env unset", () => {
    delete process.env.TOTP_ENCRYPTION_KEY;
    delete process.env.CURSOR_APP_ID;
    process.env.NODE_ENV = "development";
    expect(totpEncryptionConfigured()).toBe(true);
    const a = resolveTotpKey();
    const b = resolveTotpKey();
    expect(a).toBeInstanceOf(Buffer);
    expect(a.length).toBe(32);
    // Same process → same key; must not be a fixed public string digest.
    expect(Buffer.compare(a, b)).toBe(0);
    expect(a.equals(createHash("sha256").update("family-ledger-local-totp-dev-key", "utf8").digest())).toBe(
      false
    );
  });

  it("fails closed on hosted without encryption key", () => {
    delete process.env.TOTP_ENCRYPTION_KEY;
    process.env.CURSOR_APP_ID = "app_live";
    expect(totpEncryptionConfigured()).toBe(false);
    expect(() => encryptTotpSecret("JBSWY3DPEHPK3PXP")).toThrow(/not configured/);
  });
});
