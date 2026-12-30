import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const main = readFileSync(join(root, "src/main.js"), "utf8");
const css = readFileSync(join(root, "src/style.css"), "utf8");

describe("household access people card layout", () => {
  it("uses a consistent identity + actions row structure", () => {
    expect(main).toMatch(/people-card-identity/);
    expect(main).toMatch(/people-card-toolbar/);
    expect(main).toMatch(/people-card-photo/);
  });

  it("keeps photo actions out of the avatar column and labels remove-photo clearly", () => {
    expect(main).toMatch(/Remove photo|Clear photo/);
    expect(main).not.toMatch(
      /avatar-controls-actions[\s\S]*data-action="avatar-clear"[\s\S]*Remove<\/button>/
    );
  });

  it("lays out people cards as identity | toolbar on wide screens", () => {
    expect(css).toMatch(
      /@media\s*\(min-width:\s*700px\)[\s\S]*\.people-card\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto/
    );
    expect(css).toMatch(/\.people-card-identity\s*\{[^}]*display:\s*flex/);
    expect(css).toMatch(/\.people-card-toolbar\s*\{/);
  });
});
