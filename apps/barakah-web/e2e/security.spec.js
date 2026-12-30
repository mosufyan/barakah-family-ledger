import { readdir, readFile } from "node:fs/promises";
import { expect, openApp, openTab, signedIn, TABS, test } from "./fixtures.js";
import { LEDGER } from "./household.js";

test.describe("server", () => {
  test.skip(({ isMobile, hasTouch }) => isMobile || hasTouch, "Same on every screen size");

  for (const path of [
    "/api/ledger",
    "/api/members",
    "/api/invites",
    "/api/access-request",
    "/api/assistant/status",
    "/api/owner/assistant/policy",
    "/api/owner/assistant/sessions",
    "/api/console/health",
    "/api/owner/sign-ins",
  ]) {
    test(`${path} needs a sign-in`, async ({ request }) => {
      expect((await request.get(path)).status()).toBe(401);
    });
  }

  for (const path of ["/api/auth/login", "/api/auth/logout", "/api/auth/forgot-password", "/api/assistant/ask"]) {
    test(`${path} refuses other websites`, async ({ request }) => {
      const res = await request.post(path, { headers: { origin: "https://attacker.example" }, data: {} });
      expect(res.status()).toBe(403);
    });
  }

  test("pages carry the security headers", async ({ request }) => {
    const headers = (await request.get("/")).headers();
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["content-security-policy"]).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/);
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["permissions-policy"]).toContain("microphone=(self)");
  });

  test("private project files are never served", async ({ request }) => {
    for (const path of ["/.env", "/.git/config", "/package.json", "/lib/auth.js", "/migrations/001_household.sql"]) {
      const body = await (await request.get(path)).text();
      expect(body, path).not.toMatch(/\[core\]|"devDependencies"|scryptSync|create table/i);
    }
  });

  test("no keys or server code in the public files", async () => {
    const files = (await readdir("dist", { recursive: true })).filter((f) => /\.(js|html|css|map)$/.test(f));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const text = await readFile(`dist/${file}`, "utf8");
      expect(
        /postgres(ql)?:\/\/\w+:|\bre_[A-Za-z0-9]{20,}|\bxai-[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY|scryptSync/.test(text),
        file
      ).toBe(false);
    }
  });
});

signedIn("text typed by household members is never run as code", async ({ page }) => {
  const attack = '"><img src=x onerror="window.__hacked=1"><b data-injected>x</b>';
  const ledger = JSON.parse(JSON.stringify(LEDGER));
  for (const year of Object.values(ledger.years)) {
    for (const list of Object.values(year)) {
      if (Array.isArray(list)) for (const item of list) Object.assign(item, { label: attack, note: attack, notes: attack });
    }
  }
  ledger.audit = [{ at: "2026-12-13T16:17:55.000Z", message: attack }];
  ledger.customCategories = {
    expense: [{ id: "custom-hack", label: "Hack", icon: attack }],
    income: [],
    invest: [],
    fixed: [],
    zakat: [],
  };
  await page.route("**/api/ledger", (route) =>
    route.fulfill({ json: { ok: true, ledger, updatedAt: "2026-12-13T16:17:55.000Z" } })
  );
  await openApp(page);
  for (const tab of TABS) {
    await openTab(page, tab);
    await expect(page.locator("[data-injected]"), tab).toHaveCount(0);
  }
  expect(await page.evaluate(() => window.__hacked)).toBeUndefined();
});

test("words in the web address are never shown as Barakah's own", async ({ page }) => {
  await page.goto("/?authError=Call%20this%20number%20to%20unlock%20your%20account");
  await expect(page.getByRole("button", { name: /sign in/i }).first()).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Call this number");
});
