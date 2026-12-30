import { afterEach, describe, expect, it } from "vitest";
import { getCookie, setCookie } from "../lib/http.js";

describe("getCookie / setCookie", () => {
  const prevNode = process.env.NODE_ENV;
  const prevApp = process.env.CURSOR_APP_ID;

  afterEach(() => {
    if (prevNode == null) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNode;
    if (prevApp == null) delete process.env.CURSOR_APP_ID;
    else process.env.CURSOR_APP_ID = prevApp;
  });

  it("reads a named cookie", () => {
    const req = new Request("https://example.test/", {
      headers: { cookie: "fl_session=abc%20123; other=1" },
    });
    expect(getCookie(req, "fl_session")).toBe("abc 123");
    expect(getCookie(req, "missing")).toBeNull();
  });

  it("builds HttpOnly Secure cookies in production", () => {
    process.env.NODE_ENV = "production";
    delete process.env.CURSOR_APP_ID;
    const cookie = setCookie("fl_session", "tok", { maxAgeSec: 60 });
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Max-Age=60");
  });

  it("allows readable CSRF cookies when httpOnly is false", () => {
    delete process.env.NODE_ENV;
    delete process.env.CURSOR_APP_ID;
    const cookie = setCookie("fl_access_csrf", "x", {
      maxAgeSec: 600,
      httpOnly: false,
    });
    expect(cookie).not.toContain("HttpOnly");
  });

  it("clears cookies with Max-Age=0", () => {
    const cookie = setCookie("fl_session", "", { clear: true });
    expect(cookie).toContain("Max-Age=0");
  });
});
