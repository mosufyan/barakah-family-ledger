import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("MFA challenge consume-on-success", () => {
  it("auth.js exports peekMfaChallenge separate from consume", () => {
    const src = readFileSync(new URL("../lib/auth.js", import.meta.url), "utf8");
    expect(src).toContain("export async function peekMfaChallenge");
    expect(src).toContain("export async function consumeMfaChallenge");
    const peekAt = src.indexOf("export async function peekMfaChallenge");
    const consumeAt = src.indexOf("export async function consumeMfaChallenge");
    expect(peekAt).toBeGreaterThan(0);
    expect(consumeAt).toBeGreaterThan(peekAt);
  });

  it("verify peeks before TOTP and consumes only after success", () => {
    const src = readFileSync(new URL("../api/auth/mfa/verify.js", import.meta.url), "utf8");
    expect(src).toContain("peekMfaChallenge");
    expect(src).toContain("consumeMfaChallenge");
    const peekAt = src.indexOf("peekMfaChallenge");
    const verifyAt = src.indexOf("useSecondFactor(");
    const consumeAt = src.lastIndexOf("consumeMfaChallenge");
    expect(peekAt).toBeGreaterThan(0);
    expect(verifyAt).toBeGreaterThan(peekAt);
    expect(consumeAt).toBeGreaterThan(verifyAt);
  });

  it("verify burns the TOTP step or recovery code before consuming the challenge", () => {
    const src = readFileSync(new URL("../api/auth/mfa/verify.js", import.meta.url), "utf8");
    const factor = readFileSync(new URL("../lib/reauth.js", import.meta.url), "utf8");
    const consumeAt = src.lastIndexOf("consumeMfaChallenge(");
    expect(factor).toMatch(/totp_last_step < \$1/);
    expect(factor).toContain("totp_recovery_hashes = $3::jsonb");
    expect(src.indexOf("useSecondFactor(")).toBeLessThan(consumeAt);
    expect(src.indexOf("createSession(")).toBeGreaterThan(consumeAt);
  });

  it("turning the authenticator off refuses a code that was already used", () => {
    const src = readFileSync(new URL("../api/auth/mfa/disable.js", import.meta.url), "utf8");
    expect(src).toContain("secondFactorProblem(auth.member, code");
    expect(src).not.toMatch(/verifyTotp\(/);
  });

  it("destroyAllSessionsForMember also clears mfa_challenges", () => {
    const src = readFileSync(new URL("../lib/auth.js", import.meta.url), "utf8");
    const fnStart = src.indexOf("export async function destroyAllSessionsForMember");
    const fnEnd = src.indexOf("export async function", fnStart + 1);
    const body = src.slice(fnStart, fnEnd > 0 ? fnEnd : undefined);
    expect(body).toContain("household_sessions");
    expect(body).toContain("mfa_challenges");
  });

  it("members revoke-sessions uses destroyAllSessionsForMember", () => {
    const src = readFileSync(new URL("../api/members.js", import.meta.url), "utf8");
    expect(src).toContain("destroyAllSessionsForMember");
    expect(src).toMatch(/revoke-sessions[\s\S]*destroyAllSessionsForMember/);
  });
});

describe("password-reset atomic consume", () => {
  it("claims unused reset with WHERE used_at IS NULL RETURNING", () => {
    const src = readFileSync(new URL("../lib/auth.js", import.meta.url), "utf8");
    const fnStart = src.indexOf("export async function consumePasswordReset");
    const fnEnd = src.indexOf("\nexport ", fnStart + 1);
    const body = src.slice(fnStart, fnEnd > 0 ? fnEnd : undefined);
    expect(body).toMatch(/used_at\s+is\s+null/i);
    expect(body).toMatch(/returning/i);
  });
});
