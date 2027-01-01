import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { request } from "@playwright/test";
import { BASE_URL } from "../playwright.config.js";
import { expect, expectNoSidewaysScroll, openApp, openTab, signedIn } from "./fixtures.js";

/** A made-up viewer joins, so there is sharing and a sign-in that are not the owner's. */
async function viewerJoins(ownerRequest) {
  const tag = randomUUID().slice(0, 8);
  const email = `${tag}@example.test`;
  const name = `Cousin ${tag}`;
  const headers = { origin: BASE_URL, "x-real-ip": `activity-${tag}` };
  const invited = await ownerRequest.post("/api/invites", { headers, data: { email, name, role: "viewer" } });
  expect(invited.ok(), await invited.text()).toBe(true);
  const inviteToken = decodeURIComponent((await invited.text()).match(/#invite=([^"\\&]+)/)[1]);
  const member = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: headers });
  const joined = await member.post("/api/auth/register", { data: { email, name, password: `e2e-only-${tag}`, inviteToken } });
  expect(joined.ok(), await joined.text()).toBe(true);
  return { member, name, email };
}

for (const theme of ["light", "dark"]) {
  signedIn(`Activity sorts changes, sign-ins and sharing into kinds, in ${theme} mode`, async ({ page }, info) => {
    const { member, name, email } = await viewerJoins(page.request);
    await openApp(page, theme);
    await openTab(page, "activity");

    const kinds = page.getByRole("group", { name: "Kind of activity" });
    await expect(kinds.getByRole("button", { name: /^All/ })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".d-row", { hasText: `${name} joined as viewer` })).toBeVisible();
    await expect(page.locator("body")).not.toContainText(email);

    await kinds.getByRole("button", { name: /^Sharing/ }).click();
    await expect(kinds.getByRole("button", { name: /^Sharing/ })).toHaveAttribute("aria-pressed", "true");
    const rows = page.locator(".b-narrow .d-row");
    await expect(rows.first()).toBeVisible();
    for (const kind of await rows.evaluateAll((all) => all.map((row) => row.dataset.kind))) expect(kind).toBe("sharing");

    // Theirs is someone else's, so "Me" leaves it out and "Others" keeps it.
    const whose = page.getByRole("group", { name: "Whose activity" });
    await whose.getByRole("button", { name: "Me", exact: true }).click();
    await expect(page.locator(".d-row", { hasText: `${name} joined` })).toHaveCount(0);
    await whose.getByRole("button", { name: "Others" }).click();
    await expect(page.locator(".d-row", { hasText: `${name} joined as viewer` })).toBeVisible();

    await kinds.getByRole("button", { name: /^Security/ }).click();
    await expect(page.locator(".d-row", { hasText: `${name} signed in` })).toBeVisible();

    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/activity-${info.project.name}-${theme}.png`, fullPage: true });
    await expectNoSidewaysScroll(page);
    const axe = await new AxeBuilder({ page }).include(".b-page").analyze();
    expect(axe.violations).toEqual([]);

    // The viewer, signed in on their own, sees only their own, plus what the Barakah admin did or
    // was allowed to see: everyone in a household is told when someone outside it acts.
    const theirs = await member.get("/api/activity");
    expect(theirs.ok()).toBe(true);
    const { events } = await theirs.json();
    expect(events.length).toBeGreaterThan(0);
    expect(events.some((e) => e.mine)).toBe(true);
    for (const e of events) if (!e.mine) expect(e.message, e.message).toContain("Barakah admin");
    expect(JSON.stringify(events)).not.toContain("@");
  });
}
