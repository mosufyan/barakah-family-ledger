import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { BASE_URL } from "../playwright.config.js";
import { freshBook } from "../src/daily/book.js";
import { today } from "../src/daily/day.js";
import { fillColor, shadesOf } from "../src/pageColors.js";
import { expect, expectNoSidewaysScroll, openApp, openTab, signedIn, tooSmallToTap } from "./fixtures.js";

signedIn.setTimeout(150_000);

/** A made-up member of the test household with a Daily of their own, so the other screen sizes do not meet these colours. */
async function join(ownerRequest, role) {
  const tag = randomUUID().slice(0, 8), email = `${role}-${tag}@example.test`, name = `Maryam ${tag}`;
  const headers = { origin: BASE_URL, "x-real-ip": `colours-${tag}` };
  const invited = await ownerRequest.post("/api/invites", { headers, data: { email, name, role } });
  expect(invited.ok(), await invited.text()).toBe(true);
  const inviteToken = decodeURIComponent((await invited.text()).match(/#invite=([^"\\&]+)/)[1]);
  const member = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: headers });
  const joined = await member.post("/api/auth/register", { data: { email, name, password: `e2e-only-${tag}`, inviteToken } });
  expect(joined.ok(), await joined.text()).toBe(true);
  // The month on this computer, as the page sees it: near midnight it is not always the one in London.
  const book = freshBook(), month = today().slice(0, 8);
  book.wallets = [
    { id: "bank", name: "Everyday bank", kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: "USD", opening: 1200, inNetWorth: true, archived: false },
    { id: "pot", name: "Rainy day", kind: "savings", icon: "umbrella.fill", color: "#8C6BB8", currency: "USD", opening: 600, goal: 1000, inNetWorth: true, archived: false },
  ];
  book.entries = [["01", 62, "groceries"], ["02", 14, "coffee"], ["03", 240, "groceries"], ["04", 35, "other"], ["05", 90, "groceries"]]
    .map(([day, amount, category]) => ({ id: `e${day}`, date: `${month}${day}`, amount, category, note: "", type: "expense", wallet: "bank" }));
  book.entries.push({ id: "pay", date: `${month}01`, amount: 2100, category: "salary", note: "", type: "income", wallet: "bank" });
  book.budget.sections = [{ id: "home", name: "Home", fixed: false, lines: [{ category: "groceries", amount: 500 }] }];
  const put = await member.put("/api/daily", { data: { book, expectedUpdatedAt: null } });
  expect(put.ok(), await put.text()).toBe(true);
  return member;
}

