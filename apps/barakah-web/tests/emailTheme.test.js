import { describe, expect, it } from "vitest";
import {
  accessRequestEmailTemplate,
  bootstrapSetupEmailTemplate,
  emailThemePalette,
  inviteEmailTemplate,
  normalizeEmailTheme,
  passwordResetEmailTemplate,
} from "../lib/email.js";

describe("normalizeEmailTheme", () => {
  it("accepts only light or dark", () => {
    expect(normalizeEmailTheme("dark")).toBe("dark");
    expect(normalizeEmailTheme("light")).toBe("light");
    expect(normalizeEmailTheme("neon")).toBe("light");
    expect(normalizeEmailTheme(undefined)).toBe("light");
  });
});

describe("emailThemePalette", () => {
  it("returns dark page background for dark theme", () => {
    expect(emailThemePalette("dark").pageBg).toBe("#0a2226");
    expect(emailThemePalette("light").pageBg).toBe("#eef4f3");
  });
});

describe("themed email templates", () => {
  const link = "https://barakah.mohammedsufyan.com/#invite=abc";

  it("invite email follows light and dark theme shells", () => {
    const light = inviteEmailTemplate({
      toName: "Maryam",
      toEmail: "maryam@example.com",
      role: "editor",
      link,
      invitedByName: "Yusuf",
      theme: "light",
    });
    expect(light.html).toContain('data-theme="light"');
    expect(light.html).toContain("background:#eef4f3");
    expect(light.html).toContain("Accept invite");
    expect(light.html).not.toContain("<script");
    // The logo is in every email, with the name in words beside it for when pictures are off.
    expect(light.html).toMatch(/<img src="https?:\/\/[^"]+\/pwa-192x192\.png" width="52" height="52" alt=""[^>]*><\/td>\s*<td[^>]*>Barakah</);

    const dark = inviteEmailTemplate({
      toName: "Maryam",
      toEmail: "maryam@example.com",
      role: "viewer",
      link,
      invitedByName: "Yusuf",
      theme: "dark",
    });
    expect(dark.html).toContain('data-theme="dark"');
    expect(dark.html).toContain("background:#0a2226");
    expect(dark.html).toContain("background:#102e32");
  });

  it("password reset, bootstrap, and access-request honor theme", () => {
    const reset = passwordResetEmailTemplate({
      toName: "Yusuf",
      toEmail: "yusuf@example.com",
      link: "https://example.com/#reset=1",
      theme: "dark",
    });
    expect(reset.html).toContain('data-theme="dark"');
    expect(reset.html).toContain("Set new password");

    const boot = bootstrapSetupEmailTemplate({
      toEmail: "owner@example.com",
      link: "https://example.com/#bootstrap=1",
      theme: "light",
    });
    expect(boot.html).toContain('data-theme="light"');
    expect(boot.html).toContain("Finish setup");

    const access = accessRequestEmailTemplate({
      when: "Tue",
      reviewUrl: "https://example.com/console",
      theme: "dark",
    });
    expect(access.html).toContain('data-theme="dark"');
    expect(access.html).not.toContain("<script>");
    expect(access.html).not.toContain("Please");
    expect(access.text).not.toContain("Why they want access");
    expect(access.html).toContain("Sign in to review");
    expect(access.subject).toBe("Barakah Family Ledger: new access request");
  });
});
