import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const handlers = [
  "../api/auth/register.js",
  "../api/auth/reset-password.js",
  "../api/ledger.js",
  "../api/members.js",
  "../api/activity.js",
  "../api/invites.js",
  "../api/invite.js",
  "../api/auth/avatar.js",
  "../api/auth/mfa/setup.js",
  "../api/auth/mfa/enable.js",
  "../api/auth/mfa/disable.js",
  "../api/auth/logout-all.js",
  "../api/auth/bootstrap.js",
];

describe("rate-limit cookie plumbing", () => {
  for (const rel of handlers) {
    it(`${rel} applies takeToken setCookie via applyCookies`, () => {
      const src = readFileSync(new URL(rel, import.meta.url), "utf8");
      expect(src).toContain("takeToken");
      expect(src).toContain("applyCookies");
      expect(src).toContain("limit.setCookie");
    });
  }

  it("register mints fl_rl_id on responses when takeToken returns setCookie", () => {
    const src = readFileSync(new URL("../api/auth/register.js", import.meta.url), "utf8");
    expect(src).toContain('from "../../lib/responseHeaders.js"');
    expect(src).toMatch(/if\s*\(\s*limit\.setCookie\s*\)\s*rlCookie\s*=\s*limit\.setCookie/);
    expect(src).toContain("applyCookies(");
  });
});
