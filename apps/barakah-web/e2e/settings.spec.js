import AxeBuilder from "@axe-core/playwright";
import { SPACES } from "../src/settings/pages.js";
import { expect, expectNoSidewaysScroll, openApp, openPlace, openTab, signedIn } from "./fixtures.js";

const places = Object.entries(SPACES).flatMap(([space, { groups }]) =>
  groups.flatMap(([, pages]) => pages).filter((p) => p.notFor !== "owner").flatMap((p) => (p.parts || [[null]]).map(([part]) => [space, p.id, part].filter(Boolean).join("/")))
);

async function accessible(page) {
  const { violations } = await new AxeBuilder({ page }).include(".s-space").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`));
}

for (const theme of ["light", "dark"]) {
  signedIn(`every settings and owner page opens and is accessible (${theme})`, async ({ page }) => {
    signedIn.slow();
    await openApp(page, theme);
    for (const place of places) {
      await openPlace(page, place);
      await expect(page.locator(".s-page > *").nth(1), place).toBeAttached();
      await expect(page.locator(".s-page").getByText("Loading…"), place).toHaveCount(0);
      expect(await accessible(page), place).toEqual([]);
      await expectNoSidewaysScroll(page);
    }
  });
}

signedIn("the keyboard follows from the menu to the page and back", async ({ page, viewport }) => {
  await openApp(page);
  await openTab(page, "owner");
  await page.locator('.s-menu [data-page="people"]').focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".s-title")).toBeFocused();
  await expect(page.locator('.s-menu [data-page="people"]')).toHaveAttribute("aria-current", "page");
  await page.locator('.s-tabs [data-part="invites"]').press("Enter");
  await expect(page.locator('.s-tabs [data-part="invites"]')).toBeFocused();
  const back = page.locator(".d-back");
  if (viewport.width > 860) return expect(back).toBeHidden();
  await back.press("Enter");
  await expect(page.locator(".s-menu")).toBeVisible();
});

signedIn("only the owner gets the console; others see their own pages", async ({ page }) => {
  await page.route("**/api/auth/me", async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    if (body.member) Object.assign(body.member, { role: "viewer", isOwner: false, canEdit: false });
    await route.fulfill({ response: res, json: body });
  });
  await openApp(page);
  await expect(page.locator('.tabs [data-tab="owner"]')).toHaveCount(0);
  await openPlace(page, "settings/people");
  for (const action of ["invite", "remove-member", "set-role"]) await expect(page.locator(`[data-action="${action}"]`)).toHaveCount(0);
  await openPlace(page, "settings/profile");
  await expect(page.getByText("isn't counted in Family", { exact: false })).toBeVisible();
});

signedIn("the owner chooses only family options; features, limits and languages are the Barakah admin's", async ({ page }) => {
  const saved = [];
  await page.route("**/api/owner/assistant/policy", async (route) => {
    const res = route.request().method() === "PUT" ? null : await route.fetch();
    const first = res ? await res.json() : null;
    if (first) return route.fulfill({ json: (saved.base = first) });
    saved.push(route.request().postDataJSON());
    return route.fulfill({ json: { ...saved.base, policy: { ...saved.base.policy, ...saved.at(-1) } } });
  });
  await openApp(page);
  await openPlace(page, "owner/assistant/features");
  // The Barakah admin's settings are never offered to a household.
  await expect(page.getByRole("button", { name: "Test connections" })).toHaveCount(0);
  for (const key of ["enableAssistant", "enableChatLlm", "enableVoicePtt", "enableVoiceS2s"]) await expect(page.locator(`[data-assistant-toggle="${key}"]`)).toHaveCount(0);
  await expect(page.locator("[data-assistant-site-controls] [data-assistant-quota]")).toHaveCount(0);
  await expect(page.locator("[data-assistant-site-controls] [data-assistant-locale]")).toHaveCount(0);
  await expect(page.getByText("The Barakah admin decides", { exact: false })).toBeVisible();
  const suggestions = page.locator('[data-assistant-toggle="chatShowSuggestions"]');
  await suggestions.setChecked(!(await suggestions.isChecked()));
  await page.locator('[data-action="assistant-policy-save"]').click();
  await expect.poll(() => saved.length).toBe(1);
  expect(saved[0]).toHaveProperty("chatShowSuggestions");
  for (const key of ["chatProvider", "enableVoicePtt", "chatMaxQuestionsPerMember", "chatVoiceLocalesEnabled"]) expect(saved[0]).not.toHaveProperty(key);
});
