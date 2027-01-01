import { randomUUID } from "node:crypto";
import { request, test as base, expect } from "@playwright/test";
import { AUTH_STATE } from "./household.js";
import { BASE_URL } from "../playwright.config.js";
import { freshBook } from "../src/daily/book.js";

export const TABS = ["dashboard", "transactions", "zakat", "activity", "settings", "owner"];

/** Every test: local requests only, and no uncaught errors or blocked content. */
export const test = base.extend({
  // Own address per test, so one run does not use up a visitor's request limits.
  // eslint-disable-next-line no-empty-pattern -- Playwright requires the braces
  extraHTTPHeaders: async ({}, use) => {
    await use({ "x-real-ip": `test-${randomUUID()}` });
  },
  problems: [
    async ({ page, browserName }, use) => {
      const problems = [];
      page.on("pageerror", (err) => problems.push(`page error: ${err.message}`));
      page.on("console", (msg) => {
        const text = msg.text();
        // The same policy is sent as a header, where frame-ancestors does work.
        if (/'frame-ancestors' is ignored/.test(text)) return;
        // Before every picture in WebKit, Playwright adds a <style> of its own and takes it away again, and WebKit says
        // so in the same words as for the app's. The app's own blocked styles are told apart just below.
        if (browserName === "webkit" && /^Refused to apply a stylesheet/.test(text)) return;
        if (/content security policy/i.test(text)) problems.push(text);
      });
      if (browserName === "webkit") {
        // Playwright's <style> is gone by the time this is told, so the page itself is named; the app's is still there.
        await page.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) => {
          if (e.target !== document) console.error(`Content Security Policy blocked ${e.effectiveDirective}: ${e.target.outerHTML.slice(0, 200)}`);
        }, true));
      }
      await page.route(
        (url) => /^https?:$/.test(url.protocol) && url.origin !== BASE_URL,
        (route) => route.abort()
      );
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

/** Same, already signed in as the test owner. */
export const signedIn = test.extend({ storageState: AUTH_STATE });

/** WebKit as an iPhone has the real share sheet, which no test can close. Without it, Save downloads. */
export const noShareSheet = (page) => page.addInitScript(() => { navigator.canShare = undefined; });

export async function openApp(page, theme = "light") {
  await page.addInitScript((t) => localStorage.setItem("family-ledger-theme", t), theme);
  await page.goto("/");
  await expect(page.locator(".tabs")).toBeVisible();
}

/** A made-up Daily with a wallet and a few days of spending, unless another test has started one. */
export async function startDaily(page) {
  const { book, updatedAt } = await (await page.request.get("/api/daily")).json();
  if (book?.wallets?.length) return;
  const made = freshBook();
  made.wallets = [{ id: "tap-bank", name: "Everyday bank", kind: "spending", currency: "USD", icon: "creditcard.fill", color: "#3D7A9A", opening: 1000, inNetWorth: true, archived: false }];
  const month = new Date().toISOString().slice(0, 8);
  made.entries = [1, 2, 3].map((n) => ({ id: `tap-shop-${n}`, date: `${month}0${n}`, amount: 10 * n, category: "groceries", note: `Shop ${n}`, type: "expense", wallet: "tap-bank" }));
  // Another screen size may be starting it at the same moment: either one will do.
  await page.request.put("/api/daily", { data: { book: made, expectedUpdatedAt: updatedAt ?? null }, headers: { origin: new URL(page.url()).origin } });
  await page.reload();
  await expect(page.locator(".tabs")).toBeVisible();
}

/** Phones have the assistant just above the bottom bar, other screens as a round button. */
export async function openAssistant(page) {
  const fab = page.locator("[data-assistant-fab]");
  await expect(fab).toBeAttached();
  await ((await fab.isVisible()) ? fab : page.locator('.b-ask [data-action="open-assistant"]')).click();
}

/** Anything under More on smaller screens: signing out, the theme, the profile. */
export async function showMenu(page) {
  const more = page.locator(".b-more");
  if ((await more.isVisible()) && (await more.getAttribute("aria-expanded")) === "false") await more.click();
}

export async function openTab(page, tab) {
  // The two yearly pages share one button in the bar, and Daily has one for each of its places.
  const yearly = ["dashboard", "transactions"].includes(tab);
  const [name, place = "overview"] = tab.split("/");
  const button = yearly ? page.locator(".tabs .pill", { hasText: /^Family$/ })
    : page.locator(`.tabs [data-tab="${name}"]${name === "daily" ? `[data-place="${place}"]` : ""}`);
  // Smaller screens keep some pages under More.
  if (!(await button.isVisible())) await page.locator(".b-more").click();
  await button.click();
  await expect(button).toHaveClass(/active/);
  if (yearly) {
    await page.locator(`.b-switch [data-tab="${tab}"]`).click();
    await expect(page.locator(`.b-switch [data-tab="${tab}"]`)).toHaveAttribute("aria-current", "page");
  }
}

/** Open a page of Settings or the Owner console, such as "owner/people/requests". Phones show the menu first. */
export async function openPlace(page, place) {
  const [space, id, part] = place.split("/");
  await openTab(page, space);
  const back = page.locator(".s-space.is-open .d-back");
  if (await back.isVisible()) await back.click();
  await page.locator(`.s-menu [data-page="${id}"]`).click();
  if (part) {
    await page.locator(`.s-tabs [data-part="${part}"]`).click();
    await expect(page.locator(`.s-tabs [data-part="${part}"]`)).toHaveAttribute("aria-pressed", "true");
  }
  await expect(page.locator(".s-page")).toBeVisible();
}

/** Landing links sit behind a menu button on phones. */
/** Opens Reports and backup, where the reports load on demand, and picks the kind of file. */
export async function openReports(page, kind = "pdf") {
  await openPlace(page, "settings/backup");
  const reports = page.locator("[data-reports]");
  await expect(reports.locator("[data-reports-make]")).toBeVisible();
  await reports.locator(`input[name="format"][value="${kind}"]`).check({ force: true });
  return reports;
}

/** Makes the file and gives back the window that shows it. */
export async function makeReport(page, kind) {
  await (await openReports(page, kind)).locator("[data-reports-make]").click();
  const done = page.locator("dialog:has(.r-finished)");
  await expect(done).toBeVisible();
  return done;
}

export async function openLanding(page, screen) {
  await expect(page.locator("h1")).toBeVisible();
  const link = page.locator(`[data-lp="${screen}"]:visible`).first();
  if (!(await link.isVisible())) await page.locator(".lp-nav-toggle").click();
  await link.click();
  await expect(page.locator(`[data-lp-form="${screen}"]`)).toBeVisible();
}

export async function expectNoSidewaysScroll(page) {
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(extra, "page must not scroll sideways").toBeLessThanOrEqual(0);
}

/**
 * Controls whose tappable area is under 44 by 44 CSS px. The area is measured by asking the page
 * what a finger at each point would reach, so padding, a label around a checkbox and an invisible
 * hit area all count, and a neighbour that takes the tap does not.
 * @returns {Promise<string[]>} one line for each control that is too small
 */
export async function tooSmallToTap(page, selector) {
  await expect(page.locator(selector).first()).toBeVisible();
  return page.evaluate((selector) => {
    const small = [];
    for (const el of document.querySelectorAll(selector)) {
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height || el.disabled || getComputedStyle(el).visibility === "hidden") continue;
      el.scrollIntoView({ block: "center", inline: "center" });
      const at = el.getBoundingClientRect();
      const [x, y] = [at.x + at.width / 2, at.y + at.height / 2];
      const mine = (px, py) => {
        const hit = document.elementFromPoint(px, py);
        if (!hit) return false;
        if (hit === el || el.contains(hit)) return true;
        const label = hit.closest("label");
        return Boolean(label && (label.control === el || label.contains(el)));
      };
      const reach = (dx, dy) => {
        let n = 0;
        while (n < 30 && mine(x + dx * (n + 1), y + dy * (n + 1))) n += 1;
        return n;
      };
      const [wide, tall] = [reach(-1, 0) + reach(1, 0) + 1, reach(0, -1) + reach(0, 1) + 1];
      if (!mine(x, y) || wide < 44 || tall < 44) small.push(`${wide}x${tall} ${(el.getAttribute("aria-label") || el.innerText || el.name || el.className).trim().slice(0, 40)}`);
    }
    return small;
  }, selector);
}

