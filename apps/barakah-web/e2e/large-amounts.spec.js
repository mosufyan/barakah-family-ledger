import { expect, openApp, openTab, signedIn, test } from "./fixtures.js";
import { freshBook } from "../src/daily/book.js";

/**
 * Real households have six-figure totals and every kind of wallet. The page is loaded with a book
 * like that (made-up numbers), and every total must sit on one line, inside its tile, fully shown,
 * on phone, tablet, desktop and 4K.
 */
const KINDS = [
  ["spending", 14820, true], ["cash", 2150, true], ["savings", 72460, true], ["investing", 18375, true],
  ["retirement", 52640, false], ["children", 6120, false], ["debt", -3480, true], ["other", 28915, false],
];
const wallets = KINDS.map(([kind, opening, inNetWorth], i) => ({
  id: `w-large-${i}`, name: `Made-up ${kind}`, kind, icon: "creditcard.fill", color: "#3D7A9A",
  country: "US", currency: "USD", opening, inNetWorth, archived: false,
}));

async function withLargeBook(page) {
  await page.route("**/api/daily**", async (route) => {
    if (route.request().method() !== "GET" || new URL(route.request().url()).searchParams.has("of")) return route.continue();
    const res = await route.fetch();
    const body = await res.json();
    const book = body.book || freshBook();
    body.book = { ...book, wallets: [...wallets, ...book.wallets.filter((w) => !w.id.startsWith("w-large-"))] };
    await route.fulfill({ response: res, json: body });
  });
}

const SIZES = { phone: null, tablet: null, desktop: { width: 1440, height: 900 }, "4k": { width: 3840, height: 2160 } };

for (const [size, viewport] of Object.entries(SIZES)) {
  for (const theme of ["light", "dark"]) {
    signedIn(`wallet totals stay whole and readable with large amounts on ${size} (${theme})`, async ({ page }, info) => {
      const runsHere = viewport ? info.project.name === "desktop" : info.project.name === size;
      test.skip(!runsHere, "Each size runs once, on its own device");
      if (viewport) await page.setViewportSize(viewport);
      await withLargeBook(page);
      await openApp(page, theme);
      await openTab(page, "daily/wallets");
      const tiles = page.locator(".d-worth > div");
      await expect(tiles.first()).toBeVisible();
      await page.waitForTimeout(900); // past any entrance animation
      const report = await tiles.evaluateAll((all) => all.map((t) => {
        const amount = t.querySelector("strong");
        const line = parseFloat(getComputedStyle(amount).lineHeight) || parseFloat(getComputedStyle(amount).fontSize) * 1.3;
        return {
          name: t.querySelector("span")?.textContent,
          oneLine: amount.getBoundingClientRect().height <= line * 1.25,
          inside: amount.scrollWidth <= t.clientWidth + 1,
          shown: getComputedStyle(t).opacity === "1",
          top: Math.round(t.getBoundingClientRect().top),
        };
      }));
      expect(report.filter((r) => !r.oneLine || !r.inside || !r.shown)).toEqual([]);
      expect(report.length).toBeGreaterThanOrEqual(8);
      // Net worth leads on its own row.
      expect(report[0].name).toMatch(/Net worth|Everything/);
      expect(report.slice(1).every((r) => r.top > report[0].top)).toBe(true);
      await page.screenshot({ path: info.outputPath(`wallets-${size}-${theme}.png`) });
    });
  }
}
