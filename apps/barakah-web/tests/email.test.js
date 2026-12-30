import { describe, expect, it } from "vitest";
import { cleanSecret, escHtml, parseFromAddress } from "../lib/email.js";

describe("escHtml", () => {
  it("escapes markup for email bodies", () => {
    expect(escHtml(`<a href="x">'`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&#39;"
    );
  });
});

describe("cleanSecret", () => {
  it("strips quotes and placeholder values", () => {
    expect(cleanSecret('"owner@example.com"')).toBe("owner@example.com");
    expect(cleanSecret("REPLACE_ME")).toBe("");
    expect(cleanSecret("NOTIFY_FROM_EMAIL=me@x.com")).toBe("me@x.com");
  });
});

describe("parseFromAddress", () => {
  it("parses name + email form", () => {
    const parsed = parseFromAddress("Barakah <ledger@example.com>");
    expect(parsed).toBe("Barakah <ledger@example.com>");
  });

  it("returns null for empty input", () => {
    expect(parseFromAddress("")).toBeNull();
  });
});
