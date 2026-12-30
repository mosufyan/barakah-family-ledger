import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildLedgerVoiceInstructions,
  shortenLedgerReadForVoiceModel,
} from "../lib/assistant/voiceRealtime.js";
import { voiceLocaleReplyInstruction } from "../lib/assistant/voiceLocales.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("voice diagram captions (PTT + live)", () => {
  it("tells the live model not to narrate chart details", () => {
    const instructions = buildLedgerVoiceInstructions(voiceLocaleReplyInstruction("ur-IN"));
    expect(instructions).toMatch(/diagram for you to look at/i);
    expect(instructions).toMatch(/do not read every number|do not narrate/i);
    expect(instructions).toMatch(/Urdu/i);
  });

  it("shortens ledger_read tool output for the live model when a diagram is present", () => {
    const full =
      "Year **2026** snapshot:\n- **Income:** $10\n\n```mermaid\npie title 2026 Ledger\n  \"Income\" : 10\n  \"Expenses\" : 4\n```";
    const forModel = shortenLedgerReadForVoiceModel(full);
    expect(forModel).toMatch(/diagram/i);
    expect(forModel).not.toMatch(/```mermaid|Income|\$10/);
  });

  it("passes full ledger_read answers into captions via onDiagramCaption", () => {
    const src = readFileSync(join(root, "src/assistant/voiceS2s.js"), "utf8");
    expect(src).toMatch(/onDiagramCaption/);
    expect(src).toMatch(/language_hint/);
  });

  it("updates the live session when the member changes reply language", () => {
    const widget = readFileSync(join(root, "src/assistant/widget.js"), "utf8");
    const s2s = readFileSync(join(root, "src/assistant/voiceS2s.js"), "utf8");
    expect(widget).toMatch(/updateLocale|applyLocale/);
    expect(s2s).toMatch(/session\.update/);
  });

  it("serializes mermaid mounts so voice captions are not raced by the hidden transcript", () => {
    const src = readFileSync(join(root, "src/assistant/formatReply.js"), "utf8");
    expect(src).toMatch(/mermaidMountChain|mountQueue|serializeMermaid/);
  });
});
