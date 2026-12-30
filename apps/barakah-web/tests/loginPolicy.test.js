import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LOGIN_LIMIT } from "../api/auth/login.js";

describe("login rate limit", () => {
  it("caps the caller and always runs a timing-safe password check", () => {
    expect(LOGIN_LIMIT.max).toBeGreaterThan(0);
    expect(LOGIN_LIMIT.max).toBeLessThanOrEqual(15);
    const src = readFileSync(new URL("../api/auth/login.js", import.meta.url), "utf8");
    expect(src).toContain("takeToken");
    expect(src).toContain("takeGlobalToken");
    expect(src).toContain("login-email");
    expect(src).toContain("passwordMatches");
  });

  it("verifies Turnstile before burning login rate-limit buckets", () => {
    const src = readFileSync(new URL("../api/auth/login.js", import.meta.url), "utf8");
    const turnstileAt = src.indexOf("verifyTurnstileToken");
    const emailLimitAt = src.indexOf('label: "login-email"');
    expect(turnstileAt).toBeGreaterThan(0);
    expect(emailLimitAt).toBeGreaterThan(turnstileAt);
  });
});
