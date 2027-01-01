import { mkdirSync } from "node:fs";
import { expect, expectNoSidewaysScroll, openApp, openPlace, openTab, signedIn } from "./fixtures.js";

const PICTURES = process.env.ZAKAT_PICTURES;

signedIn("Zakat has its own place right after Family, and every way in lands there", async ({ page }, info) => {
  await openApp(page);
  const pills = page.locator(".tabs .pill:visible"), zakat = page.locator('.tabs [data-tab="zakat"]');
  await expect(zakat).toHaveCount(1);
  expect((await pills.allInnerTexts()).slice(0, 5).map((x) => x.trim())).toEqual(["Daily", "Budget", "Wallets", "Family", "Zakat"]);
  const landed = async () => {
    await expect(zakat).toHaveAttribute("aria-current", "page");
    await expect(page.locator('.tabs [aria-current="page"]')).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1, name: "Zakat" })).toBeVisible();
    await expect(page.locator(".zakat-rules")).toBeVisible();
  };
  await zakat.click();
  await landed();
  await openTab(page, "transactions");
  await expect(page.locator(".b-switch button")).toHaveText(["Dashboard", "Transactions"]);
  await expect(zakat).not.toHaveAttribute("aria-current", "page");

  // A guide's Try it.
  await openPlace(page, "settings/guides");
  await page.locator('[data-guide="zakat"]').first().click();
  await page.getByRole("button", { name: "Try it" }).first().click();
  await landed();

  // The narrowest phone: every name whole, every button wide enough to touch, nothing over its neighbour.
  const usual = page.viewportSize();
  for (const width of [320, 375, 600, 768, 900, 1024, 1180, usual.width]) {
    await page.setViewportSize({ width, height: usual.height });
    const bad = await pills.evaluateAll((all) => all.filter((b, i) => {
      const box = b.getBoundingClientRect(), next = all[i + 1]?.getBoundingClientRect();
      const words = b.querySelector("span").getBoundingClientRect();
      return box.width < 44 || box.height < 44 || words.left < box.left - 1 || words.right > box.right + 1 || box.left < 0 || box.right > innerWidth + 1 || (next && next.top < box.bottom && next.left < box.right - 1);
    }).map((b) => b.textContent));
    if (PICTURES) { mkdirSync(PICTURES, { recursive: true }); await page.screenshot({ path: `${PICTURES}/${info.project.name}-place-${width}.png` }); }
    expect(bad, String(width)).toEqual([]);
    await expectNoSidewaysScroll(page);
  }
});
