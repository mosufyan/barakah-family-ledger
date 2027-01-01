/** The assistant while it only answers: nothing on the page says it can add or change something. */
import { expect, expectNoSidewaysScroll, openApp, openAssistant, signedIn } from "./fixtures.js";

for (const theme of ["light", "dark"]) {
  signedIn(`with changes off, the assistant offers questions only (${theme})`, async ({ page }) => {
    await page.route("**/api/assistant/status*", async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), changes: false } });
    });
    await openApp(page, theme);
    await openAssistant(page);
    const panel = page.locator("[data-assistant-panel]");
    await expect(panel.locator(".assistant-empty")).toContainText("To add something, use + in Daily.");
    await expect(panel.locator("[data-assistant-composer] textarea")).toHaveAttribute("placeholder", "Ask about your money");
    await expect(panel).not.toContainText(/confirm|say what to add/i);
    await expectNoSidewaysScroll(page);
    if (process.env.LOOK) await page.screenshot({ path: `${process.env.LOOK}/off-${signedIn.info().project.name}-${theme}.png` });
  });
}
