/** Draws the pictures Barakah's emails show, from the app's own icons: node scripts/make-email-icons.mjs */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { EMAIL_ICONS } from "../lib/emailIcons.js";
import { iconPath } from "../src/daily/icons.js";

const folder = new URL("../public/email/", import.meta.url).pathname;
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch();
// Shown at 48 or 36 points: 144 pixels stays sharp on an iPhone.
const page = await browser.newPage({ viewport: { width: 144, height: 144 } });
for (const [name, [drawing, colour]] of Object.entries(EMAIL_ICONS)) {
  await page.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh;background:${colour}}</style>
    <svg viewBox="-9 -9 42 42"><path d="${iconPath(drawing)}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`);
  writeFileSync(`${folder}${name}.png`, await page.screenshot());
}
await browser.close();
