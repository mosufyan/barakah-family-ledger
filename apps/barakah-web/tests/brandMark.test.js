import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { APP_BRAND, APP_ICON_SRC, brandMarkHtml } from "../src/brand.js";
import { renderLandingPage } from "../src/landing.js";
import { renderInstallCardHtml } from "../src/pwaInstall.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = join(root, "public");

describe("brand mark", () => {
  it("renders the shared logo image without an outer heart lining or FL text", () => {
    const html = brandMarkHtml();
    expect(html).toContain("brand-mark");
    expect(html).toContain("brand-mark-icon");
    expect(html).toContain(`src="${APP_ICON_SRC}"`);
    expect(html).toContain(`alt="${APP_BRAND}"`);
    expect(html).not.toContain("brand-mark-heart");
    expect(html).not.toContain("brand-mark-heart-outline");
    expect(html).not.toMatch(/>\s*FL\s*</);
  });

  it("landing header uses the logo mark instead of FL", () => {
    const html = renderLandingPage({ screen: "home" });
    expect(html).toContain("brand-mark");
    expect(html).toContain(`src="${APP_ICON_SRC}"`);
    expect(html).not.toMatch(/class="lp-mark"[^>]*>\s*FL\s*</);
  });

  it("PWA install card includes the same brand mark without outer lining", () => {
    const html = renderInstallCardHtml((s) => s);
    expect(html).toContain("brand-mark");
    expect(html).toContain(`src="${APP_ICON_SRC}"`);
    expect(html).not.toContain("brand-mark-heart-outline");
  });

  it("ships favicon.ico / 16 / 32 from the logo and lists favicon.ico first in index.html", () => {
    expect(existsSync(join(publicDir, "favicon.ico"))).toBe(true);
    expect(existsSync(join(publicDir, "favicon-16x16.png"))).toBe(true);
    expect(existsSync(join(publicDir, "favicon-32x32.png"))).toBe(true);
    const ico = readFileSync(join(publicDir, "favicon.ico"));
    // ICO magic: 00 00 01 00
    expect(ico[0]).toBe(0);
    expect(ico[1]).toBe(0);
    expect(ico[2]).toBe(1);
    expect(ico[3]).toBe(0);

    const html = readFileSync(join(root, "index.html"), "utf8");
    const icoIdx = html.indexOf('href="./favicon.ico"');
    const png32Idx = html.indexOf('href="./favicon-32x32.png"');
    const png192Idx = html.indexOf('href="./pwa-192x192.png"');
    expect(icoIdx).toBeGreaterThan(-1);
    expect(png32Idx).toBeGreaterThan(-1);
    expect(png192Idx).toBeGreaterThan(-1);
    expect(icoIdx).toBeLessThan(png32Idx);
    expect(png32Idx).toBeLessThan(png192Idx);
  });

  it("brand mark CSS has no lub-dub heartbeat on the logo icon", () => {
    const css = readFileSync(join(root, "src/style.css"), "utf8");
    const block = css.match(/\.brand-mark-icon\s*\{[^}]*\}/);
    expect(block?.[0] || "").not.toMatch(/loveHeartBeat|animation\s*:/);
    expect(css).not.toMatch(/brand-mark-heart-outline/);
    expect(css).not.toMatch(/\.brand-mark:hover\s+\.brand-mark-icon[\s\S]{0,80}animation/);
  });
});
