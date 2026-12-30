import { describe, expect, it } from "vitest";
import { escapeAttr, escapeHtml } from "../src/escapeHtml.js";

describe("escapeHtml / escapeAttr", () => {
  it("escapes HTML special characters", () => {
    expect(escapeHtml(`<img src=x onerror=alert(1)>`)).toBe(
      "&lt;img src=x onerror=alert(1)&gt;"
    );
    expect(escapeHtml("A & B")).toBe("A &amp; B");
  });

  it("escapes quotes for attributes", () => {
    expect(escapeAttr('evil"id')).toBe("evil&quot;id");
    expect(escapeHtml(`it's`)).toBe("it&#39;s");
  });

  it("keeps a quoted year key inside an export option value", () => {
    const year = `2026" onfocus="alert(1)`;
    const html = `<option value="${escapeAttr(year)}">${escapeHtml(year)}</option>`;
    expect(html).toBe(
      `<option value="2026&quot; onfocus=&quot;alert(1)">2026&quot; onfocus=&quot;alert(1)</option>`
    );
    expect(html.match(/"/g)).toEqual(['"', '"']);
  });
});
