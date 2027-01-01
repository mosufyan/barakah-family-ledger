import AxeBuilder from "@axe-core/playwright";
import { coveredAtTheEnd, expect, expectNoSidewaysScroll, openApp, openLanding, openPlace, openTab, signedIn, startDaily, TABS, test, tooSmallToTap, openAssistant } from "./fixtures.js";

signedIn.describe("signed-in pages", () => {
  for (const tab of TABS) {
    signedIn(`${tab} fits the screen`, async ({ page }) => {
      await openApp(page);
      await openTab(page, tab);
      await expectNoSidewaysScroll(page);
      await page.setViewportSize({ width: 320, height: 640 });
      await expectNoSidewaysScroll(page);
    });
  }

  signedIn("the header fits at every common computer width", async ({ page }) => {
    signedIn.skip(test.info().project.name !== "desktop", "sets its own screen sizes");
    await openApp(page);
    for (const width of [900, 1024, 1180, 1280, 1366, 1380, 1440, 1460, 1499, 1500, 1536, 1680, 1920, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      await expectNoSidewaysScroll(page);
    }
  });

  signedIn("amounts put the minus sign first", async ({ page }) => {
    await openApp(page);
    await expect(page.locator(".b-hero")).toBeVisible();
    expect(await page.locator("main").innerText()).not.toMatch(/[$₹]-/);
  });

  signedIn("More stays open, and the keyboard stays put, while the page redraws", async ({ page }) => {
    await openApp(page);
    const more = page.locator(".b-more");
    signedIn.skip(!(await more.isVisible()), "wide screens show every page in the bar");
    await more.click();
    // The same redraw as when something has finished loading.
    await page.evaluate(() => document.querySelector('.tabs-rest [data-action="toggle-theme"]').click());
    await expect(more).toHaveAttribute("aria-expanded", "true");
    await page.locator('.tabs-rest [data-tab="activity"]').press("Enter");
    await expect(page.getByRole("heading", { name: "Activity", level: 1 })).toBeVisible();
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await expect(more).toBeFocused();
  });

  signedIn("the Assistant button keeps its name when scrolling shrinks it to an icon", async ({ page }) => {
    await openApp(page);
    signedIn.skip(test.info().project.name !== "phone", "only phones have this button");
    const ask = page.locator('[data-action="open-assistant"]');
    await expect(ask).toBeVisible();
    // What scrolling down does: the words go and the icon stays.
    await page.evaluate(() => document.documentElement.classList.add("is-reading"));
    await expect(ask.locator("span")).toBeHidden();
    await expect(ask).toHaveAccessibleName("Ask Barakah");
  });

  signedIn("text fields are at least 16px on touch screens", async ({ page, hasTouch }) => {
    signedIn.skip(!hasTouch, "iPhones zoom in on smaller fields; only matters for touch");
    await openApp(page);
    for (const tab of TABS) {
      await openTab(page, tab);
      const small = await page
        .locator("main :is(input:not([type=checkbox], [type=radio], [type=range], [type=file]), select, textarea):visible")
        .evaluateAll((els) =>
          els.filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16).map((el) => el.outerHTML.slice(0, 120))
        );
      expect(small, tab).toEqual([]);
    }
  });
});

