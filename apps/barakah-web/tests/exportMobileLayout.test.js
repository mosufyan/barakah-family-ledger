import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "src/style.css"), "utf8");
const main = readFileSync(join(root, "src/main.js"), "utf8");

describe("export studio mobile layout", () => {
  it("pads the export sheet for the top safe area on phones", () => {
    expect(css).toMatch(
      /@media\s*\(max-width:\s*1023px\)[\s\S]*\.share-sheet\.export-sheet[\s\S]*safe-area-inset-top/
    );
  });

  it("keeps the mobile Controls bar sticky and visible above the preview", () => {
    expect(css).toMatch(
      /@media\s*\(max-width:\s*1023px\)[\s\S]*\.export-mobile-bar[\s\S]*position:\s*sticky/
    );
    expect(css).toMatch(
      /@media\s*\(max-width:\s*1023px\)[\s\S]*\.export-mobile-bar[\s\S]*z-index:\s*[2-9]/
    );
  });

  it("opens the Controls pane by default on narrow viewports", () => {
    expect(main).toMatch(
      /setControlsOpen\(\s*window\.matchMedia\(\s*["']\(max-width:\s*1023px\)["']\s*\)\.matches\s*\)/
    );
  });

  it("refreshes the live preview when leaving the Controls pane", () => {
    expect(main).toMatch(
      /openingControls[\s\S]*setControlsOpen\(openingControls\)[\s\S]*!openingControls[\s\S]*refreshActivePreview/
    );
  });

  it("loads PDF preview via CSSOM so parent style-src does not strip layout", () => {
    expect(main).toMatch(/loadPdfDocumentIntoFrame/);
    expect(main).toMatch(/sandbox="allow-same-origin"/);
  });

  it("keeps CSV/Excel preview tables from collapsing under the global mobile table rule", () => {
    expect(css).toMatch(
      /\.export-sheet-preview table\[data-wide=["']1["']\]\s*\{[^}]*min-width:\s*max\(100%,\s*40rem\)/
    );
    expect(css).toMatch(
      /@media\s*\(max-width:\s*700px\)[\s\S]*\.export-sheet-preview table\[data-wide=["']1["']\]\s*\{[^}]*min-width:\s*max\(100%,\s*36rem\)/
    );
    expect(css).toMatch(
      /\.export-sheet-preview th,\s*\.export-sheet-preview td\s*\{[^}]*white-space:\s*nowrap/
    );
    expect(css).toMatch(
      /\.export-sheet-preview\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/
    );
    expect(css).toMatch(
      /\.export-sheet-frame-wrap\s*\{[^}]*overflow-x:\s*hidden/
    );
  });
});

