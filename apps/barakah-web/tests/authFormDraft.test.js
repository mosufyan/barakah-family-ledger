import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { renderLandingPage } from "../src/landing.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const main = readFileSync(join(root, "src/main.js"), "utf8");
const css = readFileSync(join(root, "src/style.css"), "utf8");

describe("auth form draft + validation UX", () => {
  it("forgot panel shows field errors and in-card alerts", () => {
    const html = renderLandingPage({
      screen: "forgot",
      authEmail: "bad",
      authError: "Complete the human verification and try again.",
      fieldErrors: { email: "Enter a valid email" },
    });
    expect(html).toContain("Enter a valid email");
    expect(html).toContain("lp-banner-in-card");
    expect(html).toContain("Complete the human verification");
  });

  it("request panel restores draft values into inputs", () => {
    const html = renderLandingPage({
      screen: "request",
      authDraft: {
        firstName: "Maryam",
        lastName: "Yusuf",
        email: "maryam@example.com",
        reason: "I need viewer access to our annual snapshot",
      },
      accessChallenge: { challengeId: "c1", csrf: "csrf1", prompt: "What is 2 + 2?" },
    });
    expect(html).toContain('value="Maryam"');
    expect(html).toContain('value="Yusuf"');
    expect(html).toContain('value="maryam@example.com"');
    expect(html).toContain("I need viewer access to our annual snapshot");
  });

  it("main keeps an authDraft and restores it on busy re-render", () => {
    expect(main).toMatch(/let authDraft/);
    expect(main).toMatch(/authDraft,/);
    expect(main).toMatch(/firstName:\s*String\(data\.get\("firstName"\)/);
  });

  it("validates landing fields before Turnstile", () => {
    expect(main).toContain("validateLandingFields");
    expect(main).toMatch(
      /validateLandingFields\(kind, data\)[\s\S]+turnstileState\.enabled && !turnstileToken/
    );
  });

  it("does not toast when the landing banner already shows the error", () => {
    expect(main).toMatch(/landingAuthError = err\.message \|\| "Something went wrong";/);
    expect(main).not.toMatch(
      /landingAuthError = err\.message \|\| "Something went wrong";\s*\n\s*toast\(landingAuthError\);/
    );
  });

  it("uses at least 16px inputs on small screens to avoid iOS zoom", () => {
    expect(css).toMatch(
      /@media\s*\(max-width:\s*1023px\)[\s\S]{0,400}\.lp-field (input|textarea)[\s\S]{0,120}font-size:\s*16px/
    );
  });

  it("skips request autofocus on coarse pointers", () => {
    expect(main).toMatch(/pointer:\s*coarse/);
  });

  it("adopts empty cloud ledgers instead of keeping local seed", () => {
    expect(main).toMatch(
      /Always adopt the cloud document[\s\S]{0,200}normalizeState\(ledger\)/
    );
    expect(main).not.toMatch(
      /Object\.keys\(ledger\.years \|\| \{\}\)\.length\) \{\s*state = normalizeState\(ledger\);/
    );
  });

  it("closes txn modals when the active year changes", () => {
    expect(main).toMatch(
      /dataset\.action === "year"[\s\S]{0,120}closeTxnModals\(\)/
    );
  });

  it("clears magic-link hashes as soon as tokens are read", () => {
    expect(main).toMatch(/inviteToken = inviteTokenFromUrl\(\);/);
    expect(main).toMatch(/if \(inviteToken\) clearInviteFromUrl\(\);/);
    expect(main).toMatch(/if \(resetToken\) clearResetFromUrl\(\);/);
    expect(main).toMatch(/if \(bootstrapToken\) clearBootstrapFromUrl\(\);/);
  });
});
