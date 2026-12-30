import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { renderAssistantConfirmCard } from "../src/assistant/confirmCard.js";
import {
  ASSISTANT_MOBILE_MAX_WIDTH,
  renderAssistantWidgetShell,
} from "../src/assistant/widget.js";

function miniEsc(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const esc = { escapeHtml: miniEsc, escapeAttr: miniEsc };

describe("renderAssistantWidgetShell", () => {
  it("exposes FAB, panel, composer, and theme class hooks", () => {
    const html = renderAssistantWidgetShell({
      theme: "dark",
      narrow: false,
      open: true,
      locales: ["en-US", "hi-IN"],
      defaultLocale: "en-US",
      suggestions: ["How is this month?"],
    });
    expect(html).toContain('data-assistant-widget="1"');
    expect(html).toContain('data-assistant-fab="1"');
    expect(html).toContain('data-assistant-panel="1"');
    expect(html).toContain('data-assistant-messages="1"');
    expect(html).toContain('data-assistant-composer="1"');
    expect(html).toContain('data-assistant-suggestions="1"');
    expect(html).toContain('data-assistant-locale="1"');
    expect(html).toContain('data-assistant-expand="1"');
    expect(html).toContain("assistant-widget--dark");
    expect(html).toContain("How is this month?");
    expect(html).toContain("English (US)");
    expect(html).toContain("हिन्दी");
    expect(html).toContain('role="dialog"');
  });

  it("shows a header mute control in push-to-talk voice mode", () => {
    const html = renderAssistantWidgetShell({
      theme: "light",
      open: true,
      voiceMode: true,
      voiceEnabled: true,
      s2sEnabled: true,
      voicePath: "ptt",
    });
    expect(html).toContain('data-assistant-header-mute="1"');
    expect(html).toContain('data-assistant-ptt-mute="1"');
  });

  it("uses owner-chat status — not speech-to-speech copy — when live with owner", () => {
    const html = renderAssistantWidgetShell({
      theme: "light",
      open: true,
      liveActive: true,
      voiceEnabled: true,
      s2sEnabled: true,
    });
    expect(html).toContain("Live chat with the owner");
    expect(html).not.toMatch(/speech-to-speech/i);
    expect(html).toContain("assistant-widget--live");
  });

  it("adds narrow layout hook when viewport is mobile", () => {
    const html = renderAssistantWidgetShell({
      theme: "light",
      narrow: true,
      open: false,
      locales: ["en-US"],
      defaultLocale: "en-US",
      suggestions: [],
    });
    expect(html).toContain("assistant-widget--narrow");
    expect(html).toContain("assistant-widget--light");
    expect(html).toContain('aria-expanded="false"');
  });

  it("documents the mobile breakpoint constant", () => {
    expect(ASSISTANT_MOBILE_MAX_WIDTH).toBe(639);
  });
});

describe("renderAssistantConfirmCard", () => {
  it("renders Confirm and Cancel with draft identifiers", () => {
    const html = renderAssistantConfirmCard(
      {
        id: "draft123",
        checksum: "sum456",
        preview: "Add a $50 expense",
        intent: { action: "txn_add" },
      },
      esc
    );
    expect(html).toContain('data-assistant-confirm-card="1"');
    expect(html).toContain('data-assistant-confirm="1"');
    expect(html).toContain('data-assistant-cancel="1"');
    expect(html).toContain('data-assistant-draft-id="draft123"');
    expect(html).toContain('data-assistant-draft-checksum="sum456"');
    expect(html).toContain("Add a $50 expense");
    expect(html).not.toContain('data-assistant-typed-confirm="1"');
  });

  it("shows typed-confirm input for destructive owner actions", () => {
    const html = renderAssistantConfirmCard(
      {
        id: "d1",
        checksum: "c1",
        preview: "Restore backup",
        intent: { action: "restore_backup" },
      },
      esc
    );
    expect(html).toContain('data-assistant-typed-confirm="1"');
    expect(html).toMatch(/Type <strong>RESTORE<\/strong>/);
  });
});

describe("assistant widget styles", () => {
  it("full-bleeds the panel on viewports up to 639px", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const css = fs.readFileSync(path.join(here, "../src/style.css"), "utf8");
    expect(css).toMatch(
      /@media\s*\(max-width:\s*639px\)[\s\S]*\.assistant-widget--narrow[\s\S]*\.assistant-widget-panel/
    );
  });

  it("forces hidden panels off so display:flex cannot trap the chat open", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const css = fs.readFileSync(path.join(here, "../src/style.css"), "utf8");
    expect(css).toMatch(/\.assistant-widget-panel\[hidden\][\s\S]*display:\s*none\s*!important/);
  });

  it("brands the assistant header with theme colors for light and dark", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const css = fs.readFileSync(path.join(here, "../src/style.css"), "utf8");
    expect(css).toMatch(/\.assistant-widget--light\s*\{[\s\S]*--assistant-chrome:\s*var\(--brand\)/);
    expect(css).toMatch(/\.assistant-widget--dark\s*\{[\s\S]*--assistant-chrome:/);
    expect(css).toMatch(
      /\.assistant-widget-brand-name[\s\S]*color:\s*var\(--assistant-on-chrome\)/
    );
    expect(css).not.toMatch(/--assistant-chrome:\s*#080b13/);
  });

  it("keeps suggestion chips in a sticky footer above the composer", () => {
    const html = renderAssistantWidgetShell({
      theme: "light",
      open: true,
      suggestions: ["How is this month?"],
    });
    const footerIdx = html.indexOf('data-assistant-footer="1"');
    const suggestIdx = html.indexOf('data-assistant-suggestions="1"');
    const composerIdx = html.indexOf('data-assistant-composer="1"');
    expect(footerIdx).toBeGreaterThan(-1);
    expect(suggestIdx).toBeGreaterThan(footerIdx);
    expect(composerIdx).toBeGreaterThan(suggestIdx);
    expect(html).toContain("assistant-suggest-chip");
  });

  it("keeps expanded panel sizes after desktop media queries", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const css = fs.readFileSync(path.join(here, "../src/style.css"), "utf8");
    expect(css).toMatch(
      /@media\s*\(min-width:\s*768px\)[\s\S]*?\.assistant-widget--expanded\s*\{[\s\S]*?--assistant-panel-w:/
    );
    expect(css).toMatch(/\.assistant-widget-resize\s*\{[\s\S]*?cursor:\s*nwse-resize/);
    expect(css).toMatch(
      /\.assistant-widget-status[\s\S]*?white-space:\s*nowrap[\s\S]*?text-overflow:\s*ellipsis/
    );
  });

  it("keeps follow-up chips on one horizontally scrollable row", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const css = fs.readFileSync(path.join(here, "../src/style.css"), "utf8");
    const chipBlock = css.match(/\.assistant-suggest-chip\s*\{[\s\S]*?\n\}/)?.[0] || "";
    const suggestBlock =
      css.match(/\.assistant-widget-suggestions\s*\{[\s\S]*?\n\}/)?.[0] || "";
    expect(suggestBlock).toMatch(/flex-wrap:\s*nowrap/);
    expect(suggestBlock).toMatch(/overflow-x:\s*auto/);
    expect(chipBlock).toMatch(/white-space:\s*nowrap/);
    expect(chipBlock).toMatch(/flex:\s*0\s+0\s+auto/);
    expect(chipBlock).not.toMatch(/max-width:\s*14rem/);
    expect(css).toMatch(/\.assistant-suggest-chip:active\s*\{/);
    expect(css).toMatch(/\.assistant-suggest-chip:focus-visible\s*\{/);
  });

  it("renders a drag-resize handle on the assistant panel", () => {
    const html = renderAssistantWidgetShell({
      theme: "light",
      open: true,
      suggestions: ["How is this month?"],
    });
    expect(html).toContain('data-assistant-resize="1"');
    expect(html).toContain("Drag to resize");
  });

  it("swaps text footer for a portfolio-style voice stage when Talk is on", () => {
    const html = renderAssistantWidgetShell({
      theme: "light",
      open: true,
      voiceEnabled: true,
      s2sEnabled: true,
      voiceMode: true,
      voicePath: "ptt",
      remainingVoice: 8,
    });
    expect(html).toContain("assistant-widget--voice");
    expect(html).toContain('data-assistant-voice-stage="1"');
    expect(html).toContain('data-assistant-talk="1"');
    expect(html).toContain("Push-to-talk");
    expect(html).toContain("Live call");
    expect(html).toContain("Back to text chat");
    expect(html).toContain('data-assistant-footer="1" hidden');
  });

  it("uses a message FAB when closed and a header scan chrome when open", () => {
    const closed = renderAssistantWidgetShell({ theme: "light", open: false });
    expect(closed).toContain('data-assistant-fab-icon="1"');
    expect(closed).not.toContain("header-scan");
    const open = renderAssistantWidgetShell({ theme: "light", open: true });
    expect(open).not.toContain("header-scan");
  });

  it("hides Talk to owner for owners (ownerAdmin) in offerLive", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = fs.readFileSync(path.join(here, "../src/assistant/widget.js"), "utf8");
    expect(src).toMatch(
      /function offerLive\(\)\s*\{[\s\S]*?caps\?\.ownerAdmin\)\s*return false/
    );
  });

  it("renders an in-panel lockdown banner when Site Controls pause the assistant", () => {
    const html = renderAssistantWidgetShell({
      theme: "light",
      open: true,
      lockdown: {
        active: true,
        kind: "incident",
        label: "Something is being fixed",
        message: "Assistant is limited during incident response.",
      },
    });
    expect(html).toContain('data-assistant-lockdown-banner="1"');
    expect(html).toContain("Something is being fixed");
    expect(html).toContain('data-assistant-footer="1" hidden');
  });

  it("mounts mermaid after painting messages and voice captions", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = fs.readFileSync(path.join(here, "../src/assistant/widget.js"), "utf8");
    expect(src).toMatch(/mountAssistantMermaid/);
    expect(src).toMatch(/formatReply:\s*formatAssistantReplyHtml/);
  });

  it("scales assistant messages and mermaid diagrams across mobile/tablet/desktop", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const css = fs.readFileSync(path.join(here, "../src/style.css"), "utf8");
    const formatSrc = fs.readFileSync(path.join(here, "../src/assistant/formatReply.js"), "utf8");
    expect(css).toMatch(/\.assistant-msg:has\(\.assistant-mermaid\)/);
    expect(css).toMatch(/@media\s*\(max-width:\s*639px\)[\s\S]*\.assistant-msg\s*\{[\s\S]*max-width:\s*100%/);
    expect(css).toMatch(
      /@media\s*\(min-width:\s*640px\)\s*and\s*\(max-width:\s*1023px\)[\s\S]*\.assistant-msg/
    );
    expect(css).toMatch(/@media\s*\(min-width:\s*1024px\)[\s\S]*\.assistant-msg/);
    expect(css).toMatch(/\.assistant-mermaid\s+svg[\s\S]*max-width:\s*100%/);
    expect(formatSrc).toMatch(/fitMermaidSvg|useMaxWidth:\s*true/);
    expect(formatSrc).toMatch(/preserveAspectRatio/);
  });
});