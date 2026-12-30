import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clientIp,
  ensureRateLimitId,
  hashExtra,
  padMinDuration,
  RATE_LIMIT_ID_COOKIE,
  takeToken,
} from "../lib/rateLimit.js";

function req(headers = {}) {
  return new Request("https://example.test/", { headers });
}

describe("hashExtra", () => {
  it("returns empty for blank and stable hex for emails", () => {
    expect(hashExtra("")).toBe("");
    expect(hashExtra("a@b.com")).toMatch(/^[a-f0-9]{32}$/);
    expect(hashExtra("a@b.com")).toBe(hashExtra("a@b.com"));
    expect(hashExtra("a@b.com")).not.toBe(hashExtra("c@d.com"));
  });
});

describe("clientIp", () => {
  const prevApp = process.env.CURSOR_APP_ID;

  afterEach(() => {
    if (prevApp == null) delete process.env.CURSOR_APP_ID;
    else process.env.CURSOR_APP_ID = prevApp;
  });

  it("ignores spoofable X-Forwarded-For when hosted", () => {
    process.env.CURSOR_APP_ID = "app_live";
    expect(clientIp(req({ "x-forwarded-for": "1.2.3.4" }))).toBe("hosted-pending");
    expect(clientIp(req({ "x-real-ip": "10.0.0.9" }))).toBe("10.0.0.9");
  });

  it("uses anonymous rate-limit cookie instead of one shared hosted bucket", () => {
    process.env.CURSOR_APP_ID = "app_live";
    const id = "a".repeat(32);
    expect(
      // Hosted, so the cookie carries the __Host- prefix.
      clientIp(req({ cookie: `__Host-${RATE_LIMIT_ID_COOKIE}=${id}` }))
    ).toBe(`anon:${id}`);
  });

  it("rejects comma-bearing x-real-ip on hosted", () => {
    process.env.CURSOR_APP_ID = "app_live";
    expect(clientIp(req({ "x-real-ip": "10.0.0.1, 10.0.0.2" }))).toBe(
      "hosted-pending"
    );
  });

  it("uses forwarded chain in local/dev", () => {
    delete process.env.CURSOR_APP_ID;
    expect(
      clientIp(req({ "x-forwarded-for": "1.1.1.1, 2.2.2.2" }))
    ).toBe("2.2.2.2");
  });
});

describe("ensureRateLimitId / padMinDuration", () => {
  it("mints a cookie when missing and reuses when present", () => {
    const minted = ensureRateLimitId(req());
    expect(minted.id).toMatch(/^[a-f0-9]{32}$/);
    expect(minted.setCookie).toContain(RATE_LIMIT_ID_COOKIE);

    const existing = ensureRateLimitId(
      req({ cookie: `${RATE_LIMIT_ID_COOKIE}=${minted.id}` })
    );
    expect(existing.id).toBe(minted.id);
    expect(existing.setCookie).toBeUndefined();
  });

  it("pads short operations to a minimum duration", async () => {
    const started = Date.now();
    await padMinDuration(started, 40);
    expect(Date.now() - started).toBeGreaterThanOrEqual(35);
  });
});

describe("takeToken", () => {
  const prevApp = process.env.CURSOR_APP_ID;

  afterEach(() => {
    if (prevApp == null) delete process.env.CURSOR_APP_ID;
    else process.env.CURSOR_APP_ID = prevApp;
  });

  it("does not throw after the request body was already read (login/forgot path)", async () => {
    process.env.CURSOR_APP_ID = "app_live";
    const request = new Request("https://old-address.example.test/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://old-address.example.test" },
      body: JSON.stringify({ email: "a@b.com", password: "x" }),
    });
    await request.json();
    const result = await takeToken(request, { label: "login-regression", max: 20, windowMs: 60_000 });
    expect(result.ok).toBe(true);
    expect(result.setCookie).toContain(RATE_LIMIT_ID_COOKIE);
  });
});

describe("daily limits", () => {
  it("keeps a counter for its whole 24 hour window", async () => {
    const { sql } = await import("../lib/db.js");
    const { takeGlobalToken } = await import("../lib/rateLimit.js");
    const random = vi.spyOn(Math, "random").mockReturnValue(0); // always run the cleanup
    const daily = { label: "daily-test", max: 1, windowMs: 24 * 60 * 60 * 1000 };
    expect((await takeGlobalToken(daily)).ok).toBe(true);
    await sql(
      `update rate_limit_buckets set window_started_at = now() - interval '3 hours'
       where bucket_key like 'global:daily-test:%'`
    );
    await takeGlobalToken({ ...daily, label: "other" });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect((await takeGlobalToken(daily)).ok).toBe(false);
    random.mockRestore();
  });
});

describe("flooding the limiter", () => {
  it("never wipes an account's lockout to make room", async () => {
    const { sql } = await import("../lib/db.js");
    const { takeGlobalToken, takeToken: take } = await import("../lib/rateLimit.js");
    const lock = { label: "login-flood-test", max: 1, windowMs: 60 * 60 * 1000, extra: "victim@example.test" };
    expect((await takeGlobalToken(lock)).ok).toBe(true);
    expect((await takeGlobalToken(lock)).ok).toBe(false);
    // Make the lockout the oldest row, then fill the table past its cap with junk visitors.
    await sql(`update rate_limit_buckets set window_started_at = now() - interval '50 minutes' where bucket_key like 'global:login-flood-test:%'`);
    await sql(`insert into rate_limit_buckets (bucket_key, window_started_at, hit_count)
               select 'flood:' || g, now() - interval '1 minute', 1 from generate_series(1, 8200) g`);
    await take(new Request("https://example.test/", { headers: { "x-real-ip": "203.0.113.9" } }), { label: "flood-probe", max: 5, windowMs: 60_000 });
    expect((await takeGlobalToken(lock)).ok).toBe(false);
    await sql(`delete from rate_limit_buckets where bucket_key like 'flood:%' or bucket_key like 'global:login-flood-test:%'`);
  });
});

describe("what a limit remembers about an email", () => {
  it("is a keyed fingerprint, so a guessed address cannot be tested against the database", async () => {
    const { createHash } = await import("node:crypto");
    const { hashExtra } = await import("../lib/rateLimit.js");
    const plain = createHash("sha256").update("someone@example.test", "utf8").digest("hex").slice(0, 32);
    expect(hashExtra("someone@example.test")).toHaveLength(32);
    expect(hashExtra("someone@example.test")).not.toBe(plain);
    expect(hashExtra("someone@example.test")).toBe(hashExtra("someone@example.test"));
    expect(hashExtra("")).toBe("");
  });
});