signedIn.describe("a finger can reach it", () => {
  signedIn.beforeEach(({ hasTouch }) => signedIn.skip(!hasTouch, "44 px matters where people tap"));

  signedIn("the Family money switch, with a short sign or a three-letter code", async ({ page }) => {
    await openApp(page);
    await openTab(page, "dashboard");
    expect(await tooSmallToTap(page, '.b-tools [data-action="dash-currency"]')).toEqual([]);
    // A household with a third currency shows its code, and a narrow one must not shrink the button.
    await page.locator('.b-tools [data-action="dash-currency"]').evaluate((el) => {
      el.classList.add("is-code");
      el.textContent = "Fr.";
    });
    expect(await tooSmallToTap(page, '.b-tools [data-action="dash-currency"]')).toEqual([]);
  });

  signedIn("Daily's days, its + and the Budget's switches and move buttons", async ({ page }) => {
    await openApp(page);
    await startDaily(page);
    await openTab(page, "daily/overview");
    const view = page.viewportSize();
    // The smallest iPhone on sale is 375 wide.
    for (const width of [view.width, 375]) {
      await page.setViewportSize({ width, height: view.height });
      expect(await tooSmallToTap(page, ".d-grid .d-cell"), `days at ${width}`).toEqual([]);
      if (await page.locator(".d-add").isVisible()) expect(await tooSmallToTap(page, ".d-add"), `+ at ${width}`).toEqual([]);
    }
    await page.setViewportSize(view);
    await openTab(page, "daily/budget");
    await page.getByRole("button", { name: "Budget settings" }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(await tooSmallToTap(page, "dialog .d-order :is(button, input)")).toEqual([]);
  });

  signedIn("the assistant's permission boxes", async ({ page }) => {
    await openApp(page);
    await openPlace(page, "owner/assistant/permissions");
    expect(await tooSmallToTap(page, '.assistant-site-controls input[type="checkbox"]')).toEqual([]);
  });
});

test("a finger can reach the links around the forms before signing in", async ({ page, hasTouch }) => {
  test.skip(!hasTouch, "44 px matters where people tap");
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
  expect(await tooSmallToTap(page, ".h-tile, .h-main"), "home").toEqual([]);
  for (const screen of ["login", "request"]) {
    await page.goto("/");
    await openLanding(page, screen);
    expect(await tooSmallToTap(page, ".lp-panel :is(a[href], button)"), screen).toEqual([]);
  }
  await page.locator('[data-lp="login"]:visible').first().click();
  await page.locator('[data-lp="forgot"]').click();
  await expect(page.locator('[data-lp-form="forgot"]')).toBeVisible();
  expect(await tooSmallToTap(page, ".lp-panel :is(a[href], button)"), "forgot").toEqual([]);
});

signedIn.describe("nothing floats over the end of a page", () => {
  for (const tab of [...TABS, "daily/overview", "daily/budget", "daily/wallets"]) {
    signedIn(`${tab}: the last buttons are clear of the chat button and the bars`, async ({ page }) => {
      await openApp(page);
      if (tab.startsWith("daily")) await startDaily(page);
      await openTab(page, tab);
      if (tab === "daily/overview") await page.locator('.d-segments [data-v="list"]').click();
      const view = page.viewportSize();
      // A short window and, on a computer, a narrow one as well: the end of the page must still clear what floats.
      for (const [width, height] of [[view.width, view.height], [view.width, 560], ...(view.width > 1000 ? [[900, 700]] : [])]) {
        await page.setViewportSize({ width, height });
        await expect.poll(() => coveredAtTheEnd(page), { message: `${width} by ${height}`, timeout: 8_000 }).toEqual([]);
      }
    });
  }
});

signedIn("lists with a button on every row end clear of the chat button", async ({ page }) => {
  await openApp(page);
  const view = page.viewportSize();
  for (const place of ["owner/people/members", "owner/people/invites", "owner/shares", "owner/assistant/permissions", "settings/backup"]) {
    await openPlace(page, place);
    for (const [width, height] of [[view.width, view.height], [view.width, 560], ...(view.width > 1000 ? [[900, 700]] : [])]) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => coveredAtTheEnd(page), { message: `${place} at ${width} by ${height}`, timeout: 8_000 }).toEqual([]);
    }
    await page.setViewportSize(view);
  }
});

