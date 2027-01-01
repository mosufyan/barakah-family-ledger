import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { AVATAR_TINTS, avatarHtml, avatarTint } from "../src/avatarUi.js";

describe("avatarHtml", () => {
  it("renders initials when no photo", () => {
    const html = avatarHtml({ name: "Maryam Khan", email: "a@b.com", role: "owner" });
    expect(html).toContain("avatar--initials");
    expect(html).toContain("MK");
    expect(html).toContain("owner");
    expect(html).not.toContain("<img");
  });

  it("renders img when jpeg data URL is present", () => {
    const photo =
      "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGfAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAQUCf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQMBAT8Bf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQIBAT8Bf//Z";
    const html = avatarHtml({
      name: "Maryam",
      email: "h@x.com",
      role: "editor",
      avatarData: photo,
    });
    expect(html).toContain("<img");
    expect(html).toContain(photo);
    expect(html).not.toContain("avatar--initials");
  });

  it("escapes name in aria-label", () => {
    const html = avatarHtml({ name: `<img src=x>`, email: "a@b.com", role: "viewer" });
    expect(html).not.toContain("<img src=x>");
    expect(html).toContain("&lt;img src=x&gt;");
  });
});

describe("the colour behind someone's initials", () => {
  const people = ["a1", "b2", "c3", "d4", "e5", "f6"].map((id) => ({ id, name: `Person ${id}` }));

  it("stays the same for a person, whatever their name or role becomes", () => {
    for (const p of people) expect(avatarTint({ ...p, name: "New Name", role: "viewer" })).toBe(avatarTint(p));
    expect(avatarHtml(people[0])).toContain(`avatar--tint-${avatarTint(people[0])}`);
  });

  it("differs between people, and is always one the page has a style for", () => {
    const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
    expect(new Set(people.map(avatarTint)).size).toBeGreaterThan(1);
    for (const p of [...people, {}, null]) expect(avatarTint(p)).toBeLessThan(AVATAR_TINTS);
    for (let n = 0; n < AVATAR_TINTS; n += 1) expect(css).toContain(`.avatar--tint-${n} {`);
  });
});
