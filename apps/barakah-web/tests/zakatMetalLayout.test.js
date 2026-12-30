import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "src/style.css"), "utf8");
const main = readFileSync(join(root, "src/main.js"), "utf8");

describe("zakat metal calculator layout", () => {
  it("locks metal input and select to the same touch height", () => {
    expect(css).toMatch(
      /\.zakat-metal-stack input,\s*\.zakat-metal-stack select\s*\{[^}]*height:\s*var\(--touch\)/
    );
    expect(css).toMatch(
      /\.zakat-metal-stack select\s*\{[^}]*appearance:\s*none/
    );
  });

  it("aligns paired fields on shared label / control / hint rows", () => {
    expect(css).toMatch(
      /\.zakat-metal-pair\s*>\s*\.field\s*\{[^}]*grid-template-rows:\s*auto\s+var\(--touch\)\s+minmax\(1\.2em,\s*auto\)/
    );
    expect(css).toMatch(
      /\.zakat-metal-pair\s*>\s*\.field:not\(:has\(\.field-hint-text\)\)::after/
    );
  });
});

describe("bring-from-prior modal host", () => {
  it("uses the fixed txn-modal-host overlay so it sits above the footer", () => {
    expect(main).toMatch(
      /host\.className\s*=\s*["']txn-modal-host bring-from-prior-modal["']/
    );
    expect(css).toMatch(
      /\[data-bring-from-prior\],\s*\.bring-from-prior-modal\.txn-modal-host\s*\{[^}]*z-index:\s*140/
    );
  });
});
