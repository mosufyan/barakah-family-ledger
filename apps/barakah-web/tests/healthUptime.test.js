import { describe, expect, it } from "vitest";
import { GET as health } from "../api/health.js";
import { GET as uptime } from "../api/uptime.js";
import { VERSION } from "../lib/version.js";
import { POST as challenge } from "../api/access-request/challenge.js";

describe("health and uptime", () => {
  it("uptime returns cheap ok", async () => {
    const res = await uptime(new Request("https://old-address.example.test/api/uptime"));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-request-id")).toBeTruthy();
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.service).toBe("barakah");
    // The check after publishing reads this to be sure the new version is the one answering.
    expect(body.version).toBe(VERSION);
  });

  it("health pings the database without public counters", async () => {
    const res = await health(new Request("https://old-address.example.test/api/health"));
    expect([200, 503]).toContain(res.status);
    expect(res.headers.get("x-request-id")).toBeTruthy();
    const body = await res.json();
    if (res.status === 200) {
      expect(body.ok).toBe(true);
      expect(body.db).toBe("up");
      expect(body.counters).toBeUndefined();
      expect(body.ms).toBeUndefined();
    } else {
      expect(body.db).toBe("down");
      expect(body.counters).toBeUndefined();
    }
  });
});

describe("access-request challenge", () => {
  it("rejects GET (state-changing mint is POST-only)", async () => {
    // Module no longer exports GET — simulate method miss like the middleware.
    const mod = await import("../api/access-request/challenge.js");
    expect(mod.GET).toBeUndefined();
    expect(typeof mod.POST).toBe("function");
  });

  it("rejects cross-origin POST", async () => {
    const res = await challenge(
      new Request("https://old-address.example.test/api/access-request/challenge", {
        method: "POST",
        headers: {
          origin: "https://evil.example",
          "content-type": "application/json",
        },
        body: "{}",
      })
    );
    expect(res.status).toBe(403);
  });
});
