/** The assistant's first page: the greeting, and a colour for every question. */
import { describe, expect, it } from "vitest";
import { VOICE_NOTE } from "../src/assistant/voiceNote.js";
import { greeting, TILES, tileLooks, welcomeHtml } from "../src/assistant/welcome.js";

const light = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  .reduce((sum, c, at) => sum + c * [0.2126, 0.7152, 0.0722][at], 0);
const esc = { escapeHtml: (s) => s.replace(/</g, "&lt;"), escapeAttr: (s) => s.replace(/</g, "&lt;").replace(/"/g, "&quot;") };

describe("the greeting", () => {
  it("goes by the time of day and the first name", () => {
    expect(greeting("Maryam Rahman", 5)).toBe("Good morning, Maryam");
    expect(greeting("Maryam", 12)).toBe("Good afternoon, Maryam");
    expect(greeting(" Maryam ", 17)).toBe("Good evening, Maryam");
    expect(greeting("Maryam", 2)).toBe("Good evening, Maryam");
  });
  it("never reads out an email, and needs no name", () => {
    for (const name of ["", undefined, "maryam@example.test"]) expect(greeting(name, 9)).toBe("Good morning");
  });
});

describe("the question tiles", () => {
  it("keep white words readable at both ends of every colour", () => {
    for (const hex of TILES.flat()) expect(1.05 / (light(hex) + 0.05), hex).toBeGreaterThanOrEqual(4.5);
  });
  it("take the colours in turn, so that none beside or below another is the same", () => {
    const looks = tileLooks(Array(8).fill("How much zakat is due?")).map((x) => x.colours[0]);
    expect(new Set(looks.slice(0, 6)).size).toBe(6);
    for (let at = 2; at < looks.length; at += 1) expect([looks[at - 1], looks[at - 2]]).not.toContain(looks[at]);
  });
  it("have the picture of what they ask about", () => {
    expect(tileLooks(["How is my Daily?", "Suggest a budget for me", "How much zakat is due?", "Who has access?"]).map((x) => x.picture)).toEqual(["chart.bar.fill", "target", "moon.stars.fill", "person"]);
  });
});

describe("the page", () => {
  const page = (more) => welcomeHtml({ name: "Maryam", questions: ["A <b>?"], copy: "Copy", offer: "<section>offer</section>", ...esc, ...more });
  it("starts a live call from the orb where there is one, else Ask aloud, and else is only a picture", () => {
    const orb = (html) => html.match(/<(button|div)[^>]*class="assistant-orb-button"[^>]*>/)[0];
    expect(orb(page({ live: true, aloud: true }))).toContain('data-assistant-start="live"');
    expect(orb(page({ aloud: true }))).toContain('data-assistant-start="ptt"');
    expect(orb(page({}))).toMatch(/^<div/);
    expect(page({})).not.toContain("data-assistant-start");
  });
  it("says whose voice it is where talking starts, and only there", () => {
    expect(page({ live: true })).toContain(VOICE_NOTE);
    expect(page({})).not.toContain(VOICE_NOTE);
  });
  it("puts the offer under the questions, and no question's own words into the page as HTML", () => {
    const html = page({});
    expect(html.indexOf("offer")).toBeGreaterThan(html.indexOf("data-assistant-suggestion"));
    expect(html).not.toContain("<b>");
  });
});
