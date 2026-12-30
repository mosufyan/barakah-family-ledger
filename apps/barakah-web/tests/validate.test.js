import { describe, expect, it } from "vitest";
import {
  validateEmail,
  validateName,
  validatePassword,
  validateToken,
} from "../lib/validate.js";

describe("validateEmail", () => {
  it("accepts normal emails and rejects junk", () => {
    expect(validateEmail(" Owner@Example.COM ").ok).toBe(true);
    expect(validateEmail("Owner@Example.COM ").email).toBe("owner@example.com");
    expect(validateEmail("not-an-email").ok).toBe(false);
    expect(validateEmail("a".repeat(200) + "@x.com").ok).toBe(false);
  });
});

describe("validatePassword", () => {
  it("enforces length and rejects blank space passwords", () => {
    expect(validatePassword("short").ok).toBe(false);
    expect(validatePassword("longenough").ok).toBe(true);
    expect(validatePassword("        ").ok).toBe(false);
    expect(validatePassword("x".repeat(200)).ok).toBe(false);
  });
});

describe("validateName / validateToken", () => {
  it("trims names and validates token shape", () => {
    expect(validateName("  Maryam ").name).toBe("Maryam");
    expect(validateName("x".repeat(100)).ok).toBe(false);
    expect(validateToken("abcdef0123456789").ok).toBe(true);
    expect(validateToken("bad token!").ok).toBe(false);
    expect(validateToken("short").ok).toBe(false);
  });
});
