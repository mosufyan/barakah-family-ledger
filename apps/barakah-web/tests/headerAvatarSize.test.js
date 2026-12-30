import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const main = readFileSync(join(root, "src/main.js"), "utf8");
const css = readFileSync(join(root, "src/style.css"), "utf8");

describe("header avatar size (option B)", () => {
  it("renders the shell avatar at md (48px) not sm", () => {
    expect(main).toMatch(
      /avatarHtml\(\s*householdMember\s*,\s*\{[^}]*size:\s*["']md["']/
    );
    expect(main).not.toMatch(
      /avatarHtml\(\s*householdMember\s*,\s*\{[^}]*size:\s*["']sm["']/
    );
  });

  it("keeps avatar--md at 48px for header alignment with Sign out", () => {
    expect(css).toMatch(/\.avatar--md\s*\{[^}]*width:\s*48px/);
    expect(css).toMatch(/\.avatar--md\s*\{[^}]*height:\s*48px/);
  });
});