/**
 * Buttons, links and fields of the page that lie under something floating over it (the chat
 * button, the Ask strip, the bottom bar, Daily's +) once the page is scrolled to its end.
 * @returns {Promise<string[]>}
 */
export async function coveredAtTheEnd(page) {
  return page.evaluate(async () => {
    // Scrolled and measured in one go: a page that redraws when another screen saves goes back to its top.
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    if (window.scrollY + innerHeight < document.documentElement.scrollHeight - 2) return ["the page did not stay at its end"];
    const shown = (el) => {
      const box = el.getBoundingClientRect();
      const look = getComputedStyle(el);
      return box.width > 0 && box.height > 0 && look.visibility !== "hidden" && look.display !== "none";
    };
    const floating = [...document.querySelectorAll(".assistant-widget-fab, .b-ask, .tabs, .d-add")].filter((el) => shown(el) && ["fixed", "sticky"].includes(getComputedStyle(el.closest(".assistant-widget") || el).position));
    const covered = [];
    for (const el of document.querySelectorAll("main :is(a[href], button, input, select, textarea, summary), .app-footer :is(a[href], button)")) {
      if (!shown(el) || floating.some((f) => f === el || f.contains(el))) continue;
      const a = el.getBoundingClientRect();
      if (a.bottom < 0 || a.top > innerHeight) continue;
      const over = floating.find((f) => {
        const b = f.getBoundingClientRect();
        return a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
      });
      if (over) covered.push(`${(el.getAttribute("aria-label") || el.innerText || el.name || el.className).trim().slice(0, 40)} is under ${over.className.split(" ")[0]}`);
    }
    return covered;
  });
}

/** A made-up member of the test household, signed in on their own. */
export async function join(ownerRequest, role) {
  const tag = randomUUID().slice(0, 8);
  const email = `${role}-${tag}@example.test`;
  const name = `${role === "editor" ? "Omar" : "Noor"} ${tag}`;
  const headers = { origin: BASE_URL, "x-real-ip": `share-${tag}` };
  const invited = await ownerRequest.post("/api/invites", { headers, data: { email, name, role } });
  expect(invited.ok(), await invited.text()).toBe(true);
  const inviteToken = decodeURIComponent((await invited.text()).match(/#invite=([^"\\&]+)/)[1]);
  const member = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: headers });
  const joined = await member.post("/api/auth/register", { data: { email, name, password: `e2e-only-${tag}`, inviteToken } });
  expect(joined.ok(), await joined.text()).toBe(true);
  return member;
}

export { expect };
