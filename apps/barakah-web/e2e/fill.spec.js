import AxeBuilder from "@axe-core/playwright";
import { expect, expectNoSidewaysScroll, openApp, openTab, signedIn } from "./fixtures.js";

signedIn.setTimeout(45_000);
signedIn.use({ actionTimeout: 6_000 });

for (const theme of ["light", "dark"]) {
  signedIn(`any country can be found and chosen (${theme})`, async ({ page }) => {
    await openApp(page, theme);
    await openTab(page, "daily");
    await openTab(page, "daily/tools");
    await page.locator('[data-d="open"][data-v="settings"]').click();
    await page.locator('[data-d="countries"]').click();
    const form = page.getByRole("dialog");
    await form.locator('[name="search"]').fill("emir");
    await expect(form.getByText("United Arab Emirates")).toBeVisible();
    await expect(form.getByText("France")).toHaveCount(0);
    await expectNoSidewaysScroll(page);
    const { violations } = await new AxeBuilder({ page }).include("dialog").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes[0].target.join(" ")}`)).toEqual([]);
  });
}
