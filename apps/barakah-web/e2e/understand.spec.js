/** "Understand me better": the notice, the switch, and the small offer inside the assistant. */
import AxeBuilder from "@axe-core/playwright";
import { NOTICE, NOTICE_VERSION } from "../lib/smartAnswers.js";
import { expect, expectNoSidewaysScroll, openApp, openAssistant, openPlace, signedIn as test, tooSmallToTap } from "./fixtures.js";

const NAME = "Understand me better";
const theSwitch = (page) => page.getByRole("switch", { name: NAME });
const offer = (page) => page.locator("[data-assistant-understand]");

/** The route's answers, kept to this page: every screen size signs in as the same person, at the same moment. */
async function standIn(page, start = {}) {
  const state = { on: false, askAgain: false, available: true, services: [{ id: "grok", name: "Grok", by: "xAI" }], notice: { version: NOTICE_VERSION, ...NOTICE }, asked: [], ...start };
  await page.route("**/api/smart-answers", async (route) => {
    const { asked, refuse, ...said } = state;
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON();
      asked.push(body);
      if (refuse) return route.fulfill({ status: refuse.status, json: { ok: false, error: refuse.error } });
      state.on = said.on = body.on;
      state.askAgain = said.askAgain = false;
    }
    return route.fulfill({ json: { ok: true, ...said } });
  });
  return state;
}

test("the real server keeps the choice", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one screen size changes it, so they do not undo each other");
  await openApp(page);
  await openPlace(page, "settings/understand");
  await expect(theSwitch(page)).not.toBeChecked();
  await theSwitch(page).click();
  await expect(page.locator("#u-state")).toHaveText("On. Most of what you ask may be sent.");
  await page.reload();
  await openPlace(page, "settings/understand");
  await expect(theSwitch(page)).toBeChecked();
  await theSwitch(page).click();
  await expect(page.locator("#u-state")).toHaveText("Off. Nothing is sent by this.");
  expect(await (await page.request.get("/api/smart-answers")).json()).toMatchObject({ on: false, available: true });
});

for (const theme of ["light", "dark"]) {
  test(`the notice and the switch are clear in ${theme}`, async ({ page }, info) => {
    const state = await standIn(page);
    await openApp(page, theme);
    await openPlace(page, "settings/understand");
    for (const part of NOTICE.parts) await expect(page.getByText(part.words)).toBeVisible();
    await expect(page.getByText("Now: Grok.")).toBeVisible();
    await expectNoSidewaysScroll(page);
    expect(await tooSmallToTap(page, ".u-page button, .u-page label")).toEqual([]);
    expect((await new AxeBuilder({ page }).include(".s-page").analyze()).violations.map((x) => x.id)).toEqual([]);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/understand-${info.project.name}-${theme}-off.png`, fullPage: true });

    // By keyboard alone, and the focus stays on the switch while it saves.
    await theSwitch(page).focus();
    await page.keyboard.press("Space");
    await expect(theSwitch(page)).toBeChecked();
    await expect(theSwitch(page)).toBeFocused();
    expect(state.asked).toEqual([{ on: true, notice: NOTICE_VERSION }]);
    expect((await new AxeBuilder({ page }).include(".s-page").analyze()).violations.map((x) => x.id)).toEqual([]);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/understand-${info.project.name}-${theme}-on.png`, fullPage: true });
  });

  test(`the assistant offers it once, in ${theme}`, async ({ page }, info) => {
    const state = await standIn(page);
    await openApp(page, theme);
    await openAssistant(page);
    await expect(offer(page)).toBeVisible();
    await expect(offer(page)).toContainText("Optional: let an outside AI service read your questions, so Barakah understands them better. It's off now.");
    // It never stands in the way of a question.
    await expect(page.locator("[data-assistant-composer] textarea")).toBeEditable();
    expect(await tooSmallToTap(page, "[data-assistant-understand] button")).toEqual([]);
    expect((await new AxeBuilder({ page }).include("[data-assistant-understand]").analyze()).violations.map((x) => x.id)).toEqual([]);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/offer-${info.project.name}-${theme}.png` });

    // "Turn on" opens the notice. Nothing is turned on by that tap.
    await offer(page).getByRole("button", { name: "Turn on" }).click();
    await expect(page.locator("[data-assistant-panel]")).toBeHidden();
    await expect(theSwitch(page)).not.toBeChecked();
    expect(state.asked).toEqual([]);

    await page.reload();
    await openAssistant(page);
    await expect(page.locator(".assistant-empty-copy")).toBeVisible();
    await expect(offer(page)).toHaveCount(0);
  });
}

test("Not now puts the offer away on this device", async ({ page }) => {
  await standIn(page);
  await openApp(page);
  await openAssistant(page);
  await offer(page).getByRole("button", { name: "Not now" }).click();
  await expect(offer(page)).toHaveCount(0);
  await page.reload();
  await openAssistant(page);
  await expect(page.locator(".assistant-empty-copy")).toBeVisible();
  await expect(offer(page)).toHaveCount(0);
});

test("a household without it is told so, with no switch and no offer", async ({ page }, info) => {
  await standIn(page, { available: false, services: [] });
  await openApp(page);
  await openAssistant(page);
  await expect(page.locator(".assistant-empty-copy")).toBeVisible();
  await expect(offer(page)).toHaveCount(0);
  await page.reload();
  await openPlace(page, "settings/understand");
  await expect(page.getByText("Your household does not have this")).toBeVisible();
  await expect(theSwitch(page)).toHaveCount(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/understand-${info.project.name}-closed.png`, fullPage: true });
});

test("a notice that changed while it was open is shown again, and the switch stays off", async ({ page }) => {
  const state = await standIn(page, { refuse: { status: 409, error: "The notice has changed. Read it again, then choose." } });
  await openApp(page);
  await openPlace(page, "settings/understand");
  await expect(theSwitch(page)).toBeVisible();
  state.notice = { ...state.notice, version: "2-made-up", about: "Made-up new words." };
  await theSwitch(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "The notice has changed" })).toBeVisible();
  await expect(page.getByText("Made-up new words.")).toBeVisible();
  await expect(theSwitch(page)).not.toBeChecked();
});