signedIn.describe("assistant", () => {
  signedIn("opens inside the screen and fills it on phones", async ({ page }) => {
    await openApp(page);
    await openAssistant(page);
    const panel = page.locator('[data-assistant-panel="1"]');
    await expect(panel).toBeVisible();
    const view = page.viewportSize();
    const box = await panel.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(view.width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(view.height + 1);
    if (view.width < 640) {
      expect(Math.round(box.width)).toBe(view.width);
      expect(Math.round(box.height)).toBe(view.height);
    }
    await expect(panel.getByLabel("Message", { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(panel.locator('[data-assistant-send="1"]')).toBeInViewport({ ratio: 1 });
  });

  signedIn("shows it is thinking, then answers", async ({ page }) => {
    let answer;
    const held = new Promise((resolve) => (answer = resolve));
    await page.route("**/api/assistant/ask", async (route) => {
      await held;
      await route.fulfill({ json: { ok: true, answer: "Zakat due is $1,687.76.", remaining: { question: 39 } } });
    });
    await openApp(page);
    await openAssistant(page);
    await page.getByLabel("Message", { exact: true }).fill("How much zakat is due?");
    await page.locator('[data-assistant-send="1"]').click();
    await expect(page.locator("[data-assistant-thinking]")).toBeVisible();
    await expect(page.locator('[data-assistant-send="1"]')).toBeDisabled();
    answer();
    await expect(page.getByText("Zakat due is $1,687.76.")).toBeVisible();
    await expect(page.locator("[data-assistant-thinking]")).toHaveCount(0);
  });
});

signedIn("assistant gives the same zakat as the Zakat page", async ({ page }) => {
  // Tests share one household, so another one may change the figures between the two looks.
  await expect(async () => {
    await openApp(page);
    await openTab(page, "zakat");
    const due = await page.locator(".zakat-due-row .num").innerText();
    // The page stays on the year last looked at, and the assistant means this year: ask about the one shown.
    const year = await page.locator(".b-pager .d-pager-name").first().innerText();
    await openAssistant(page);
    await page.getByLabel("Message", { exact: true }).fill(`How much zakat is due for ${year.trim()}?`);
    await page.locator('[data-assistant-send="1"]').click();
    await expect(page.locator(".assistant-msg--assistant").last()).toContainText(due.trim(), { timeout: 5000 });
  }).toPass();
});

for (const theme of ["light", "dark"]) {
  signedIn(`assistant chart legend is readable in ${theme} mode`, async ({ page, problems }) => {
    await openApp(page, theme);
    await openAssistant(page);
    await page.getByLabel("Message", { exact: true }).fill("What are our top spending categories in 2026?");
    await page.locator('[data-assistant-send="1"]').click();
    const rows = page.locator(".assistant-chart-legend li");
    await expect(rows.first()).toBeVisible({ timeout: 30_000 });
    await expect(rows.first()).toContainText("%");
    const size = await rows.first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(size).toBeGreaterThanOrEqual(12);
    const swatches = await rows
      .locator("i")
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor));
    expect(new Set(swatches).size).toBe(swatches.length);
    expect(swatches).not.toContain("rgb(0, 0, 0)");
    const { violations } = await new AxeBuilder({ page })
      .include(".assistant-chart-legend")
      .withRules(["color-contrast"])
      .analyze();
    expect(violations).toEqual([]);
    // The chart library also tries inline styles while measuring; the policy blocks those.
    const other = problems.filter((p) => !/inline style/.test(p));
    problems.splice(0, problems.length, ...other);
  });
}

signedIn("export opens from Family, and the finished file fits the screen", async ({ page }) => {
  await openApp(page);
  await page.locator('[data-action="export-menu"]').click();
  const make = page.locator("[data-reports-make]");
  await expect(make).toHaveText("Make the PDF");
  await expectNoSidewaysScroll(page);
  // With the keyboard: the arrows change the kind of file, and the button says so.
  await page.locator('input[name="format"]:checked').focus();
  await page.keyboard.press("ArrowRight");
  await expect(make).toHaveText("Make the Excel file");
  await expect(page.locator('input[name="format"][value="excel"]')).toBeFocused();
  await make.click();
  const done = page.locator("dialog:has(.r-finished)");
  await expect(done.getByRole("cell", { name: "Brand" })).toBeVisible();
  await expect(done.getByRole("button", { name: "Download" })).toBeInViewport({ ratio: 1 });
  await expectNoSidewaysScroll(page);
  await page.keyboard.press("Escape");
  await expect(done).toHaveCount(0);
  await expect(make).toBeFocused();
});

test.describe("signed-out pages", () => {
  test("home fits the screen", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toBeVisible();
    await expectNoSidewaysScroll(page);
    await page.setViewportSize({ width: 320, height: 640 });
    await expectNoSidewaysScroll(page);
  });

  for (const screen of ["login", "request"]) {
    test(`${screen} fits the screen`, async ({ page }) => {
      await page.goto("/");
      await openLanding(page, screen);
      await expectNoSidewaysScroll(page);
      await page.setViewportSize({ width: 320, height: 640 });
      await expectNoSidewaysScroll(page);
    });
  }
});
