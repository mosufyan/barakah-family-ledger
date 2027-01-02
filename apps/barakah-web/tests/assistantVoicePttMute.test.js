import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { renderAssistantWidgetShell } from "../src/assistant/widget.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pttSrc = readFileSync(join(root, "src/assistant/voicePtt.js"), "utf8");
const widgetSrc = readFileSync(join(root, "src/assistant/widget.js"), "utf8");

describe("PTT speaker mute", () => {
  it("persists mute across rewires via muted/onMutedChange", () => {
    expect(pttSrc).toMatch(/opts\.muted\?\.\(\)/);
    expect(pttSrc).toMatch(/onMutedChange/);
    expect(pttSrc).toMatch(/setMuted\(!muted\)/);
    expect(pttSrc).toMatch(/data-assistant-ptt-mute/);
    expect(pttSrc).toMatch(/stopPlaybackAudio/);
    // One voice: the browser's own never speaks.
    expect(pttSrc).not.toMatch(/speechSynthesis|SpeechSynthesis/);
  });

  it("widget keeps voiceMuted and paints header mute in PTT mode", () => {
    expect(widgetSrc).toMatch(/let voiceMuted/);
    expect(widgetSrc).toMatch(/onMutedChange/);
    expect(widgetSrc).toMatch(/data-assistant-header-mute/);
    expect(widgetSrc).toMatch(/paintHeaderMute/);
    expect(widgetSrc).toMatch(/toggleVoiceMute/);

    const html = renderAssistantWidgetShell({
      theme: "light",
      open: true,
      voiceMode: true,
      voiceEnabled: true,
      s2sEnabled: false,
      voicePath: "ptt",
    });
    expect(html).toContain('data-assistant-header-mute="1"');
    expect(html).toContain('data-assistant-ptt-mute="1"');
  });
});
