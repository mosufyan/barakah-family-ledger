import AxeBuilder from "@axe-core/playwright";
import { expect, expectNoSidewaysScroll, signedIn, test } from "./fixtures.js";

const HOW = "/how-it-works";
/** Each band's own deep colour, the same in light and dark. */
const DEEP = { track: "rgb(12, 79, 84)", family: "rgb(43, 47, 115)", give: "rgb(92, 59, 18)", ask: "rgb(76, 33, 85)", share: "rgb(23, 73, 44)", protect: "rgb(94, 37, 32)" };

async function expectAccessible(page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} — ${(n.any[0]?.message || "").slice(0, 160)}`))).toEqual([]);
}
const pathOf = (page) => page.evaluate(() => location.pathname + location.hash);
const small = (all) => all.filter((x) => { const box = x.getBoundingClientRect(); return box.height < 43.5 || box.width < 43.5; }).length;

for (const theme of ["light", "dark"]) {
  test(`the home page is short: six tiles, no clips, one way to see how it works (${theme})`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("family-ledger-theme", t), theme);
    await page.goto("/");
    await expect(page.locator("h1")).toHaveText("Barakah");
    const tiles = page.locator(".h-tile");
    await expect(tiles).toHaveCount(6);
    expect(await tiles.locator("strong").allInnerTexts()).toEqual(["Track", "Family", "Give", "Ask", "Share", "Protect"]);
    // Every tile has a coloured badge of its own, never gray.
    const badges = await tiles.locator(".d-badge").evaluateAll((all) => all.map((x) => getComputedStyle(x).backgroundImage));
    expect(new Set(badges).size).toBe(6);
    for (const badge of badges) expect(badge).toContain("gradient");
    // No clip, phone, browser window or question on this page.
    await expect(page.locator("video, .r-phone, .r-browser, details, [data-h-band]")).toHaveCount(0);
    expect(await page.locator(".h-tile, .h-main").evaluateAll(small)).toBe(0);
    await expectNoSidewaysScroll(page);
    await expectAccessible(page);
    // The one button opens the page at its own address, and Back returns here.
    await page.getByRole("link", { name: "See how it works" }).click();
    await expect(page.getByRole("heading", { name: "How it works", level: 1 })).toBeVisible();
    expect(await pathOf(page)).toBe(HOW);
    await page.goBack();
    await expect(page.locator(".h-tile")).toHaveCount(6);
    expect(await pathOf(page)).toBe("/");
  });

  test(`How it works has a coloured band for each part, readable in ${theme} mode`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("family-ledger-theme", t), theme);
    await page.goto(HOW);
    await expect(page.getByRole("heading", { name: "How it works", level: 1 })).toBeVisible();
    await expect(page.getByText("Real clips and pictures of the iPhone app, with a made-up family. Everything here also works on the website.")).toBeVisible();
    const bands = page.locator("[data-h-band]");
    await expect(bands).toHaveCount(6);
    // Six different deep colours, the same whichever theme is on, each with light text.
    const colours = await bands.evaluateAll((all) => Object.fromEntries(all.map((x) => [x.id, getComputedStyle(x).backgroundColor])));
    expect(colours).toEqual(DEEP);
    expect(await bands.evaluateAll((all) => all.every((x) => getComputedStyle(x.querySelector("h2")).color === "rgb(255, 255, 255)"))).toBe(true);
    // A band is as wide as the window.
    expect(await bands.evaluateAll((all) => all.every((x) => Math.abs(x.getBoundingClientRect().width - document.documentElement.clientWidth) < 1))).toBe(true);
    // The selected chip is filled with the band's own bright colour, with dark words on it.
    const chosen = await bands.evaluateAll((all) => all.map((x) => { const at = getComputedStyle(x.querySelector('[role=tab][aria-selected="true"]')); return `${at.backgroundColor} ${at.color}`; }));
    expect(new Set(chosen).size).toBe(6);
    for (const look of chosen) expect(look).toMatch(/ rgb\(16, 24, 26\)$/);
    expect(await page.locator("[data-h-tab], [data-h-pause], .h-jump a, .lp-how a.lp-brand").evaluateAll(small)).toBe(0);
    // No ALL-CAPS labels anywhere.
    expect(await page.locator(".lp-how main *").evaluateAll((all) => all.filter((x) => getComputedStyle(x).textTransform === "uppercase").length)).toBe(0);
    await expectNoSidewaysScroll(page);
    await expectAccessible(page);
    // Protection and questions follow the bands, and both ways in are offered again at the end.
    await expect(page.locator("#protected dt")).toHaveCount(6);
    await page.locator("#questions summary").first().click();
    await expect(page.locator("#questions details").first().locator("p")).toBeVisible();
    await expect(page.locator("#questions").getByRole("button", { name: "Sign in" })).toBeVisible();
    await expect(page.locator("#questions").getByRole("button", { name: "Request access" })).toBeVisible();
    await expectAccessible(page);
  });
}

test("chips change the words and the clip, and the arrow keys move between them", async ({ page }) => {
  await page.goto(HOW);
  const track = page.locator("#track");
  const tabs = track.getByRole("tab");
  const clip = () => track.locator(".h-show :is(video, img)").getAttribute("src");
  await expect(track.locator(".h-words h3")).toHaveText("Add everyday spending");
  expect(await clip()).toBe("/clips/ios/add-transaction.mp4");
  await expect(track.locator(".h-steps li").first()).toBeVisible();
  await tabs.nth(1).click();
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "false");
  await expect(track.locator(".h-words h3")).not.toHaveText("Add everyday spending");
  expect(await clip()).toBe("/clips/ios/daily-repeat.mp4");
  await expect(track.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", await tabs.nth(1).getAttribute("id"));
  await tabs.nth(1).press("ArrowRight");
  await expect(tabs.nth(2)).toBeFocused();
  await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true");
  expect(await clip()).toBe("/clips/ios/daily-overview.mp4");
  await tabs.nth(2).press("ArrowLeft");
  await expect(tabs.nth(1)).toBeFocused();
  await tabs.nth(1).press("End");
  await expect(tabs.last()).toBeFocused();
  await expect(tabs.last()).toHaveAttribute("aria-selected", "true");
  await tabs.last().press("ArrowRight");
  await expect(tabs.first()).toBeFocused();
  // Only the chosen chip is in the Tab order, and focus can be seen on the dark band.
  expect(await tabs.evaluateAll((all) => all.filter((x) => x.tabIndex === 0).length)).toBe(1);
  expect(await tabs.first().evaluate((x) => getComputedStyle(x).outlineColor)).toBe("rgb(255, 255, 255)");
  // Another band is left alone.
  await expect(page.locator("#family .h-words h3")).toHaveText(/.+/);
  await expect(page.locator("#family").getByRole("tab").first()).toHaveAttribute("aria-selected", "true");
});

test("every feature shows exactly one iPhone and no browser window, and every clip and picture is served", async ({ page }) => {
  const asked = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname.startsWith("/clips/web/")) asked.push(request.url()); });
  await page.goto(HOW);
  await expect(page.locator("[data-h-band]")).toHaveCount(6);
  const seen = await page.evaluate(() => [...document.querySelectorAll("[data-h-tab]")].map((tab) => {
    tab.click();
    const panel = tab.closest("[data-h-band]").querySelector(".h-panel");
    const media = panel.querySelector(".r-phone :is(video, img)");
    return {
      id: tab.dataset.hTab, phones: panel.querySelectorAll(".r-phone").length, media: panel.querySelectorAll("video, img").length,
      browsers: document.querySelectorAll(".r-browser, .g-chrome, .g-browser").length, steps: panel.querySelectorAll(".h-steps li").length,
      words: panel.querySelector("h3").textContent.length > 3 && panel.querySelector(".h-words p").textContent.length > 10,
      src: media.getAttribute("src"), poster: media.getAttribute("poster"), video: media.tagName === "VIDEO", pause: panel.querySelectorAll("[data-h-pause]").length,
      quiet: media.tagName !== "VIDEO" || (media.muted && media.loop && media.hasAttribute("playsinline") && media.preload === "none" && !media.autoplay),
    };
  }));
  expect(seen.length).toBeGreaterThanOrEqual(33);
  for (const one of seen) {
    expect(one, one.id).toMatchObject({ phones: 1, media: 1, browsers: 0, words: true, quiet: true });
    expect(one.steps, one.id).toBeGreaterThanOrEqual(2);
    // A clip has its Pause button and its opening picture; a still has neither.
    expect(one.pause, one.id).toBe(one.video ? 1 : 0);
    expect(Boolean(one.poster), one.id).toBe(one.video);
    expect(one.src, one.id).toMatch(one.video ? /^\/clips\/ios\/[a-z-]+\.mp4$/ : /^\/screens\/ios\/[a-zA-Z-]+\.jpg$/);
  }
  expect(seen.filter((one) => one.video).length).toBeGreaterThanOrEqual(27);
  const missing = [];
  for (const src of new Set(seen.flatMap((one) => [one.src, one.poster]).filter(Boolean))) {
    const res = await page.request.get(src);
    const kind = src.endsWith(".mp4") ? /video\/mp4/ : /image\/jpeg/;
    if (res.status() !== 200 || !kind.test(res.headers()["content-type"] || "")) missing.push(src);
  }
  expect(missing).toEqual([]);
  // The website's own clips are for its guides, after signing in.
  expect(asked).toEqual([]);
});

test("a clip plays while it is on screen, and Pause stops it and stays chosen", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(HOW);
  const track = page.locator("#track");
  await track.locator(".h-show").scrollIntoViewIfNeeded();
  const clips = track.locator("video[data-clip]");
  await expect(clips).toHaveCount(1);
  await expect.poll(() => clips.evaluateAll((all) => all.every((v) => !v.paused && v.currentTime > 0.3)), { timeout: 15_000 }).toBe(true);
  // A clip further down the page has not started.
  expect(await page.locator("#protect video[data-clip]").evaluate((v) => v.paused && v.currentTime === 0)).toBe(true);
  await track.getByRole("button", { name: "Pause" }).click();
  await expect(track.getByRole("button", { name: "Play" })).toHaveAttribute("aria-pressed", "true");
  expect(await clips.evaluateAll((all) => all.every((v) => v.paused))).toBe(true);
  // It stays stopped: after scrolling away and back, and when another feature is chosen.
  await page.locator("#questions").scrollIntoViewIfNeeded();
  await track.locator(".h-show").scrollIntoViewIfNeeded();
  await track.getByRole("tab").nth(1).click();
  await page.waitForTimeout(800);
  expect(await clips.evaluateAll((all) => all.every((v) => v.paused && v.currentTime === 0))).toBe(true);
  await expect(track.getByRole("button", { name: "Play" })).toBeVisible();
  // The other bands keep their own choice.
  await expect(page.locator("#family").getByRole("button", { name: "Pause" })).toBeVisible();
  await track.getByRole("button", { name: "Play" }).click();
  await expect(track.getByRole("button", { name: "Pause" })).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => clips.evaluateAll((all) => all.every((v) => !v.paused))).toBe(true);
  // Scrolled away, it stops.
  await page.locator("#questions").scrollIntoViewIfNeeded();
  await expect.poll(() => clips.evaluateAll((all) => all.every((v) => v.paused))).toBe(true);
});

test("Play pressed while the clips are scrolled out of sight starts nothing until they show again", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(HOW);
  const track = page.locator("#track");
  const clips = track.locator("video[data-clip]");
  await track.locator(".h-show").scrollIntoViewIfNeeded();
  await expect.poll(() => clips.evaluateAll((all) => all.every((v) => !v.paused)), { timeout: 15_000 }).toBe(true);
  // The button sits under the clips: with it at the top of the window, the clips are above the window.
  const button = track.locator("[data-h-pause]");
  await button.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await expect.poll(() => clips.evaluateAll((all) => all.every((v) => v.paused))).toBe(true);
  expect(await track.locator(".r-phone").evaluate((pair) => pair.getBoundingClientRect().bottom)).toBeLessThanOrEqual(0);
  // Stop, then start again, as someone who cannot see the clips might. Safari and Firefox scroll to exactly here for the click.
  await button.evaluate((el) => { el.click(); el.click(); });
  await expect(button).toHaveText("Pause");
  expect(await clips.evaluateAll((all) => all.every((v) => v.paused)), "nothing plays out of sight").toBe(true);
  // Back on screen, they play, because that is what was chosen.
  await track.locator(".h-show").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect.poll(() => clips.evaluateAll((all) => all.every((v) => !v.paused))).toBe(true);
});

test("with motion turned down, clips wait for the visitor to press Play", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(HOW);
  const track = page.locator("#track");
  await track.locator(".h-show").scrollIntoViewIfNeeded();
  const clips = track.locator("video[data-clip]");
  await expect(clips).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Pause" })).toHaveCount(0);
  await page.waitForTimeout(1200);
  expect(await page.locator("video[data-clip]").evaluateAll((all) => all.every((v) => v.paused && v.currentTime === 0))).toBe(true);
  await track.getByRole("tab").nth(1).click();
  await page.waitForTimeout(600);
  expect(await clips.evaluateAll((all) => all.every((v) => v.paused && v.currentTime === 0))).toBe(true);
  await track.getByRole("button", { name: "Play" }).click();
  // Some browsers scroll the clips out of sight to reach the button; they play once they show.
  await track.locator(".h-show").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect.poll(() => clips.evaluateAll((all) => all.every((v) => !v.paused))).toBe(true);
  await expect(track.getByRole("button", { name: "Pause" })).toBeVisible();
});

test("a tile opens its own part, an address with # lands on it, and Back returns home", async ({ page }) => {
  const top = (id) => page.locator(`#${id}`).evaluate((x) => Math.abs(Math.round(x.getBoundingClientRect().top)));
  await page.goto("/");
  await page.locator(".h-tile", { hasText: "Share" }).click();
  await expect(page.locator("#share")).toBeVisible();
  expect(await pathOf(page)).toBe(`${HOW}#share`);
  await expect.poll(() => top("share")).toBe(0);
  // The jump row moves within the page, and Back undoes it before leaving the page.
  await page.locator(".h-jump").scrollIntoViewIfNeeded();
  await page.locator(".h-jump a", { hasText: "Questions" }).click();
  await expect.poll(() => pathOf(page)).toBe(`${HOW}#questions`);
  await expect(page.locator("#questions h2")).toBeInViewport();
  await page.goBack();
  await expect.poll(() => pathOf(page)).toBe(`${HOW}#share`);
  await expect(page.locator("[data-h-band]")).toHaveCount(6);
  await page.goBack();
  await expect(page.locator(".h-tile")).toHaveCount(6);
  expect(await pathOf(page)).toBe("/");
  await page.goForward();
  await expect(page.locator("[data-h-band]")).toHaveCount(6);
  // Opened directly, as a shared link.
  await page.goto(`${HOW}#give`);
  await expect(page.locator("#give h2")).toHaveText("Give");
  await expect.poll(() => top("give")).toBe(0);
  await page.goto(HOW);
  await expect(page.getByRole("heading", { name: "How it works", level: 1 })).toBeInViewport();
});

