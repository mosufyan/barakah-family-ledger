/** The website's own clips in "How to use Barakah": asked for only when a guide is opened, and led by the steps. */
import AxeBuilder from "@axe-core/playwright";
import { expect, expectNoSidewaysScroll, openApp, openPlace, signedIn } from "./fixtures.js";

signedIn.use({ actionTimeout: 8000 });

/** Every clip, or list of clips, the page has asked for. */
const askedFor = (page) => {
  const asked = [];
  page.on("request", (r) => /\/clips\/web\/|web-clips/.test(r.url()) && asked.push(new URL(r.url()).pathname));
  return asked;
};
const openGuide = async (page, id) => {
  await openPlace(page, "settings/guides");
  await page.locator(`[data-guide="${id}"]`).first().click();
  return page.locator(".g-window");
};
const now = (video) => video.evaluate((v) => ({ paused: v.paused, at: v.duration ? v.currentTime / v.duration : 0, muted: v.muted, loop: v.loop }));
const accessible = async (page) => {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect.getTiming().iterations === Infinity));
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].html}`)).toEqual([]);
};

for (const theme of ["light", "dark"]) {
  signedIn(`opening a guide plays its clip, and the steps follow it (${theme})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const asked = askedFor(page);
    await openApp(page, theme);
    await openPlace(page, "settings/guides");
    await expect(page.locator("[data-guide]").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(asked, "nothing is asked for before a guide is opened").toEqual([]);

    const window = await openGuide(page, "dashboard"), video = window.locator("video");
    await expect.poll(async () => (await now(video)).at).toBeGreaterThan(0);
    expect(await now(video)).toMatchObject({ paused: false, muted: true, loop: true });
    expect(asked.filter((x) => x.endsWith(".mp4")).every((x) => x.endsWith(theme === "dark" ? "/dashboard-dark.mp4" : "/dashboard.mp4"))).toBe(true);
    // The clip lies exactly over its still picture.
    expect(await window.locator(".r-browser").evaluate((x) => { const [a, b] = ["img", "video"].map((n) => x.querySelector(n).getBoundingClientRect()); return Math.max(Math.abs(a.top - b.top), Math.abs(a.width - b.width), Math.abs(a.height - b.height)); })).toBeLessThan(2);

    await window.getByRole("button", { name: "Pause" }).click();
    await expect(window.getByRole("button", { name: "Play" })).toBeVisible();
    const held = (await now(video)).at;
    await page.waitForTimeout(600);
    expect((await now(video)).at).toBe(held);
    await accessible(page);
    await expectNoSidewaysScroll(page);

    // A step goes to where it begins, and a paused clip stays paused.
    await window.locator('[data-step="2"]').click();
    await expect(window.locator('[data-step="2"]')).toHaveAttribute("aria-current", "step");
    await expect.poll(async () => (await now(video)).at).toBeGreaterThan(0.3);
    expect((await now(video)).paused).toBe(true);
    await window.locator('[data-step="0"]').click();
    await expect.poll(async () => (await now(video)).at).toBeLessThan(0.05);

    // By keyboard too. As the clip goes on, the step beside it changes.
    await window.getByRole("button", { name: "Play" }).focus();
    await page.keyboard.press("Enter");
    await video.evaluate((v) => { v.playbackRate = 4; });
    await expect(window.locator('[data-step="1"]')).toHaveAttribute("aria-current", "step");
    await expect(window.locator("[aria-current=step]")).toHaveCount(1);

    await window.getByRole("button", { name: "Close" }).click();
    await expect(page.locator("video")).toHaveCount(0);
  });
}

signedIn("with less motion, a guide stays still until Play is pressed", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const asked = askedFor(page);
  await openApp(page);
  const window = await openGuide(page, "zakat"), video = window.locator("video");
  await expect(window.getByRole("button", { name: "Play" })).toBeVisible();
  await page.waitForTimeout(700);
  expect((await now(video)).paused).toBe(true);
  expect(asked.filter((x) => x.endsWith(".mp4"))).toEqual([]);
  await expect.poll(() => window.locator(".r-browser img").evaluate((x) => x.naturalWidth)).toBeGreaterThan(0);
  await window.getByRole("button", { name: "Play" }).click();
  await expect.poll(async () => (await now(video)).at).toBeGreaterThan(0);
});

signedIn("a guide that cannot be filmed, or a clip that does not load, keeps its picture", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openApp(page);
  let window = await openGuide(page, "talk");
  await expect(window.locator(".r-browser img")).toBeVisible();
  await expect(window.locator("video, .g-play:visible")).toHaveCount(0);
  await window.getByRole("button", { name: "Close" }).click();
  await page.route("**/clips/web/**", (route) => route.abort());
  window = await openGuide(page, "gold");
  await expect(window.locator(".g-play")).toBeHidden();
  await expect(window.locator("video")).toHaveCount(0);
  await expect.poll(() => window.locator(".r-browser img").evaluate((x) => x.naturalWidth)).toBeGreaterThan(0);
  await window.locator('[data-step="1"]').click();
  await expect(window.locator('[data-step="1"]')).toHaveAttribute("aria-current", "step");
});
