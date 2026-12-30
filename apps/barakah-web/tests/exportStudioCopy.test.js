import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const main = readFileSync(join(root, "src/main.js"), "utf8");

describe("export studio copy", () => {
  it("uses a generic subtitle instead of CV-style wording", () => {
    expect(main).not.toMatch(/CV-style/i);
    expect(main).toMatch(
      /Choose years, look, and sections — then preview before you print or download\./
    );
  });
});
