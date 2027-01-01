import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "src/style.css"), "utf8");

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
