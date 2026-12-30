import { expect, openLanding, showMenu, signedIn, test } from "./fixtures.js";
import { OWNER } from "./household.js";

async function fillLogin(page, password = OWNER.password) {
  await page.goto("/");
  await openLanding(page, "login");
  const form = page.locator('[data-lp-form="login"]');
  await form.locator('[name="email"]').fill(OWNER.email);
  await form.locator('[name="password"]').fill(password);
  return form;
}

const overlay = (page) => page.locator("[data-loading-overlay]");

/** Hold a request until release() so the waiting screen can be checked. */
async function hold(page, url) {
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await page.route(url, async (route) => {
    await held;
    await route.continue();
  });
  return () => release();
}

test("Enter signs in, with a waiting ring until the ledger is open", async ({ page }) => {
  const releaseLogin = await hold(page, "**/api/auth/login");
  const releaseLedger = await hold(page, "**/api/ledger");
  const form = await fillLogin(page);
  await form.locator('[name="password"]').press("Enter");
  await expect(overlay(page)).toContainText("Signing you in…");
  await expect(overlay(page).locator(".fl-loading-ring")).toBeVisible();
  releaseLogin();
  await expect(overlay(page)).toContainText("Opening your family’s money…");
  releaseLedger();
  await expect(page.locator(".tabs")).toBeVisible();
  await expect(overlay(page)).toHaveCount(0);
});

test("a wrong password removes the ring and explains", async ({ page }) => {
  await page.route("**/api/auth/login", (route) =>
    route.fulfill({ status: 401, json: { ok: false, error: "Incorrect email or password" } })
  );
  const form = await fillLogin(page, "wrong-password");
  await form.locator('[name="password"]').press("Enter");
  await expect(page.getByText("Incorrect email or password").first()).toBeVisible();
  await expect(overlay(page)).toHaveCount(0);
});

test("the sign-in code screen appears for accounts with an authenticator", async ({ page }) => {
  await page.route("**/api/auth/login", (route) =>
    route.fulfill({ json: { ok: true, mfaRequired: true, mfaToken: "a".repeat(64) } })
  );
  const form = await fillLogin(page);
  await form.locator('[name="password"]').press("Enter");
  await expect(page.locator('[data-lp-form="mfa"]')).toBeVisible();
  await expect(overlay(page)).toHaveCount(0);
});

test("a backup code typed key by key reaches the server whole", async ({ page }) => {
  const BACKUP = "ab12c-3de4f-5ab6c-7de8f";
  await page.route("**/api/auth/login", (route) =>
    route.fulfill({ json: { ok: true, mfaRequired: true, mfaToken: "a".repeat(64) } })
  );
  await page.route("**/api/auth/mfa/verify", (route) =>
    route.fulfill({ status: 401, json: { ok: false, error: "That code is not right" } })
  );
  const form = await fillLogin(page);
  await form.locator('[name="password"]').press("Enter");
  const code = page.locator('[data-lp-form="mfa"] [name="code"]');
  // Real key presses: fill() would ignore the length limit of the box.
  await code.pressSequentially(BACKUP);
  await expect(code).toHaveValue(BACKUP);
  const sent = page.waitForRequest("**/api/auth/mfa/verify");
  await code.press("Enter");
  expect((await sent).postDataJSON().code).toBe(BACKUP);
});

test("signing out ends the session and clears the ledger from this browser", async ({ page }) => {
  const form = await fillLogin(page);
  await form.locator('[name="password"]').press("Enter");
  await expect(page.locator(".tabs")).toBeVisible();

  await page.route("**/api/auth/logout", (route) => route.abort());
  await showMenu(page);
  await page.locator('[data-action="logout"]').first().click();
  await expect(page.getByText("Could not sign out")).toBeVisible();
  await expect(page.locator(".tabs")).toBeVisible();

  await page.unroute("**/api/auth/logout");
  await showMenu(page);
  await page.locator('[data-action="logout"]').first().click();
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.locator(".tabs")).toHaveCount(0);
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  expect(stored).not.toContain("School fees");
  expect((await page.request.get("/api/ledger")).status()).toBe(401);
});

signedIn("a failed ledger load offers a retry instead of an empty ledger", async ({ page }) => {
  await page.route("**/api/ledger", (route) =>
    route.fulfill({ status: 500, json: { ok: false, error: "Could not load ledger" } })
  );
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Your family’s money could not be opened" })).toBeVisible();
  await expect(page.locator(".tabs")).toHaveCount(0);
  await page.unroute("**/api/ledger");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".tabs")).toBeVisible();
});
