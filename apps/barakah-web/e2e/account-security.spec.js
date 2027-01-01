import { expect, expectNoSidewaysScroll, openApp, openPlace, signedIn } from "./fixtures.js";

signedIn("settings shows password change and authenticator setup", async ({ page }) => {
  await openApp(page);
  await openPlace(page, "settings/security/authenticator");
  await expect(page.getByRole("button", { name: "Turn on authenticator" })).toBeVisible();
  await openPlace(page, "settings/security/password");
  await expect(page.locator("[data-change-password-current]")).toBeVisible();
  await expect(page.locator("[data-change-password-next]")).toBeVisible();
  await expect(page.getByRole("button", { name: "Change password" })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 640 });
  await expectNoSidewaysScroll(page);
  await expect(page.locator("[data-change-password-current]")).toBeVisible();
  // How the whole app is doing is the Barakah admin's; a household owner sees only its own sign-ins.
  await openPlace(page, "owner/safety/sign-ins");
  await expect(page.getByRole("heading", { name: "Sign-in activity" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send test alert" })).toHaveCount(0);
  await expectNoSidewaysScroll(page);
});
