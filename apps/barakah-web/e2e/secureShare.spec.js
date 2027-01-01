import AxeBuilder from "@axe-core/playwright";
import { BASE_URL } from "../playwright.config.js";
import { expect, expectNoSidewaysScroll, makeReport, noShareSheet, openApp, openPlace, signedIn } from "./fixtures.js";

signedIn.setTimeout(30_000);

const accessible = async (page, where) => {
  await expect(page.locator(where)).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include(where).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} ${n.any[0]?.message || ""}`))).toEqual([]);
};

/** Shares a file as the owner and gives back its link and what the server was sent. */
async function share(page, { kind = "csv", password = "" } = {}) {
  await openApp(page);
  await (await makeReport(page, kind)).locator('[data-way="lock"]').click();
  const dialog = page.locator("dialog.secure-share");
  await expect(dialog).toBeVisible();
  await accessible(page, "dialog.secure-share");
  await dialog.locator("#share-emails").fill("friend@test.example");
  await dialog.locator("#share-password").fill(password);
  await dialog.getByText("I'll send the link myself").click();
  const asked = page.waitForRequest((r) => r.url().endsWith("/api/shares") && r.method() === "POST");
  await dialog.getByRole("button", { name: "Make the link" }).click();
  const sent = (await asked).postDataJSON();
  await expect(dialog.getByRole("heading", { name: "Your link is ready" })).toBeVisible();
  const link = await dialog.getByLabel("Link", { exact: true }).inputValue();
  expect(JSON.stringify(sent)).not.toContain(link.split(".").at(-1));
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toHaveCount(0);
  return { link, sent };
}

/** The other person, in their own browser. The code itself goes by email, so its check is stood in for here. */
async function visit(browser, { link, sent }, viewport) {
  const context = await browser.newContext({ baseURL: BASE_URL, viewport, serviceWorkers: "block", reducedMotion: "reduce", extraHTTPHeaders: { "x-real-ip": sent.id } });
  const page = await context.newPage();
  await noShareSheet(page);
  const problems = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => /content security policy/i.test(m.text()) && !/frame-ancestors/.test(m.text()) && problems.push(m.text()));
  await page.route("**/api/share", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.key).toBeUndefined();
    if (body.action !== "open") return route.continue();
    if (body.code !== "123456") return route.fulfill({ status: 403, json: { ok: false, error: "That code is not right" } });
    return route.fulfill({ json: { ok: true, body: sent.body, salt: sent.salt, hasPassword: sent.hasPassword } });
  });
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "A private file for you" })).toBeVisible();
  await accessible(page, ".shared-page");
  await page.getByLabel("Email").fill("friend@test.example");
  await page.getByRole("button", { name: "Send me a code" }).click();
  await page.getByLabel("6-digit code").fill("000000");
  await page.getByRole("button", { name: "Open the file" }).click();
  await expect(page.getByRole("alert")).toHaveText("That code is not right");
  await page.getByLabel("6-digit code").fill("123456");
  await page.getByRole("button", { name: "Open the file" }).click();
  return { page, problems, close: () => context.close() };
}

signedIn("a report opens for the other person, with its password", async ({ page, browser }, info) => {
  const made = await share(page, { kind: "pdf", password: "blue lantern" });
  const other = await visit(browser, made, page.viewportSize());
  await other.page.getByLabel("Password").fill("wrong");
  await other.page.getByRole("button", { name: "Open the file" }).click();
  await expect(other.page.getByRole("alert")).toHaveText("That password does not open this file.");
  await other.page.getByLabel("Password").fill("blue lantern");
  await other.page.getByRole("button", { name: "Open the file" }).click();
  await expect(other.page.getByRole("button", { name: "Print or save as PDF" }).last()).toBeVisible();
  await expect(other.page.frameLocator(".shared-view iframe").locator(".cover").first()).toBeVisible();
  expect(new URL(other.page.url()).hash).toBe("");
  await expectNoSidewaysScroll(other.page);
  // Before the picture: taking one in WebKit adds a <style> of Playwright's own, which is refused.
  expect(other.problems).toEqual([]);
  await other.page.screenshot({ path: info.outputPath("report.png") });
  await other.close();
});

for (const [kind, name] of [["csv", /\.csv$/], ["excel", /\.xlsx$/], ["picture", /\.(png|jpg)$/], ["full", /\.(png|jpg)$/]]) {
  signedIn(`a ${kind} file arrives as it was`, async ({ page, browser }) => {
    const other = await visit(browser, await share(page, { kind }), page.viewportSize());
    await expect(other.page.locator("h1")).toHaveText(name);
    // The button is below the picture, and moves down while it loads.
    if (kind === "picture" || kind === "full") await expect.poll(() => other.page.locator(".shared-view img").evaluate((img) => img.complete && img.naturalHeight > 0)).toBe(true);
    const saving = other.page.waitForEvent("download");
    await other.page.getByRole("button", { name: "Save the file" }).click();
    expect((await saving).suggestedFilename()).toMatch(name);
    await expectNoSidewaysScroll(other.page);
    expect(other.problems).toEqual([]);
    await other.close();
  });
}

signedIn("the owner sees what was shared and can stop it", async ({ page, browser }) => {
  const made = await share(page);
  await page.locator("dialog:has(.r-finished)").getByRole("button", { name: "Done" }).click();
  await openPlace(page, "owner/shares");
  const list = page.locator("[data-shares]");
  await expect(list.getByText("friend@test.example").first()).toBeVisible();
  await accessible(page, "[data-shares]");
  await list.locator(`[data-share-stop="${made.sent.id}"]`).click();
  await expect(list.locator(`[data-share-stop="${made.sent.id}"]`)).toHaveCount(0);
  const context = await browser.newContext({ serviceWorkers: "block", extraHTTPHeaders: { "x-real-ip": made.sent.id } });
  const other = await context.newPage();
  await other.goto(made.link);
  await other.getByLabel("Email").fill("friend@test.example");
  await other.getByRole("button", { name: "Send me a code" }).click();
  await expect(other.getByRole("alert")).toContainText("does not work any more");
  await context.close();
});
