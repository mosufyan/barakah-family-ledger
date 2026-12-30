import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * secretTokenFromUrl is not exported — exercise via inviteTokenFromUrl and friends
 * with a jsdom-like location stub.
 */
describe("hash-only secret tokens", () => {
  const originalLocation = globalThis.window?.location;
  const originalHistory = globalThis.window?.history;

  afterEach(() => {
    vi.resetModules();
    if (typeof globalThis.window !== "undefined") {
      if (originalLocation) {
        Object.defineProperty(globalThis.window, "location", {
          configurable: true,
          value: originalLocation,
        });
      }
      if (originalHistory) {
        Object.defineProperty(globalThis.window, "history", {
          configurable: true,
          value: originalHistory,
        });
      }
    }
  });

  function stubLocation(href) {
    const url = new URL(href);
    globalThis.window = globalThis.window || {};
    Object.defineProperty(globalThis.window, "location", {
      configurable: true,
      value: {
        get href() {
          return url.href;
        },
        get hash() {
          return url.hash;
        },
        get search() {
          return url.search;
        },
        get pathname() {
          return url.pathname;
        },
      },
    });
    Object.defineProperty(globalThis.window, "history", {
      configurable: true,
      value: {
        replaceState(_s, _t, next) {
          const n = new URL(next, url.origin);
          url.href = n.href;
        },
      },
    });
  }

  it("reads invite from hash", async () => {
    stubLocation("https://old-address.example.test/#invite=abc123token");
    const { inviteTokenFromUrl } = await import("../src/cloud.js");
    expect(inviteTokenFromUrl()).toBe("abc123token");
  });

  it("ignores invite in query string", async () => {
    stubLocation("https://old-address.example.test/?invite=fromquery");
    const { inviteTokenFromUrl } = await import("../src/cloud.js");
    expect(inviteTokenFromUrl()).toBe("");
  });

  it("prefers hash when both present", async () => {
    stubLocation("https://old-address.example.test/?invite=query#invite=hashval");
    const { inviteTokenFromUrl } = await import("../src/cloud.js");
    expect(inviteTokenFromUrl()).toBe("hashval");
  });
});
