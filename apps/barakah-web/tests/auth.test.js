import { describe, expect, it } from "vitest";
import { scryptSync } from "node:crypto";
import {
  hashPassword,
  hashToken,
  normalizeEmail,
  passwordMatches,
  passwordNeedsRehash,
  publicMember,
  verifyPassword,
} from "../lib/auth.js";

describe("normalizeEmail", () => {
  it("trims and lowercases", () => {
    expect(normalizeEmail("  Owner@Example.COM ")).toBe("owner@example.com");
  });
});

describe("hashPassword / verifyPassword", () => {
  it("verifies matching passwords and rejects mismatches", () => {
    const stored = hashPassword("correct horse battery");
    expect(verifyPassword("correct horse battery", stored)).toBe(true);
    expect(verifyPassword("wrong", stored)).toBe(false);
    expect(verifyPassword("correct horse battery", "not-a-hash")).toBe(false);
    expect(stored.startsWith("scrypt$32768$8$1$")).toBe(true);
  });

  it("still verifies legacy Node-default scrypt hashes and marks them for rehash", () => {
    const salt = "ab".repeat(16);
    const hash = scryptSync("legacy-pass", salt, 64).toString("hex");
    const stored = `scrypt$${salt}$${hash}`;
    expect(verifyPassword("legacy-pass", stored)).toBe(true);
    expect(passwordNeedsRehash(stored)).toBe(true);
    expect(passwordNeedsRehash(hashPassword("legacy-pass"))).toBe(false);
  });
});

describe("passwordMatches", () => {
  it("accepts the right password and rejects a missing account", () => {
    const stored = hashPassword("correct horse battery");
    expect(passwordMatches("correct horse battery", stored)).toBe(true);
    expect(passwordMatches("wrong", stored)).toBe(false);
    expect(passwordMatches("correct horse battery", null)).toBe(false);
    expect(passwordMatches("correct horse battery", "not-a-hash")).toBe(false);
  });

  it("does not return immediately when the account hash is missing", () => {
    const stored = hashPassword("correct horse battery");
    passwordMatches("warmup", stored);
    // Fastest of several runs: one reading swings with whatever else the machine is doing.
    const time = (fn) =>
      Math.min(
        ...Array.from({ length: 5 }, () => {
          const started = performance.now();
          fn();
          return performance.now() - started;
        })
      );
    const known = time(() => passwordMatches("nope", stored));
    const unknown = time(() => passwordMatches("nope", null));
    expect(unknown).toBeGreaterThan(10);
    expect(unknown).toBeGreaterThan(known * 0.4);
    expect(unknown).toBeLessThan(known * 3);
  });
});

describe("hashToken", () => {
  it("returns stable sha256 hex", () => {
    expect(hashToken("abc")).toMatch(/^[a-f0-9]{64}$/);
    expect(hashToken("abc")).toBe(hashToken("abc"));
    expect(hashToken("abc")).not.toBe(hashToken("abd"));
  });
});

describe("publicMember", () => {
  it("returns null for missing rows", () => {
    expect(publicMember(null)).toBeNull();
  });

  it("exposes safe public fields and role flags", () => {
    expect(
      publicMember({
        id: "1",
        email: "a@b.com",
        name: "A",
        role: "owner",
        password_hash: "secret",
        avatar_data:
          "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGfAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAQUCf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQMBAT8Bf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQIBAT8Bf//Z",
      })
    ).toMatchObject({
      id: "1",
      email: "a@b.com",
      name: "A",
      role: "owner",
      canEdit: true,
      isOwner: true,
      mfaEnabled: false,
      mfaSetupRequired: false,
    });
    expect(
      publicMember({
        id: "1",
        email: "a@b.com",
        name: "A",
        role: "owner",
        avatar_data:
          "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGfAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAQUCf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQMBAT8Bf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQIBAT8Bf//Z",
      }).avatarData
    ).toMatch(/^data:image\/jpeg;base64,/);
    expect(publicMember({ id: "2", email: "v@b.com", role: "viewer" }).canEdit).toBe(
      false
    );
    expect(publicMember({ id: "2", email: "v@b.com", role: "viewer" }).avatarData).toBeNull();
    expect(
      publicMember({
        id: "3",
        email: "x@y.com",
        role: "editor",
        avatar_data: "data:image/svg+xml;base64,PHN2Zy8+",
      }).avatarData
    ).toBeNull();
  });
});
