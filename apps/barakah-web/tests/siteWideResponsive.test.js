import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "src/style.css"), "utf8");
const main = readFileSync(join(root, "src/main.js"), "utf8");
const ownerChat = readFileSync(join(root, "src/assistant/ownerChatUi.js"), "utf8");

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

describe("site-wide responsive layout", () => {
  it("cardizes dashboard year comparison on phones and tablets with data-labels", () => {
    expect(main).toMatch(/class="table-wrap year-compare-wrap"/);
    expect(main).toMatch(/class="year-compare-table"/);
    expect(main).toContain('data-label="${escapeAttr(homeName(x))} income"');
    expect(main).toMatch(/data-label="Net savings"/);
    const card = mediaBlocks("max-width:\\s*1023px").find((b) =>
      b.includes(".year-compare-table")
    );
    expect(card).toBeTruthy();
    expect(card).toMatch(/\.year-compare-table[\s\S]*display:\s*block/);
    expect(card).toMatch(/\.year-compare-table\s+thead[\s\S]*display:\s*none/);
    expect(card).toMatch(/\.year-compare-table\s+td::before[\s\S]*attr\(data-label\)/);
  });

  it("keeps dense txn tables only from 1024px up (tablets stay cardized)", () => {
    expect(css).toMatch(
      /@media\s*\(min-width:\s*1024px\)\s*\{[\s\S]*\.txn-table\s*\{[\s\S]*min-width:\s*720px/
    );
  });

  it("wraps the chrome toolbar on narrow phones instead of nowrap", () => {
    const block = mediaBlocks("max-width:\\s*560px").find((b) => b.includes(".toolbar {")) || "";
    expect(block).toMatch(/\.toolbar\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(block).not.toMatch(/\.toolbar\s*\{[^}]*flex-wrap:\s*nowrap/);
  });

  it("stacks viewer banner and people card actions under tablet widths", () => {
    const card = mediaBlocks("max-width:\\s*1023px").find((b) => b.includes(".viewer-banner")) || "";
    expect(card).toMatch(/\.viewer-banner[\s\S]*flex-direction:\s*column/);
    expect(card).toMatch(/\.people-card-toolbar-actions[\s\S]*flex-direction:\s*column/);
  });

  it("styles owner live inbox and stacks reply actions on phones", () => {
    expect(ownerChat).toMatch(/owner-live-session-row/);
    expect(css).toMatch(/\.owner-live-session-row\s*\{[\s\S]*minmax\(0,\s*1fr\)/);
    expect(css).toMatch(/\.owner-live-inbox\.is-reading \.owner-live-thread\s*\{/);
    expect(css).toMatch(
      /@media\s*\(max-width:\s*560px\)[\s\S]*\.owner-live-reply-form\s+\.row[\s\S]*flex-direction:\s*column/
    );
  });

  it("keeps zakat asset dialogs single-column on phones", () => {
    expect(css).toMatch(
      /@media\s*\(min-width:\s*560px\)\s*\{[\s\S]*\.zakat-asset-basics[\s\S]*grid-template-columns:\s*1fr 1fr 1fr/
    );
    expect(css).not.toMatch(
      /@media\s*\(min-width:\s*400px\)\s*\{[\s\S]*\.zakat-asset-basics/
    );
  });

  it("scales the content rail from laptop through ultrawide / XDR", () => {
    expect(css).toMatch(/@media\s*\(min-width:\s*1280px\)[\s\S]*--max:\s*1200px/);
    expect(css).toMatch(/@media\s*\(min-width:\s*1600px\)[\s\S]*--max:\s*1440px/);
    expect(css).toMatch(/@media\s*\(min-width:\s*1920px\)[\s\S]*--max:\s*1600px/);
    expect(css).toMatch(/@media\s*\(min-width:\s*2560px\)[\s\S]*--max:\s*1800px/);
    expect(css).toMatch(/@media\s*\(min-width:\s*3000px\)[\s\S]*--max:\s*2000px/);
    expect(css).toMatch(/\.lp-nav\s*\{[\s\S]{0,400}--lp-nav-gutter:[^;]*var\(--max\)/);
    expect(css).toMatch(/\.lp-section\s*\{[\s\S]{0,400}max-width:\s*var\(--max\)/);
    expect(css).toMatch(/\.lp-hero\s*\{[\s\S]{0,400}max-width:\s*var\(--max\)/);
  });

  it("opens export studio split layout from tablet landscape / desktop widths", () => {
    expect(main).toMatch(/matchMedia\(\s*["']\(max-width:\s*1023px\)["']\s*\)/);
    expect(css).toMatch(/@media\s*\(max-width:\s*1023px\)[\s\S]*\.export-mobile-bar/);
    expect(css).toMatch(/@media\s*\(min-width:\s*1024px\)[\s\S]*\.export-studio-layout[\s\S]*grid-template-columns/);
  });
});
