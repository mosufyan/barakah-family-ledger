import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const main = readFileSync(join(root, "src/main.js"), "utf8");
const css = readFileSync(join(root, "src/style.css"), "utf8");

describe("shell account cluster (option C)", () => {
  it("groups Sign out and avatar in an account-cluster for household sessions", () => {
    expect(main).toMatch(/class="account-cluster"/);
    expect(main).toMatch(
      /account-cluster[\s\S]*?data-action="logout"[\s\S]*?data-action="open-profile"/
    );
  });

  it("styles the cluster as a glass pill with a divider", () => {
    expect(css).toMatch(/\.account-cluster\s*\{/);
    expect(css).toMatch(/\.account-cluster[\s\S]*border-radius:\s*999px/);
    expect(css).toMatch(/\.account-cluster-divider/);
  });
});
