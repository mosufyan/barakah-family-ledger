import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CLOUD_RUN_ORIGIN, defaultOrigin, isHosted, isKnownHost } from "../lib/hosting.js";
import { setCookie } from "../lib/http.js";
import { isHostedApp } from "../lib/totpCrypto.js";
import { turnstileRequired, visitorIp } from "../lib/turnstile.js";
import { assertSameOrigin } from "../lib/formChallenge.js";
import { clientIp } from "../lib/rateLimit.js";
import { publicAppOrigin } from "../lib/email.js";
import { appOrigin } from "../lib/oauth.js";
import { cacheControl, canonicalRedirect, distFile, handle, resourcePolicy } from "../server.js";

/** Cloud Run, and nothing from Cursor. */
function onCloudRun() {
  vi.stubEnv("CURSOR_APP_ID", "");
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("APP_ORIGIN", "");
  vi.stubEnv("K_SERVICE", "barakah");
}

const post = (origin, headers = {}) =>
  new Request("https://barakah-abc-uc.a.run.app/api/auth/login", {
    method: "POST",
    headers: { origin, ...headers },
  });

afterEach(() => vi.unstubAllEnvs());

describe("the real site's security rules on Cloud Run", () => {
  it("counts Cloud Run as the real site", () => {
    onCloudRun();
    expect(isHosted()).toBe(true);
    expect(isHostedApp()).toBe(true);
    expect(turnstileRequired()).toBe(true);
  });

  it("marks cookies Secure", () => {
    onCloudRun();
    expect(setCookie("fl_session", "x", { maxAgeSec: 60 })).toContain("Secure");
  });

  it("accepts changes only from the site's own addresses, never the address the request came to", () => {
    onCloudRun();
    expect(assertSameOrigin(post(CLOUD_RUN_ORIGIN)).ok).toBe(true);
    expect(assertSameOrigin(post("https://barakah-abc-uc.a.run.app")).ok).toBe(false);
    expect(assertSameOrigin(post("https://evil.example")).ok).toBe(false);
  });

  it("puts the new address in emailed links and sign-in callbacks", () => {
    onCloudRun();
    expect(publicAppOrigin()).toBe(CLOUD_RUN_ORIGIN);
    expect(appOrigin(new Request("https://evil.example/x"))).toBe(CLOUD_RUN_ORIGIN);
  });

  it("no longer uses or trusts the retired Cursor address", () => {
    vi.stubEnv("K_SERVICE", "");
    vi.stubEnv("CURSOR_APP_ID", "app");
    vi.stubEnv("APP_ORIGIN", "");
    expect(defaultOrigin()).toBe(CLOUD_RUN_ORIGIN);
    expect(publicAppOrigin()).toBe(CLOUD_RUN_ORIGIN);
  });

  it("rate-limits by the address Google adds, not one the caller made up", () => {
    onCloudRun();
    const spoofed = post(CLOUD_RUN_ORIGIN, { "x-forwarded-for": "1.1.1.1, 203.0.113.9", "x-real-ip": "9.9.9.9" });
    expect(clientIp(spoofed)).toBe("203.0.113.9");
    // One IPv6 home is one caller, whichever of its addresses it uses.
    const six = (ip) => clientIp(post(CLOUD_RUN_ORIGIN, { "x-forwarded-for": ip }));
    expect(six("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe("2001:db8:1:2::/64");
    expect(six("2001:0db8:0001:0002::1")).toBe("2001:db8:1:2::/64");
    expect(six("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(six("2001:db8:1:3::1")).not.toBe(six("2001:db8:1:2::1"));
    expect(visitorIp(spoofed)).toBe("203.0.113.9");
    expect(clientIp(post(CLOUD_RUN_ORIGIN, { "x-forwarded-for": "not-an-ip" }))).toBe("hosted-pending");
  });

  it("knows only its own hosts", () => {
    expect(isKnownHost("barakah.mohammedsufyan.com")).toBe(true);
    expect(isKnownHost("old-address.example.test")).toBe(false);
    expect(isKnownHost("other.apps.grok.bot")).toBe(false);
  });
});

describe("no security rule depends on Cursor alone", () => {
  it("reads CURSOR_APP_ID only in lib/hosting.js", () => {
    const offenders = [];
    const walk = (dir) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (path.endsWith(".js") && path !== join("lib", "hosting.js")) {
          if (/process\.env\.CURSOR_APP_ID/.test(readFileSync(path, "utf8"))) offenders.push(path);
        }
      }
    };
    walk("api");
    walk("lib");
    expect(offenders).toEqual([]);
  });
});

describe("the Cloud Run server", () => {
  it("never serves a file outside the built site", () => {
    expect(distFile("/assets/app.js")).toMatch(/dist\/assets\/app\.js$/);
    expect(distFile("/../package.json")).toBeNull();
    expect(distFile("/%2e%2e/lib/hosting.js")).toBeNull();
    expect(distFile("/%E0%A4%A")).toBeNull();
  });

  it("caches hashed build files for a year and checks pages every time", () => {
    expect(cacheControl("/assets/main-abc.js")).toContain("immutable");
    expect(cacheControl("/index.html")).toBe("no-cache");
    expect(cacheControl("/sw.js")).toBe("no-cache");
  });

  it("sends visitors of the run.app address to the real address, except the uptime check", () => {
    expect(canonicalRedirect("barakah-abc-uc.a.run.app", "/")).toBe(CLOUD_RUN_ORIGIN);
    expect(canonicalRedirect("barakah-abc-uc.a.run.app", "/api/uptime")).toBeNull();
    expect(canonicalRedirect("barakah.mohammedsufyan.com", "/")).toBeNull();
  });
});

describe("who may load a file", () => {
  it("lets mail apps load the logo that emails show, and no page or program", () => {
    expect(resourcePolicy("/pwa-192x192.png")).toBe("cross-origin");
    for (const path of ["/", "/index.html", "/assets/main-abc.js", "/pwa-512x512.png", "/favicon.svg", "/api/health", "/pwa-192x192.png/../index.html"]) {
      expect(resourcePolicy(path)).toBe("same-origin");
    }
  });
});

describe("files that are not there", () => {
  it("answers a hidden file with a plain 404, never with the app's page", async () => {
    for (const url of ["/.env", "/.git/config", "/.git", "/x/.ssh", "/missing.js"]) {
      const sent = {};
      await handle({ url, method: "GET", headers: { host: "barakah.example.test" } }, { writeHead: (status) => { sent.status = status; }, end: (body) => { sent.body = body; } });
      expect([url, sent.status, sent.body]).toEqual([url, 404, "Not found"]);
    }
  });
});
