import { describe, expect, it } from "vitest";
import { getCookie } from "../lib/http.js";

const req = (cookie) => new Request("http://localhost/", { headers: { cookie } });

describe("reading a cookie", () => {
  it("treats a broken cookie as missing instead of failing the request", () => {
    expect(getCookie(req("fl_session=%E0%A4%A"), "fl_session")).toBeNull();
  });
  it("still reads a normal one", () => {
    expect(getCookie(req("a=1; fl_session=abc%20d"), "fl_session")).toBe("abc d");
  });
});

describe("cookie names on the live site", () => {
  it("uses the __Host- prefix when hosted, and reads only that name", async () => {
    const { setCookie, getCookie } = await import("../lib/http.js");
    const before = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const header = setCookie("fl_session", "abc");
      expect(header).toMatch(/^__Host-fl_session=abc; Path=\/;/);
      expect(header).toContain("Secure");
      expect(header).not.toMatch(/Domain=/i);
      expect(getCookie(req("__Host-fl_session=abc"), "fl_session")).toBe("abc");
      // An old unprefixed cookie no longer signs anyone in.
      expect(getCookie(req("fl_session=abc"), "fl_session")).toBeNull();
    } finally {
      process.env.NODE_ENV = before;
    }
  });
});
