import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sw = readFileSync(join(root, "public/sw.js"), "utf8");

describe("service worker FX / third-party cache policy", () => {
  it("bumps past the cache that could hold a stale Frankfurter latest", () => {
    expect(sw).toMatch(/family-ledger-v5[8-9]|family-ledger-v[6-9]\d/);
    expect(sw).not.toMatch(/family-ledger-v57/);
  });

  it("does not intercept cross-origin GETs (Frankfurter / Open ER / metals)", () => {
    expect(sw).toMatch(/url\.origin\s*!==\s*self\.location\.origin/);
    expect(sw).toMatch(/Never intercept third-party|third-party APIs/i);
  });

  it("still skips same-origin /api/ caching", () => {
    expect(sw).toMatch(/pathname\.includes\(["']\/api\/["']\)/);
  });
});
