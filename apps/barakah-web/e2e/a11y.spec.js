import AxeBuilder from "@axe-core/playwright";
import { expect, openApp, openLanding, openTab, signedIn, TABS, test, openAssistant } from "./fixtures.js";

/** WCAG A/AA rules, including text contrast. */
async function expectAccessible(page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    // The header photo button shows initials; its label already says the full name.
    .disableRules(["label-content-name-mismatch"])
    .analyze();
  const summary = violations.flatMap((v) =>
    v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} — ${(n.any[0]?.message || "").slice(0, 160)}`)
  );
  expect(summary).toEqual([]);
}

for (const theme of ["light", "dark"]) {
  for (const tab of [...TABS, "daily/overview", "daily/budget", "daily/wallets"]) {
    signedIn(`${tab} is readable in ${theme} mode`, async ({ page }) => {
      await openApp(page, theme);
      await openTab(page, tab);
      await expect(page.locator(".toast.show")).toHaveCount(0);
      await expectAccessible(page);
    });
  }

  signedIn(`assistant is readable in ${theme} mode`, async ({ page }) => {
    await openApp(page, theme);
    await openAssistant(page);
    await expect(page.locator('[data-assistant-panel="1"]')).toBeVisible();
    await expect(page.locator(".toast.show")).toHaveCount(0);
    await expectAccessible(page);
  });

  test(`home and sign-in are readable in ${theme} mode`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("family-ledger-theme", t), theme);
    await page.goto("/");
    await expect(page.locator("h1")).toBeVisible();
    await expectAccessible(page);
    await openLanding(page, "login");
    await expectAccessible(page);
  });

  test(`How it works is readable in ${theme} mode, with every band's chips and steps`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("family-ledger-theme", t), theme);
    await page.goto("/how-it-works");
    await expect(page.locator("[data-h-band]")).toHaveCount(6);
    await expectAccessible(page);
    // The last feature of every band, and an open question: other words on the same colours.
    await page.evaluate(() => document.querySelectorAll("[data-h-band] [role=tablist]").forEach((list) => list.lastElementChild.click()));
    await page.locator("#questions summary").first().click();
    await expectAccessible(page);
  });
}

test("the light and dark switch changes the pages before signing in", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
  const look = () => page.evaluate(() => {
    const at = getComputedStyle(document.querySelector(".lp"));
    return `${at.backgroundImage} ${getComputedStyle(document.querySelector("h1")).color}`;
  });
  const flip = async () => {
    const button = page.locator(".lp .theme-toggle").first();
    if (!(await button.isVisible())) await page.locator(".lp-nav-toggle").click();
    await button.click();
  };
  const light = await look();
  await flip();
  await expect.poll(look).not.toBe(light);
  await flip();
  await expect.poll(look).toBe(light);
});