const PLACES = { overview: "daily", budget: "daily/budget", wallets: "daily/wallets", family: "dashboard", zakat: "zakat" };
const PICKS = {
  overview: { top: "#6B3F7A", rest: "#9A3F22" }, budget: { top: "#8F3A56", rest: "#1E6E8C" }, wallets: { top: "#5A4FA3", rest: "#8A5A12" },
  family: { top: "#3B4A8A", rest: "#7A2E4A" }, zakat: { top: "#8A5A12", rest: "#2F6B3F" },
};
const settings = async (page) => {
  await openTab(page, "daily/tools");
  await page.locator('.daily [data-v="settings"]').click();
  await expect(page.locator(".d-colours")).toBeVisible();
};
const choose = (page, id) => page.locator(`.d-minis [data-v="${id}"]`).click();
/** Presses something in Settings and waits until it is saved. */
const saved = async (page, press) => {
  const [answer] = await Promise.all([page.waitForResponse((r) => r.url().endsWith("/api/daily") && r.request().method() === "PUT"), press()]);
  expect(answer.ok()).toBe(true);
};
const swatch = (page, row, color) => page.locator(`[data-row$="${row}"] label:has([value="${color}"])`).click();
const rgb = (hex) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
/** What is really drawn: the top, the page behind, a card and the main button. */
const drawn = (page) => page.evaluate(() => {
  const at = (where) => document.querySelector(where);
  const read = (where, what = "backgroundColor") => (at(where) ? getComputedStyle(at(where))[what] : null);
  return { top: getComputedStyle(at(".d-hero")).getPropertyValue("--page").trim(), page: read("body"), card: read(".app-surface .d-panel:not(.d-goal-panel, .d-new)"), add: read(".d-add") };
});
async function looksLike(page, id, { top, rest }, theme) {
  await openTab(page, PLACES[id]);
  await expect(page.locator(".d-hero").first()).toBeVisible();
  const shades = shadesOf(rest, theme === "dark");
  await expect.poll(() => drawn(page), { message: `${id}, ${theme}` }).toMatchObject({
    top: fillColor(top), page: rgb(shades.paper), card: rgb(shades.card), ...(PLACES[id].startsWith("daily") ? { add: rgb(shades.brand) } : {}),
  });
}
const accessible = async (page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} ${n.any[0]?.message || ""}`))).toEqual([]);
};

for (const theme of ["light", "dark"]) {
  signedIn(`each page takes its own two colours, for one person alone (${theme})`, async ({ page, browser }, info) => {
    // Viewers, who choose colours like everyone else, and whose made-up spending stays out of the Family other tests read.
    const member = await join(page.request, "viewer"), other = await join(page.request, "viewer");
    const open = async (who) => {
      const context = await browser.newContext({ ...info.project.use, storageState: await who.storageState(), reducedMotion: "reduce", serviceWorkers: "block" });
      const screen = await context.newPage();
      await openApp(screen, theme);
      return screen;
    };
    const picture = (screen, name) => screen.screenshot({ path: info.outputPath(`${name}-${theme}-${info.project.name}.png`), fullPage: true });
    const mine = await open(member);

    // As it is for everyone at first: today's tops, with the rest matching.
    await looksLike(mine, "zakat", { top: "#232B58", rest: "#232B58" }, theme);
    await looksLike(mine, "budget", { top: "#8A5A12", rest: "#8A5A12" }, theme);

    await settings(mine);
    for (const [id, { top, rest }] of Object.entries(PICKS)) {
      await choose(mine, id);
      await expect(mine.locator("[data-rest]")).toBeHidden();
      await saved(mine, () => swatch(mine, "Color", top));
      await saved(mine, () => mine.getByRole("switch", { name: "Match the top" }).click());
      await expect(mine.locator("[data-rest]")).toBeVisible();
      await saved(mine, () => swatch(mine, "Body", rest));
      // The little page shows it too.
      expect(await mine.locator(`[data-mini="${id}"]`).evaluate((x) => [x.style.getPropertyValue("--mini-top"), x.style.getPropertyValue("--mini-paper")])).toEqual([top, shadesOf(rest, theme === "dark").paper]);
    }
    await accessible(mine);
    await expectNoSidewaysScroll(mine);
    expect(await tooSmallToTap(mine, ".d-colours :is(button, input)")).toEqual([]);
    await mine.locator(".d-colours").scrollIntoViewIfNeeded();
    await picture(mine, "settings");
    for (const [id, colors] of Object.entries(PICKS)) {
      await looksLike(mine, id, colors, theme);
      await accessible(mine);
      await expectNoSidewaysScroll(mine);
      await picture(mine, id);
    }
    // Family's other page is the same colour, and a window takes the colours of the page it opened from.
    await openTab(mine, "transactions");
    expect(await drawn(mine)).toMatchObject({ top: PICKS.family.top, page: rgb(shadesOf(PICKS.family.rest, theme === "dark").paper) });
    await accessible(mine);
    await picture(mine, "transactions");
    await openTab(mine, "daily/budget");
    await mine.getByRole("button", { name: "Add a transaction" }).click();
    await accessible(mine);
    await picture(mine, "window");
    await mine.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
    // Pages without colours of their own keep Barakah's.
    await openTab(mine, "activity");
    await expect(mine.locator("html")).not.toHaveAttribute("data-page-colours");

    // Still there after opening Barakah again, and on a device that has never seen them.
    await mine.reload();
    await looksLike(mine, "family", PICKS.family, theme);
    const second = await open(member);
    await looksLike(second, "zakat", PICKS.zakat, theme);
    await looksLike(second, "overview", PICKS.overview, theme);
    await second.context().close();

    // Somebody else in the household sees their own.
    const theirs = await open(other);
    await looksLike(theirs, "family", { top: "#145C5F", rest: "#145C5F" }, theme);
    await looksLike(theirs, "wallets", { top: "#2C5C78", rest: "#2C5C78" }, theme);

    // Any colour. A bright one is darkened under white words, and that is said.
    await settings(mine);
    await choose(mine, "zakat");
    await saved(mine, () => mine.getByLabel("Top, any colour").fill("#ffd400"));
    await expect(mine.getByText("Darkened a little so white text stays readable.")).toBeVisible();
    await saved(mine, () => mine.getByRole("switch", { name: "Match the top" }).click());
    await expect(mine.locator("[data-rest]")).toBeHidden();
    await accessible(mine);
    await picture(mine, "settings-any");
    expect((await (await member.get("/api/daily")).json()).book.settings).toMatchObject({ zakatColor: "#FFD400", zakatBody: "" });
    await looksLike(mine, "zakat", { top: "#FFD400", rest: "#FFD400" }, theme);
    await accessible(mine);
    await picture(mine, "zakat-any");

    await settings(mine);
    await saved(mine, () => mine.getByRole("button", { name: "Reset to original" }).click());
    await looksLike(mine, "zakat", { top: "#232B58", rest: "#145C5F" }, theme);
    await looksLike(mine, "overview", { top: "#145C5F", rest: "#145C5F" }, theme);
    await picture(mine, "overview-original");
    await looksLike(mine, "wallets", { top: "#2C5C78", rest: "#145C5F" }, theme);
    for (const screen of [mine, theirs]) await screen.context().close();
  });
}
