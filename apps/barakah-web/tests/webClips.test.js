import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkFilms } from "../scripts/check-web-films.mjs";
import { STILL } from "../scripts/web-film-scripts.mjs";
import { stepAt } from "../src/guide/ui.js";

const source = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("the website's own clips in the guides", () => {
  it("every guide has its clip in light and dark, with a time for each step, or a reason not to", () => {
    const { wrong, filmed, still } = checkFilms();
    expect(wrong, "run node scripts/web-films.mjs for these").toEqual([]);
    expect(filmed.length).toBeGreaterThan(50);
    expect(still.sort()).toEqual(Object.keys(STILL).sort());
    for (const why of Object.values(STILL)) expect(why.length).toBeGreaterThan(20);
  });

  it("the current step follows the clip", () => {
    const starts = [0.25, 0.5];
    expect([0, 0.24, 0.25, 0.49, 0.5, 1].map((part) => stepAt(starts, part))).toEqual([0, 0, 1, 1, 2, 2]);
    expect(stepAt([], 0.9)).toBe(0);
  });

  it("the list of clips is a file of its own, never in the first page load", () => {
    expect(source("../src/guide/ui.js")).toContain('import("./web-clips.json")');
    expect(source("../src/guide/ui.js")).not.toMatch(/from "\.\/web-clips\.json"/);
    expect(source("../src/main.js")).not.toContain("web-clips");
  });
});
