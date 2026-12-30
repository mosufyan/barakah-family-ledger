import { expect } from "@playwright/test";
import { openApp, signedIn } from "./fixtures.js";

const KINDS = [
  ["csv", /\.csv$/, "text/csv"],
  ["excel", /\.xlsx$/, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  ["card-summary", /\.png$/, "image/png"],
  ["card-full", /\.png$/, "image/png"],
];

async function openExport(page, share) {
  // Stands in for the share window, which belongs to the device.
  await page.addInitScript((works) => {
    window.shared = [];
    Object.defineProperty(navigator, "canShare", { configurable: true, value: works ? () => true : undefined });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async ({ files }) => {
        window.shared.push({ name: files[0].name, type: files[0].type, size: files[0].size });
        if (works === "closed") throw new DOMException("closed", "AbortError");
      },
    });
  }, share);
  await openApp(page);
  await page.locator('[data-action="export-menu"]').click();
}

const pick = (page, kind) =>
  page.evaluate((value) => document.querySelector(`input[name="export-format"][value="${value}"]`).click(), kind);

signedIn("every file can go to the device's share window", async ({ page }) => {
  await openExport(page, "works");
  const button = page.locator("[data-export-share]");
  await expect(button).toBeHidden();
  for (const [kind, name, type] of KINDS) {
    await pick(page, kind);
    await expect(button).toBeInViewport({ ratio: 1 });
    await button.click();
    await expect.poll(() => page.evaluate(() => window.shared.length)).toBe(1);
    const [file] = await page.evaluate(() => window.shared.splice(0));
    expect(file.name).toMatch(name);
    expect(file.type).toBe(type);
    expect(file.size).toBeGreaterThan(500);
  }
  await pick(page, "pdf");
  await expect(button).toBeHidden();
});

signedIn("closing the share window is not an error", async ({ page }) => {
  await openExport(page, "closed");
  await pick(page, "csv");
  await page.locator("[data-export-share]").click();
  await expect.poll(() => page.evaluate(() => window.shared.length)).toBe(1);
  await expect(page.getByText("Could not share")).toHaveCount(0);
});

signedIn("a browser that cannot share files shows no share button", async ({ page }) => {
  await openExport(page, "");
  await pick(page, "csv");
  await expect(page.locator("[data-export-go]")).toHaveText("Download CSV");
  await expect(page.locator("[data-export-share]")).toBeHidden();
});
