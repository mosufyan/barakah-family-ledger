import { expect } from "@playwright/test";
import { makeReport, openApp, signedIn } from "./fixtures.js";

const KINDS = [
  ["csv", /\.csv$/, "text/csv"],
  ["excel", /\.xlsx$/, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  ["picture", /\.png$/, "image/png"],
  ["full", /\.png$/, "image/png"],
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
}

const close = async (done) => {
  await done.getByRole("button", { name: "Done" }).click();
  await expect(done).toHaveCount(0);
};

signedIn("every file can go to the device's share window", async ({ page }) => {
  await openExport(page, "works");
  for (const [kind, name, type] of KINDS) {
    const done = await makeReport(page, kind);
    const button = done.locator('[data-way="send"]');
    await expect(button).toBeInViewport({ ratio: 1 });
    await button.click();
    await expect.poll(() => page.evaluate(() => window.shared.length)).toBe(1);
    const [file] = await page.evaluate(() => window.shared.splice(0));
    expect(file.name).toMatch(name);
    expect(file.type).toBe(type);
    expect(file.size).toBeGreaterThan(500);
    await close(done);
  }
  // A PDF is made by the browser's own print window, so there is no file to hand on.
  await expect((await makeReport(page, "pdf")).locator('[data-way="send"]')).toHaveCount(0);
});

signedIn("closing the share window is not an error", async ({ page }) => {
  await openExport(page, "closed");
  await (await makeReport(page, "csv")).locator('[data-way="send"]').click();
  await expect.poll(() => page.evaluate(() => window.shared.length)).toBe(1);
  await expect(page.getByText("Could not share")).toHaveCount(0);
});

signedIn("a browser that cannot share files shows no share button", async ({ page }) => {
  await openExport(page, "");
  const done = await makeReport(page, "csv");
  await expect(done.getByRole("button", { name: "Download" })).toBeVisible();
  await expect(done.locator('[data-way="send"]')).toHaveCount(0);
});
