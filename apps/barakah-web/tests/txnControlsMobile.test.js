import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "src/style.css"), "utf8");

describe("transactions controls mobile layout", () => {
  it("cardizes transaction and zakat rows through tablet widths without a forced min-width", () => {
    const blocks = [...css.matchAll(/@media\s*\(max-width:\s*1023px\)\s*\{/g)].map((m) => {
      let depth = 0;
      for (let i = m.index; i < css.length; i += 1) {
        if (css[i] === "{") depth += 1;
        else if (css[i] === "}") {
          depth -= 1;
          if (depth === 0) return css.slice(m.index, i + 1);
        }
      }
      return "";
    });
    const card = blocks.find((b) => b.includes("tr.txn-table-row") && b.includes("tr.zakat-row"));
    expect(card).toBeTruthy();
    expect(card).toMatch(/\.txn-table\s*\{[^}]*min-width:\s*0/);
    expect(card).toMatch(/tr\.txn-table-row[\s\S]*display:\s*grid/);
    expect(card).toMatch(/tr\.zakat-row[\s\S]*display:\s*grid/);
    expect(card).toMatch(/\.txn-table\s+thead[\s\S]*display:\s*none/);
    expect(card).not.toMatch(/\.txn-table\s*\{[^}]*min-width:\s*560px/);
  });
});
