import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "src/style.css"), "utf8");
const app = (name) => readFileSync(join(root, "../barakah-ios/Barakah", name), "utf8");

function mediaBlocks(query) {
  const re = new RegExp(`@media\\s*\\(${query}\\)\\s*\\{`, "g");
  return [...css.matchAll(re)].map((m) => {
    let depth = 0;
    for (let i = m.index; i < css.length; i += 1) {
      if (css[i] === "{") depth += 1;
      else if (css[i] === "}") {
        depth -= 1;
        if (depth === 0) return css.slice(m.index, i + 1);
      }
    }
    return "";
  });
}

describe("iPhone fit", () => {
  it("keeps the landing menu below the status bar on phones", () => {
    const phoneNav = mediaBlocks("max-width:\\s*860px").find((block) =>
      /\.lp-nav\s*\{/.test(block)
    );
    expect(phoneNav).toBeTruthy();
    expect(phoneNav).toMatch(
      /\.lp-nav\s*\{[^}]*padding:[^;]*safe-area-inset-top/
    );
  });

  it("lets the landing menu stay on screen while the page scrolls", () => {
    expect(css).toMatch(/\.lp\s*\{[^}]*overflow-x:\s*clip/);
    expect(css).not.toMatch(/\.lp\s*\{[^}]*overflow-x:\s*hidden/);
  });

  it("keeps the iPhone app content below the status bar", () => {
    const page = app("RootView.swift").match(/struct WebScreen[\s\S]*?\n\}/)[0];
    expect(page).toMatch(/Color\("Page"\)\.ignoresSafeArea\(\)/);
    expect(page).not.toMatch(/WebPage\([^\n]*ignoresSafeArea/);
  });

  it("only restyles page parts that exist", () => {
    const script = app("WebScripts.swift");
    const pages = readdirSync(join(root, "src"))
      .filter((file) => file.endsWith(".js"))
      .map((file) => readFileSync(join(root, "src", file), "utf8"))
      .join("\n");
    const styles = script.slice(script.indexOf("sheet.replaceSync("), script.indexOf("// The app already shows"));
    const names = new Set([...styles.matchAll(/\.(lp[\w-]*|theme-toggle|toast)|\[(data-[\w-]+)/g)].map((m) => m[1] || m[2]));
    expect(names.size).toBeGreaterThan(20);
    for (const name of [...names, "data-lp-form", "lp-banner"]) {
      expect(pages).toContain(name);
    }
  });

  it("wraps export format chips so Workbook stays fully visible", () => {
    const phone = mediaBlocks("max-width:\\s*560px").find((block) =>
      block.includes(".export-chip")
    );
    expect(phone).toBeTruthy();
    expect(phone).toMatch(/\.scroll-chips\s*\{[^}]*flex-wrap:\s*wrap/);
  });

  it("wraps Total helper text inside the card", () => {
    expect(css).toMatch(
      /\.summary-block\s+\.muted\s*\{[^}]*overflow-wrap:\s*anywhere/
    );
  });

  it("keeps the assistant logo inside the phone panel", () => {
    const phone = mediaBlocks("max-width:\\s*639px\\)\\s*,\\s*\\(max-height:\\s*500px").find((block) =>
      block.includes(".assistant-widget--narrow .assistant-widget-header")
    );
    expect(phone).toBeTruthy();
    expect(phone).toMatch(
      /\.assistant-widget--narrow \.assistant-widget-header\s*\{[^}]*overflow:\s*visible/
    );
    expect(phone).toMatch(
      /\.assistant-widget--narrow \.assistant-widget-suggestions\s*\{[^}]*flex-wrap:\s*wrap/
    );
  });

  it("leaves room to scroll the last signed-in content above the assistant button", () => {
    expect(css).toMatch(
      /@media\s*\(max-width:\s*639px\)[\s\S]*#app\s*\{[^}]*padding-bottom:\s*calc\(5\.5rem \+ env\(safe-area-inset-bottom\)\)/
    );
  });
});
