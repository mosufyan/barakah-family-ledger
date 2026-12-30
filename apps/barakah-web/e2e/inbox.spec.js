import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { request } from "@playwright/test";
import { BASE_URL } from "../playwright.config.js";
import { expect, expectNoSidewaysScroll, openApp, openPlace, openTab, signedIn } from "./fixtures.js";

/** Add a made-up family member who has asked for a person. */
async function memberAsksForHelp(ownerRequest, message) {
  const tag = randomUUID().slice(0, 8);
  const email = `${tag}@example.test`;
  const name = `Aunt ${tag}`;
  const headers = { origin: BASE_URL, "x-real-ip": `member-${tag}` };
  const invited = await ownerRequest.post("/api/invites", { headers, data: { email, name, role: "viewer" } });
  expect(invited.ok(), await invited.text()).toBe(true);
  const inviteToken = decodeURIComponent((await invited.text()).match(/#invite=([^"\\&]+)/)[1]);

  const member = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: headers });
  const joined = await member.post("/api/auth/register", {
    data: { email, name, password: `e2e-only-${tag}`, inviteToken },
  });
  expect(joined.ok(), await joined.text()).toBe(true);
  const asked = await member.post("/api/assistant/live/escalate", { data: { message } });
  expect(asked.ok(), await asked.text()).toBe(true);
  return { member, name, sessionId: (await asked.json()).sessionId };
}

for (const theme of ["light", "dark"]) {
  signedIn(`owner reads, answers and closes a live chat in ${theme} mode`, async ({ page }, info) => {
    const question = "<b>Which</b> year does the zakat total cover?";
    const { member, name, sessionId } = await memberAsksForHelp(page.request, question);

    await openApp(page, theme);
    await openPlace(page, "owner/messages");
    const inbox = page.locator("[data-owner-live-inbox]");
    const row = inbox.locator(".owner-live-session-row", { hasText: name });
    await expect(row).toContainText("Needs reply");
    if (process.env.SHOTS) await inbox.screenshot({ path: `${process.env.SHOTS}/inbox-${info.project.name}-list.png` });
    await row.click();
    await expect(inbox.locator("[data-owner-live-who]")).toContainText(name);
    await expect(inbox.locator("[data-owner-live-who]")).toBeInViewport({ ratio: 1 });
    const messages = inbox.locator(".owner-live-msg");
    await expect(messages).toHaveText([new RegExp(question.replace("?", "\\?"))]);

    // A half-typed reply survives leaving the page.
    const field = inbox.locator("textarea");
    await field.fill("It covers 2026.");
    await openTab(page, "activity");
    await openPlace(page, "owner/messages");
    await expect(field).toHaveValue("It covers 2026.");

    await inbox.getByRole("button", { name: "Send reply" }).click();
    await expect(messages).toHaveCount(2);
    await expect(field).toHaveValue("");

    // The next check brings in their answer, and does not repeat ours.
    await member.post("/api/assistant/live/session", { data: { sessionId, message: "Thank you!" } });
    await expect(messages).toHaveCount(3);
    await expect(messages.last()).toContainText("Thank you!");

    await expectNoSidewaysScroll(page);
    await inbox.scrollIntoViewIfNeeded();
    await info.attach("inbox", { body: await inbox.screenshot(), contentType: "image/png" });
    if (process.env.SHOTS) await inbox.screenshot({ path: `${process.env.SHOTS}/inbox-${info.project.name}-${theme}.png` });
    const { violations } = await new AxeBuilder({ page })
      .include("[data-owner-live-inbox]")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`))).toEqual([]);

    await inbox.getByRole("button", { name: "Close chat" }).click();
    await expect(inbox.getByText("This chat is closed.")).toBeVisible();
    await expect(field).toBeHidden();

    // The app's own question sheet: Cancel keeps the chat, Delete chat removes it.
    await inbox.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
    // Phones hide the list while a chat is open, so count rather than look.
    await expect(row).toHaveCount(1);
    await inbox.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete chat" }).click();
    await expect(row).toHaveCount(0);
    await member.dispose();
  });
}

signedIn("inbox says so when it cannot load", async ({ page }) => {
  await page.route("**/api/owner/assistant/sessions", (route) =>
    route.fulfill({ status: 500, json: { error: "Could not load live sessions" } })
  );
  await openApp(page);
  await openPlace(page, "owner/messages");
  await expect(page.locator("[data-owner-live-error]")).toContainText("Could not load live sessions");
});

signedIn("two redraws in one frame leave one inbox", async ({ page }) => {
  await openApp(page);
  await openPlace(page, "owner/messages");
  await expect(page.locator("[data-owner-live-inbox]")).toHaveCount(1);
  const most = await page.evaluate(async () => {
    const go = (tab) => document.querySelector(`.tabs [data-tab="${tab}"]`).click();
    go("activity");
    go("owner");
    go("activity");
    go("owner");
    let seen = 0;
    for (let frame = 0; frame < 5; frame++) {
      await new Promise((next) => requestAnimationFrame(next));
      seen = Math.max(seen, document.querySelectorAll("[data-owner-live-inbox]").length);
    }
    return seen;
  });
  expect(most).toBe(1);
});
