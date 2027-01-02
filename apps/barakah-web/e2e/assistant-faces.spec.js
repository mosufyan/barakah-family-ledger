/** Who is speaking in the chat, with Barakah's logo beside an answer. */
import { expect, expectNoSidewaysScroll, openApp, openAssistant, signedIn } from "./fixtures.js";

for (const theme of ["light", "dark"]) {
  signedIn(`a question has the person's picture and an answer has the logo (${theme})`, async ({ page }) => {
    await openApp(page, theme);
    await openAssistant(page);
    const panel = page.locator("[data-assistant-panel]");
    await expect(panel.locator(".assistant-widget-header img")).toHaveCount(0);
    const waves = panel.locator("canvas[data-assistant-waveform]");
    await expect(waves).toBeVisible();
    // They are drawn, not an empty box.
    await expect.poll(() => waves.evaluate((c) => c.getContext("2d").getImageData(0, 0, c.width, c.height).data.some((v) => v > 0))).toBe(true);
    await panel.locator("[data-assistant-composer] textarea").fill("Top spending categories");
    await panel.locator("[data-assistant-send]").click();
    await expect(panel.locator(".assistant-stat").first()).toBeVisible({ timeout: 15000 });
    await expect(panel.locator(".assistant-msg-row--user .assistant-face .avatar")).toBeVisible();
    await expect(panel.locator(".assistant-msg-row--assistant .assistant-face img").first()).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
}
