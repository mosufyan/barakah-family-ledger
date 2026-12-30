import { afterEach, describe, expect, it } from "vitest";
import { publicAppOrigin } from "../lib/email.js";

describe("publicAppOrigin", () => {
  const prev = process.env.APP_ORIGIN;

  afterEach(() => {
    if (prev == null) delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN = prev;
  });

  it("prefers APP_ORIGIN when it is an allowlisted host", () => {
    process.env.APP_ORIGIN = "https://barakah.mohammedsufyan.com";
    expect(publicAppOrigin()).toBe("https://barakah.mohammedsufyan.com");
  });

  it("ignores spoofed Host / X-Forwarded-Host headers", () => {
    delete process.env.APP_ORIGIN;
    const req = new Request("https://evil.example/api", {
      headers: {
        host: "evil.example",
        "x-forwarded-host": "evil.example",
        "x-forwarded-proto": "https",
      },
    });
    expect(publicAppOrigin(req)).toBe("https://barakah.mohammedsufyan.com");
  });

  it("no longer accepts the retired Cursor address", () => {
    process.env.APP_ORIGIN = "https://old-address.example.test";
    expect(publicAppOrigin()).toBe("https://barakah.mohammedsufyan.com");
  });

  it("rejects non-allowlisted APP_ORIGIN values", () => {
    process.env.APP_ORIGIN = "https://evil.example";
    expect(publicAppOrigin()).toBe("https://barakah.mohammedsufyan.com");
  });
});
