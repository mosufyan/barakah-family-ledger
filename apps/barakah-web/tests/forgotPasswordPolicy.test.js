import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("forgot-password policy", () => {
  it("requires Turnstile before rate limits and email sends", () => {
    const src = readFileSync(
      new URL("../api/auth/forgot-password.js", import.meta.url),
      "utf8"
    );
    expect(src).toContain("verifyTurnstileToken");
    const turnstileAt = src.indexOf("verifyTurnstileToken");
    const rateAt = src.indexOf('label: "forgot-email"');
    expect(turnstileAt).toBeGreaterThan(0);
    expect(rateAt).toBeGreaterThan(turnstileAt);
  });
});
