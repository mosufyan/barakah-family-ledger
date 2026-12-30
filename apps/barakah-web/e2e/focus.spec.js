import { expect, openApp, openTab, signedIn } from "./fixtures.js";

/** Keyboard users: a pop-up holds focus, Escape closes it, and focus comes back to the button that opened it. */
async function inside(page, selector) {
  return page.evaluate((s) => Boolean(document.querySelector(s)?.contains(document.activeElement)), selector);
}

signedIn("a Family pop-up holds focus, closes on Escape and gives focus back", async ({ page }) => {
  await openApp(page);
  await openTab(page, "transactions");
  await page.locator('[data-action="txn-type"][data-value="fixed"]').click();
  const add = page.locator('[data-action="add-txn"]:visible').first();
  await add.focus();
  await page.keyboard.press("Enter");
  const modal = "[data-txn-add-modal]";
  await expect(page.locator(modal)).toBeVisible();
  await expect.poll(() => inside(page, modal)).toBe(true);
  for (let i = 0; i < 40; i += 1) {
    await page.keyboard.press("Tab");
    expect(await inside(page, modal), `Tab ${i + 1} stayed in the pop-up`).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(page.locator(modal)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.activeElement?.dataset?.action)).toBe("add-txn");
});

signedIn("the zakat pop-up closes on Escape too", async ({ page }) => {
  await openApp(page, "dark");
  await openTab(page, "zakat");
  const add = page.locator('[data-action="add-zakat-asset"]:visible').first();
  await add.click();
  await expect(page.locator("[data-zakat-asset-modal]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-zakat-asset-modal]")).toHaveCount(0);
});

signedIn("the keyboard ring is easy to see", async ({ page }) => {
  await openApp(page);
  await page.locator(".tabs .pill").first().focus();
  await page.keyboard.press("Tab");
  const ring = await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement);
    return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
  });
  expect(ring.style).toBe("solid");
  expect(ring.width).toBeGreaterThanOrEqual(3);
});
