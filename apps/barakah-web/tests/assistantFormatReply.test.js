import { describe, expect, it } from "vitest";
import { formatAssistantReplyHtml } from "../src/assistant/formatReply.js";

function esc(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

describe("formatAssistantReplyHtml", () => {
  it("makes a heading of a line that begins with #, and never shows the marks", () => {
    for (const marks of ["#", "##", "###"]) {
      const html = formatAssistantReplyHtml(`You spent $10.\n\n${marks} What went up\n- **Car:** $4\n${marks} Good <b>steps</b>\nWalk more.`, esc);
      expect(html).toContain("<p>You spent $10.</p>");
      expect(html).toMatch(/<p class="assistant-msg-head">[^\n]*?📈[^\n]*?<span>What went up<\/span><\/p><ul/);
      expect(html).toContain("<span>Good &lt;b&gt;steps&lt;/b&gt;</span></p><p>Walk more.</p>");
      expect(html).not.toContain("#");
    }
    expect(formatAssistantReplyHtml("You are #1 in\n#family", esc)).toContain("You are #1 in #family");
  });

  it("renders bold and bullet lists as HTML", () => {
    const html = formatAssistantReplyHtml(
      "Year **2026** snapshot:\n- **Income:** $10\n- **Expenses:** $4\n• **Net:** $6",
      esc
    );
    expect(html).toContain("<strong>2026</strong>");
    expect(html).toContain('<ul class="assistant-msg-list assistant-stats">');
    expect(html).toContain(
      '<li class="assistant-stat"><span class="assistant-stat-label">Income</span><span class="assistant-stat-value">$10</span></li>'
    );
    expect(html).toContain('<span class="assistant-stat-label">Expenses</span><span class="assistant-stat-value">$4</span>');
    expect(html).toContain('<span class="assistant-stat-label">Net</span><span class="assistant-stat-value">$6</span>');
    expect(html).not.toContain("**Income:**");
  });

  it("turns a short lead line ending in a colon into an emoji header", () => {
    const html = formatAssistantReplyHtml("Zakat across **2024–2026**:\n- **2024:** $1", esc);
    expect(html).toMatch(/^<p class="assistant-msg-head"><span class="assistant-msg-head-icon" aria-hidden="true">🕌<\/span>/);
    expect(formatAssistantReplyHtml("USD→INR for **2026**:\n- **Rate:** 88", esc)).toContain(">💱<");
    expect(formatAssistantReplyHtml("Top categories for **2026**:\n- **Food:** ₹1", esc)).toContain(">🧾<");
    expect(formatAssistantReplyHtml("Household access:\n- **Sam:** owner", esc)).toContain(">👥<");
  });

  it("colors rising and falling change rows", () => {
    const html = formatAssistantReplyHtml(
      "Changes:\n- 📈 **Income 2024→2026:** +$500 (+5.0%)\n- 📉 **Expenses 2024→2026:** −$20 (-1.0%)\n- **Net:** $6",
      esc
    );
    expect(html).toContain('class="assistant-stat assistant-stat--up"');
    expect(html).toContain('class="assistant-stat assistant-stat--down"');
    expect(html).toContain('<span class="assistant-stat-icon" aria-hidden="true">📈</span>');
  });

  it("keeps plain bullets as a normal list", () => {
    const html = formatAssistantReplyHtml("Next steps:\n- Review categories\n- Freeze FX", esc);
    expect(html).toContain('<ul class="assistant-msg-list"><li>Review categories</li>');
  });

  it("escapes raw HTML in answers", () => {
    const html = formatAssistantReplyHtml('Hello <script>alert(1)</script> **friend**', esc);
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain("<strong>friend</strong>");
  });

  it("keeps short prose as a paragraph", () => {
    const html = formatAssistantReplyHtml("I'm doing well — happy to help.", esc);
    expect(html).toBe("<p>I'm doing well — happy to help.</p>");
  });

  it("autolinks emails and URLs with literal visible text", () => {
    const html = formatAssistantReplyHtml(
      "Email owner@example.com or visit https://example.com/ledger.",
      esc
    );
    expect(html).toContain('href="mailto:owner@example.com"');
    expect(html).toContain(">owner@example.com</a>");
    expect(html).toContain('href="https://example.com/ledger"');
    expect(html).toContain(">https://example.com/ledger</a>");
  });

  it("keeps contact mailto/URL labels literal (not Click here)", () => {
    const html = formatAssistantReplyHtml(
      "Reach us at [Click here](mailto:family@example.com) or [website](https://ledger.example).",
      esc
    );
    expect(html).toContain('href="mailto:family@example.com"');
    expect(html).toContain(">family@example.com</a>");
    expect(html).not.toContain(">Click here</a>");
    expect(html).toContain('href="https://ledger.example"');
    expect(html).toContain(">https://ledger.example</a>");
  });

  it("renders angle-bracket contact autolinks literally", () => {
    const html = formatAssistantReplyHtml("Contact <owner@twin.homes>", esc);
    expect(html).toContain('href="mailto:owner@twin.homes"');
    expect(html).toContain(">owner@twin.homes</a>");
    expect(html).not.toContain("&lt;owner@twin.homes&gt;");
  });

  it("renders inline and fenced code safely", () => {
    const html = formatAssistantReplyHtml(
      "Use `txn_add` then:\n```js\nconfirm()\n```",
      esc
    );
    expect(html).toContain('<code class="assistant-msg-code">txn_add</code>');
    expect(html).toContain('data-lang="js"');
    expect(html).toContain("confirm()");
    expect(html).not.toContain("```");
  });

  it("emits mermaid placeholders from fenced diagrams", () => {
    const html = formatAssistantReplyHtml(
      "Flow:\n```mermaid\npie title Spend\n  \"Food\" : 40\n  \"Rent\" : 60\n```",
      esc
    );
    expect(html).toContain('data-assistant-mermaid="1"');
    expect(html).toContain("data-mermaid-src=");
    expect(decodeURIComponent(html.match(/data-mermaid-src="([^"]+)"/)[1])).toContain(
      'pie title Spend'
    );
  });

  it("treats unlabeled pie/flowchart fences as mermaid (not plain code)", () => {
    const html = formatAssistantReplyHtml(
      "Shown below:\n```\npie title 2026 Ledger\n  \"Income\" : 100\n  \"Expenses\" : 40\n```",
      esc
    );
    expect(html).toContain('data-assistant-mermaid="1"');
    expect(html).not.toContain('data-lang="text"');
  });

  it("sanitizes currency symbols and commas in mermaid pie values", async () => {
    const { sanitizeMermaidSource } = await import("../src/assistant/formatReply.js");
    const dirty =
      'pie title 2026 Ledger\n  "Income" : $98,450.25\n  "Expenses" : $61,230.75';
    expect(sanitizeMermaidSource(dirty)).toContain('"Income" : 98450.25');
    expect(sanitizeMermaidSource(dirty)).toContain('"Expenses" : 61230.75');
    expect(sanitizeMermaidSource(dirty)).not.toMatch(/\$|,/);
  });

  it("renders _italic_ notes but leaves snake_case and URLs alone", () => {
    const html = formatAssistantReplyHtml("_No data for 2023._ See ledger_year and https://x.test/_a_", esc);
    expect(html).toContain("<em>No data for 2023.</em>");
    expect(html).toContain("ledger_year");
    expect(html).toContain('href="https://x.test/_a_"');
  });

  it("keeps a header's bold words inside one text span", () => {
    const html = formatAssistantReplyHtml("Zakat across **2024–2026**:\n- **2024:** $1", esc);
    expect(html).toMatch(/assistant-msg-head-icon[^>]*>[^<]+<\/span><span>Zakat across <strong>2024–2026<\/strong>:<\/span>/);
  });

  it("splits 'a · b' stat values into labelled parts", () => {
    const html = formatAssistantReplyHtml("- **2025:** income $10 · expenses $4", esc);
    expect(html).toContain('<span class="assistant-stat-part"><span class="assistant-stat-part-key">income</span>$10</span>');
    expect(html).toContain('<span class="assistant-stat-part-key">expenses</span>$4</span>');
  });
});