test("the name at the top goes home, and signing in leaves the page's address", async ({ page }) => {
  await page.goto(HOW);
  await page.locator(".lp-how a.lp-brand").click();
  await expect(page.locator(".h-tile")).toHaveCount(6);
  expect(await pathOf(page)).toBe("/");
  await page.goBack();
  await expect(page.locator("[data-h-band]")).toHaveCount(6);
  await page.locator("#questions").getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator('[data-lp-form="login"]')).toBeVisible();
  expect(await pathOf(page)).toBe("/");
  await page.goBack();
  await expect(page.getByRole("heading", { name: "How it works", level: 1 })).toBeVisible();
});

test("nothing is wider than the screen, from a small phone to a 4K monitor", async ({ page }) => {
  for (const width of [320, 390, 768, 1280, 1920, 3840]) {
    await page.setViewportSize({ width, height: width >= 1280 ? Math.round(width * 0.5625) : 800 });
    for (const address of ["/", HOW]) {
      await page.goto(address);
      await expect(page.locator(address === "/" ? ".h-tile" : "[data-h-band]")).toHaveCount(6);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${address} at ${width}`).toBeLessThanOrEqual(0);
      // Nothing pokes out of its band or its tile either.
      const out = await page.locator(".h-in *, .h-tile *, .h-top *, .h-plain *").evaluateAll((all) => all.filter((x) => { const box = x.getBoundingClientRect(); return box.width && (box.left < -0.5 || box.right > document.documentElement.clientWidth + 0.5); }).map((x) => x.className || x.tagName));
      expect(out, `${address} at ${width}`).toEqual([]);
    }
    // Words keep to a comfortable width; the band still spans the window.
    const size = await page.locator("#track").evaluate((x) => ({ band: x.getBoundingClientRect().width, inner: x.querySelector(".h-in").getBoundingClientRect().width, view: document.documentElement.clientWidth, rem: parseFloat(getComputedStyle(document.documentElement).fontSize) }));
    expect(Math.abs(size.band - size.view)).toBeLessThan(1);
    expect(size.inner).toBeLessThanOrEqual(76 * size.rem + 1);
  }
});

test("the iPhone keeps its shape and fits the window", async ({ page }, info) => {
  const sizes = info.project.name === "desktop" ? [[1280, 720], [1440, 900], [1920, 1080], [2560, 1440], [3840, 2160], [1024, 600]] : [[page.viewportSize().width, page.viewportSize().height]];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.goto(HOW);
    await expect(page.locator("[data-h-band]")).toHaveCount(6);
    const all = await page.locator(".h-panel").evaluateAll((panels) => panels.map((panel) => {
      const box = (q) => panel.querySelector(q).getBoundingClientRect();
      return { phone: box(".r-phone"), screen: box(".r-phone :is(video, img)"), words: box(".h-words"), steps: box(".h-steps") };
    }));
    expect(all.length).toBe(6);
    for (const { phone, screen, words, steps } of all) {
      // The screen has the iPhone 18 Pro's shape (402 x 874 points).
      expect(Math.abs(screen.width / screen.height - 402 / 874), `${width}x${height}`).toBeLessThan(0.01);
      if (width >= 900) {
        // Side by side: words and steps on the left, the phone on the right, never taller than 72% of the window.
        expect(phone.height, `${width}x${height}`).toBeLessThanOrEqual(Math.min(600, height * 0.72) + 0.5);
        expect(phone.left, `${width}x${height}`).toBeGreaterThan(words.right - 1);
        expect(phone.left, `${width}x${height}`).toBeGreaterThan(steps.right - 1);
        expect(steps.top).toBeGreaterThan(words.bottom - 1);
      } else {
        // Stacked: the name, the phone, then the steps.
        expect(phone.width, `${width}x${height}`).toBeLessThanOrEqual(280.5);
        expect(phone.top).toBeGreaterThan(words.bottom - 1);
        expect(steps.top).toBeGreaterThan(phone.bottom - 1);
      }
    }
  }
});

signedIn("someone signed in who opens the How it works address gets the app", async ({ page }) => {
  await page.goto(HOW);
  await expect(page.locator(".tabs")).toBeVisible();
  await expect(page.locator("[data-h-band], .lp")).toHaveCount(0);
});
