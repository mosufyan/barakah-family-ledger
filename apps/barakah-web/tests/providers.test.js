import { afterEach, describe, expect, it } from "vitest";
import { GET } from "../api/auth/providers.js";

describe("GET /api/auth/providers", () => {
  const prevApp = process.env.CURSOR_APP_ID;
  const prevSite = process.env.TURNSTILE_SITE_KEY;
  const prevSecret = process.env.TURNSTILE_SECRET_KEY;

  afterEach(() => {
    if (prevApp == null) delete process.env.CURSOR_APP_ID;
    else process.env.CURSOR_APP_ID = prevApp;
    if (prevSite == null) delete process.env.TURNSTILE_SITE_KEY;
    else process.env.TURNSTILE_SITE_KEY = prevSite;
    if (prevSecret == null) delete process.env.TURNSTILE_SECRET_KEY;
    else process.env.TURNSTILE_SECRET_KEY = prevSecret;
  });

  it("never advertises empty-household bootstrap state", async () => {
    process.env.CURSOR_APP_ID = "app_test";
    // Isolate from host secrets so this assertion stays about payload shape.
    delete process.env.TURNSTILE_SITE_KEY;
    delete process.env.TURNSTILE_SECRET_KEY;
    const res = await GET();
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.needsBootstrap).toBe(false);
    expect(body.inviteOnly).toBe(true);
    expect(body.providers.password).toBe(true);
    expect(body.bootstrapRequiresEmailProof).toBe(true);
    expect(body.turnstileSiteKey).toBe("");
    expect(body.emailNotifyReady).toBeUndefined();
    expect(body.sessionDays).toBeUndefined();
    expect(body.turnstile).toBeUndefined();
  });
});
