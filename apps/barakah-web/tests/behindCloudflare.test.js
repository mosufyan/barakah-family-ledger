import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { clientIp } from "../lib/rateLimit.js";
import { visitorIp } from "../lib/turnstile.js";

/** The live site: Cloudflare in front of Cloud Run, so the last address is one of Cloudflare's. */
beforeEach(() => {
  vi.stubEnv("CURSOR_APP_ID", "");
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("K_SERVICE", "barakah");
});
afterEach(() => vi.unstubAllEnvs());

const from = (hops, visitor) =>
  new Request("https://barakah.example/api/auth/login", { headers: { "x-forwarded-for": hops, ...(visitor ? { "cf-connecting-ip": visitor } : {}) } });

it("tells two people apart when they come through the same Cloudflare address", () => {
  expect(clientIp(from("203.0.113.9, 162.158.10.4", "203.0.113.9"))).toBe("203.0.113.9");
  expect(clientIp(from("198.51.100.7, 162.158.10.4", "198.51.100.7"))).toBe("198.51.100.7");
});

it("counts one person once, whichever Cloudflare address they come through", () => {
  for (const edge of ["162.158.10.4", "172.71.3.9", "104.22.1.1", "108.162.200.1", "2606:4700:10::1", "2a06:98c7::1"]) {
    expect(clientIp(from(`203.0.113.9, ${edge}`, "203.0.113.9"))).toBe("203.0.113.9");
  }
  expect(clientIp(from("2001:db8:1:2::9, 162.158.10.4", "2001:db8:1:2:aaaa::9"))).toBe("2001:db8:1:2::/64");
});

it("ignores a made-up visitor address from someone who goes round Cloudflare", () => {
  // Cloud Run's own address is open too: there the last address is the caller's.
  for (const caller of ["198.51.100.7", "162.157.255.255", "162.160.0.1", "172.80.0.1", "104.28.0.1"]) {
    expect(clientIp(from(`1.2.3.4, ${caller}`, "9.9.9.9"))).toBe(caller);
  }
  expect(clientIp(from("162.158.10.4, 198.51.100.7", "9.9.9.9"))).toBe("198.51.100.7");
});

it("falls back to Cloudflare's address when the visitor's is missing or not an address", () => {
  for (const visitor of [undefined, "", "not-an-ip", "1.2.3.4, 5.6.7.8", "999.1.1.1", "....", "abc"]) {
    expect(clientIp(from("203.0.113.9, 162.158.10.4", visitor))).toBe("162.158.10.4");
  }
});

it("gives the robot check the person's own address as well", () => {
  expect(visitorIp(from("203.0.113.9, 162.158.10.4", "203.0.113.9"))).toBe("203.0.113.9");
});
