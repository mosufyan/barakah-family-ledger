import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "src/style.css"), "utf8");
const landing = readFileSync(join(root, "src/landing.js"), "utf8");

describe("UI polish pass (approaches 1–3)", () => {
  it("puts the front page's words before the picture for screen readers", () => {
    expect(landing).toMatch(/lp-hero-copy[\s\S]*lp-hero-visual/);
  });

  it("adds scroll-fade hints on export chip rows and stable export sheet alignment", () => {
    expect(css).toMatch(/export-chip-row--scroll|export-chip-scroller/);
    expect(css).toMatch(
      /@media\s*\(max-width:\s*1023px\)[\s\S]*\.share-sheet\.export-sheet[\s\S]*place-items:\s*stretch/
    );
    const startMatches = [...css.matchAll(/\.share-sheet\.export-sheet\s*\{[^}]*place-items:\s*start center/g)];
    expect(startMatches.length).toBe(1);
    const idx = startMatches[0].index ?? -1;
    expect(css.slice(Math.max(0, idx - 120), idx)).toMatch(/@media\s*\(min-width:\s*1024px\)/);
  });
});
