import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const landing = readFileSync(join(root, "src/landing.js"), "utf8");

describe("UI polish pass (approaches 1–3)", () => {
  it("puts the front page's words before the picture for screen readers", () => {
    expect(landing).toMatch(/lp-hero-copy[\s\S]*lp-hero-visual/);
  });
});
