import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { openApp, openPlace, openTab, signedIn } from "./fixtures.js";

signedIn.use({ actionTimeout: 6000 });

const openGuides = async (page) => {
  await openPlace(page, "settings/guides");
  await expect(page.locator("[data-guide]").first()).toBeVisible();
};
// Colours are only right once nothing is fading in any more.
const settled = (page) => page.waitForFunction(() => !document.querySelector(".motion-reveal:not(.is-in)") && document.getAnimations().every((a) => a.playState !== "running" || a.effect.getTiming().iterations === Infinity));
const clean = async (page) => (await settled(page), expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].html}`)).toEqual([]));

for (const theme of ["light", "dark"]) {
  signedIn(`guides can be searched, played and tried (${theme})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await openApp(page, theme);
    await openGuides(page);
    expect(await page.locator("[data-guide]").count()).toBeGreaterThan(40);
    await clean(page);
    await page.getByPlaceholder("What do you want to do?").fill("gold price");
    await expect(page.locator("[data-guide]")).toHaveCount(1);
    await page.locator('[data-guide="gold"]').click();
    const window = page.locator(".g-window");
    await expect(window.getByRole("heading", { name: "Use today's gold and silver price" })).toBeFocused();
    // The real page is shown, and a step can be marked as the one being read.
    await expect.poll(() => window.locator(".r-browser img").evaluate((x) => x.complete && x.naturalWidth > 0)).toBe(true);
    await window.locator('[data-step="2"]').click();
    await expect(window.locator('[data-step="2"]')).toHaveAttribute("aria-current", "step");
    await clean(page);
    expect(await window.evaluate((w) => w.getBoundingClientRect().right <= innerWidth && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(window.getByRole("button", { name: "Try it" })).toBeInViewport({ ratio: 1 });
    await window.getByRole("button", { name: "Try it" }).click();
    await expect(window).toHaveCount(0);
    await expect(page.locator('.tabs [aria-current="page"], .tabs .active').first()).toBeAttached();
    await expect(page.locator(".b-top, .d-hero").first()).toContainText(/zakat/i);
  });
}

signedIn("every guide shows a real picture of the page it is about", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openApp(page);
  await openGuides(page);
  const missing = [];
  const seen = new Set();
  for (const id of await page.locator("[data-guide]").evaluateAll((all) => all.map((x) => x.dataset.guide))) {
    await page.locator(`[data-guide="${id}"]`).click();
    const src = await page.locator(".g-window .r-browser img").getAttribute("src");
    if (!seen.has(src)) {
      seen.add(src);
      const res = await page.request.get(src);
      if (!res.ok() || !/image\/jpeg/.test(res.headers()["content-type"] || "")) missing.push(`${id}: ${src}`);
    }
    await page.locator('[data-g="close"]').click();
  }
  expect(missing).toEqual([]);
});

signedIn("each page offers its demo once", async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) if (key.startsWith("barakah-guides-seen")) localStorage.removeItem(key);
  });
  await page.reload();
  const offer = page.locator(".g-offer");
  await expect(offer).toBeVisible();
  await clean(page);
  await offer.getByRole("button", { name: "Show me" }).click();
  await expect(page.locator(".g-window")).toContainText("See the year at a glance");
  await page.locator('[data-g="close"]').click();
  await openTab(page, "transactions");
  await offer.getByRole("button", { name: "Not now" }).click();
  await expect(offer).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".tabs")).toBeVisible();
  await expect(offer).toHaveCount(0);
});

signedIn("Try it in every guide opens the page it is about", async ({ page }) => {
  signedIn.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openApp(page);
  await openGuides(page);
  const ids = await page.locator("[data-guide]").evaluateAll((all) => all.map((x) => x.dataset.guide));
  const dead = [];
  for (const id of ids) {
    await openGuides(page);
    await page.locator(`[data-guide="${id}"]`).first().click();
    await page.locator('[data-g="try"]').click();
    await expect(page.locator(".g-window")).toHaveCount(0);
    // Either the Guide list has gone because another page is showing, or the assistant has opened over it.
    const moved = await page.evaluate(() => !document.querySelector("[data-guide]") || document.querySelector('[data-assistant-fab="1"]')?.getAttribute("aria-expanded") === "true");
    if (!moved) dead.push(id);
    await page.evaluate(() => document.querySelector('[data-assistant-fab="1"][aria-expanded="true"]')?.click());
  }
  expect(dead).toEqual([]);
});
