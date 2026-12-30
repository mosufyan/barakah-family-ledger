import { describe, expect, it } from "vitest";
import {
  BOOTSTRAP_EMAIL_COOLDOWN_MS,
  BOOTSTRAP_START_GLOBAL,
  BOOTSTRAP_START_VISITOR,
  bootstrapExpiryIso,
  bootstrapOwnerEmail,
  bootstrapRequiresEmailProof,
} from "../lib/bootstrapGate.js";

describe("bootstrapGate helpers", () => {
  it("normalizes owner email from env secrets", () => {
    const prev = process.env.OWNER_NOTIFY_EMAIL;
    process.env.OWNER_NOTIFY_EMAIL = " Owner@Example.COM ";
    delete process.env.BOOTSTRAP_OWNER_EMAIL;
    expect(bootstrapOwnerEmail()).toBe("owner@example.com");
    if (prev == null) delete process.env.OWNER_NOTIFY_EMAIL;
    else process.env.OWNER_NOTIFY_EMAIL = prev;
  });

  it("requires email proof when CURSOR_APP_ID is set", () => {
    const prev = process.env.CURSOR_APP_ID;
    process.env.CURSOR_APP_ID = "app_test";
    expect(bootstrapRequiresEmailProof()).toBe(true);
    if (prev == null) delete process.env.CURSOR_APP_ID;
    else process.env.CURSOR_APP_ID = prev;
  });

  it("requires email proof in production even without CURSOR_APP_ID or mail", () => {
    const prevApp = process.env.CURSOR_APP_ID;
    const prevEnv = process.env.NODE_ENV;
    delete process.env.CURSOR_APP_ID;
    process.env.NODE_ENV = "production";
    expect(bootstrapRequiresEmailProof()).toBe(true);
    if (prevApp == null) delete process.env.CURSOR_APP_ID;
    else process.env.CURSOR_APP_ID = prevApp;
    process.env.NODE_ENV = prevEnv;
  });

  it("returns a future expiry ISO timestamp", () => {
    const iso = bootstrapExpiryIso();
    expect(new Date(iso).getTime()).toBeGreaterThan(Date.now());
  });

  it("defines a bootstrap email cooldown and tight start caps", () => {
    expect(BOOTSTRAP_EMAIL_COOLDOWN_MS).toBe(15 * 60 * 1000);
    expect(BOOTSTRAP_START_GLOBAL.max).toBeLessThanOrEqual(3);
    expect(BOOTSTRAP_START_VISITOR.max).toBeLessThanOrEqual(2);
  });
});
