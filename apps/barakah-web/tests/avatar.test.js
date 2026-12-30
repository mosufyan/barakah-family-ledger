import { describe, expect, it } from "vitest";
import {
  AVATAR_MAX_CHARS,
  memberInitials,
  normalizeAvatarDataUrl,
} from "../lib/avatar.js";

describe("memberInitials", () => {
  it("uses first letters of two name parts", () => {
    expect(memberInitials({ name: "Maryam Khan", email: "a@b.com" })).toBe("MK");
  });

  it("falls back to email local-part when name is empty", () => {
    expect(memberInitials({ name: "", email: "yusuf.ali@example.com" })).toBe("YA");
    expect(memberInitials({ name: "  ", email: "owner@example.com" })).toBe("OW");
  });

  it("handles single-token names", () => {
    expect(memberInitials({ name: "Maryam", email: "x@y.com" })).toBe("MA");
  });

  it("returns FL when nothing usable", () => {
    expect(memberInitials({ name: "", email: "" })).toBe("FL");
  });
});

describe("normalizeAvatarDataUrl", () => {
  const tinyJpeg =
    "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGfAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAQUCf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQMBAT8Bf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQIBAT8Bf//Z";

  it("accepts jpeg and webp data URLs under the size cap", () => {
    expect(normalizeAvatarDataUrl(tinyJpeg)).toBe(tinyJpeg);
    const webp = "data:image/webp;base64,UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=";
    expect(normalizeAvatarDataUrl(webp)).toBe(webp);
  });

  it("rejects svg, http urls, bare base64, and oversized payloads", () => {
    expect(normalizeAvatarDataUrl("data:image/svg+xml;base64,PHN2Zy8+")).toBeNull();
    expect(normalizeAvatarDataUrl("https://evil.example/a.png")).toBeNull();
    expect(normalizeAvatarDataUrl("/9j/aaaa")).toBeNull();
    expect(normalizeAvatarDataUrl(null)).toBeNull();
    const huge = `data:image/jpeg;base64,${"A".repeat(AVATAR_MAX_CHARS)}`;
    expect(normalizeAvatarDataUrl(huge)).toBeNull();
  });
});
