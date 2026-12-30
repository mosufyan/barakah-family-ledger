import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("voice captions auto-scroll", () => {
  it("pins only the captions scroller — never scrollIntoView (avoids panel jump)", () => {
    const src = readFileSync(join(root, "src/assistant/voiceStage.js"), "utf8");
    expect(src).toMatch(/export function scrollVoiceCaptionsToLatest/);
    expect(src).toMatch(/box\.scrollTop\s*=\s*box\.scrollHeight/);
    expect(src).not.toMatch(/scrollIntoView/);
    expect(src).toMatch(/requestAnimationFrame/);
    expect(src).toMatch(/paintVoiceCaptions[\s\S]*scrollVoiceCaptionsToLatest/);
  });

  it("keeps the captions pane full-bleed and scrollable in CSS", () => {
    const css = readFileSync(join(root, "src/style.css"), "utf8");
    const block =
      css.match(/\.assistant-voice-captions\s*\{[\s\S]*?\n\}/)?.[0] || "";
    expect(block).toMatch(/overflow-y:\s*auto/);
    expect(block).toMatch(/max-width:\s*none/);
    expect(block).toMatch(/min-height:\s*0/);
    expect(block).toMatch(/flex:\s*1\s+1\s+auto/);
  });

  it("formats assistant captions with rich-text helper hooks", () => {
    const src = readFileSync(join(root, "src/assistant/voiceStage.js"), "utf8");
    expect(src).toMatch(/opts\.formatReply/);
    expect(src).toMatch(/afterPaint/);
  });
});
