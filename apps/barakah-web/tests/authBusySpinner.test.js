import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { renderLandingPage } from "../src/landing.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "src/style.css"), "utf8");

describe("auth busy spinner (option A)", () => {
  it("shows a spinner ring on MFA verify while busy", () => {
    const html = renderLandingPage({ screen: "mfa", busy: true, mfaToken: "tok" });
    expect(html).toContain("lp-btn-spinner");
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Verifying…");
    expect(html).toMatch(/lp-btn-primary[^"]*\bis-busy\b/);
  });

  it("shows a spinner ring on sign-in while busy", () => {
    const html = renderLandingPage({ screen: "login", busy: true });
    expect(html).toContain("lp-btn-spinner");
    expect(html).toContain("Signing in…");
  });

  it("hides the spinner when idle", () => {
    const html = renderLandingPage({ screen: "mfa", busy: false, mfaToken: "tok" });
    expect(html).not.toContain("lp-btn-spinner");
    expect(html).toContain("Verify and sign in");
  });

  it("defines a spinning ring animation with reduced-motion respect", () => {
    expect(css).toMatch(/\.lp-btn-spinner\s*\{/);
    expect(css).toMatch(/@keyframes\s+lpBtnSpin/);
    expect(css).toMatch(
      /prefers-reduced-motion:\s*reduce[\s\S]*\.lp-btn-spinner[\s\S]*animation:\s*none/
    );
  });
});
