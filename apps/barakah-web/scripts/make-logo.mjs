/** Draws every Barakah icon, for the website and the iPhone app, from the one drawing in src/brand.js: node scripts/make-logo.mjs */
import { writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { brandTile } from "../src/brand.js";

const web = new URL("../public/", import.meta.url).pathname;
const ios = new URL("../../barakah-ios/", import.meta.url).pathname;

// iOS lays its own tint over this one, so only light and dark count.
const gray = { page: ["#1C1C1C", "#000000"], frame: ["#FFFFFF", "#E6E6E6"], dawn: ["#9A9A9A", "#6A6A6A"], sun: ["#F2F2F2", "#CFCFCF"], night: "#141414", lattice: "#D8D8D8" };
const icon = (more = {}) => brandTile({ round: false, ...more });

const browser = await chromium.launch();
const page = await browser.newPage();
async function draw(svg, side, file) {
  await page.setViewportSize({ width: side, height: side });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`);
  const png = await page.screenshot({ omitBackground: true });
  if (file) writeFileSync(file, png);
  return png;
}

const tile = brandTile();
writeFileSync(web + "favicon.svg", `${icon()}\n`);
await draw(icon(), 16, web + "favicon-16x16.png");
await draw(icon(), 32, web + "favicon-32x32.png");
await draw(icon(), 180, web + "apple-touch-icon.png");
await draw(icon(), 192, web + "pwa-192x192.png");
await draw(icon(), 512, web + "pwa-512x512.png");
// Android cuts a circle out of this one.
await draw(icon({ size: 0.8 }), 512, web + "pwa-maskable-512x512.png");

const sides = [16, 32, 48], pictures = [];
for (const side of sides) pictures.push(await draw(icon(), side));
const head = Buffer.alloc(6 + 16 * sides.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sides.length, 4);
let at = head.length;
sides.forEach((side, i) => {
  const entry = 6 + 16 * i;
  head.writeUInt8(side, entry);
  head.writeUInt8(side, entry + 1);
  head.writeUInt16LE(1, entry + 4);
  head.writeUInt16LE(32, entry + 6);
  head.writeUInt32LE(pictures[i].length, entry + 8);
  head.writeUInt32LE(at, entry + 12);
  at += pictures[i].length;
});
writeFileSync(web + "favicon.ico", Buffer.concat([head, ...pictures]));

const set = ios + "Barakah/Assets.xcassets/AppIcon.appiconset/";
await draw(icon(), 1024, set + "AppIcon-1024.png");
await draw(icon(), 1024, set + "AppIcon-dark.png");
await draw(icon({ colors: gray }), 1024, set + "AppIcon-tinted.png");
// iOS draws the opening screen when the app is installed, from artwork it may still hold in memory.
// After changing the logo, restart the iPhone and then install the app again.
for (const scale of [1, 2, 3]) await draw(tile, 150 * scale, `${ios}Shared/Shared.xcassets/BarakahHeart.imageset/logo@${scale}x.png`);
await browser.close();
