import { describe, expect, it } from "vitest";
import {
  ASSISTANT_POLICY_CONSTRAINTS,
  CHAT_VOICE_LOCALES,
  DEFAULT_ASSISTANT_POLICY,
} from "../lib/assistant/policy.js";
import { renderAssistantSiteControls } from "../src/assistant/siteControlsUi.js";

/** Every page of the assistant's rules, one after the other. */
const PARTS = ["features", "permissions", "emails"];
const everyPage = (policy, people, opts) => PARTS.map((part) => renderAssistantSiteControls(policy, people, { ...opts, part })).join("");

function miniEsc(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const members = [
  { id: "m1", name: "Owner", email: "o@x.com", role: "owner" },
  { id: "e1", name: "Editor", email: "e@x.com", role: "editor" },
];

describe("renderAssistantSiteControls", () => {
  it("never shows a household the Barakah admin's settings: services, models, voices or the pause", () => {
    const html = everyPage({ ...DEFAULT_ASSISTANT_POLICY, chatClaudeModel: "claude-next" }, members, { escapeHtml: miniEsc, escapeAttr: miniEsc });
    for (const key of ["chatProvider", "chatLlmModel", "chatClaudeModel", "chatFallbackEnabled", "voiceSttModel", "voiceTtsVoiceId", "voiceRealtimeModel", "incidentMode", "maintenanceMode", "incidentMessage", "maintenanceMessage"]) {
      expect(html).not.toContain(`"${key}"`);
    }
    expect(html).not.toMatch(/API_KEY|Test connections/);
  });

  it("offers a household owner only the family's own options; the main features, limits and languages are the Barakah admin's", () => {
    const html = everyPage(DEFAULT_ASSISTANT_POLICY, members, { escapeHtml: miniEsc, escapeAttr: miniEsc });
    expect(html).toContain('data-assistant-site-controls="1"');
    expect(html).toContain("The Barakah admin decides which assistant features your household has");
    for (const key of ["enableAssistant", "enableChatLlm", "enableVoicePtt", "enableVoiceS2s"]) expect(html).not.toContain(`data-assistant-toggle="${key}"`);
    for (const key of ["enableLiveReplyInbox", "chatShowSuggestions", "chatOfferLiveAgent"]) expect(html).toContain(`data-assistant-toggle="${key}"`);
    expect(html).not.toContain("data-assistant-quota");
    expect(html).not.toContain("data-assistant-locale");
    expect(html).not.toMatch(/PTT|S2S|LLM/);
    expect(html).toMatch(/class="s-save" hidden/);
    expect(ASSISTANT_POLICY_CONSTRAINTS).toBeTruthy();
    expect(CHAT_VOICE_LOCALES.length).toBeGreaterThan(0);
  });

  it("renders permission matrix for roles and caps", () => {
    const html = everyPage(DEFAULT_ASSISTANT_POLICY, members, {
      escapeHtml: miniEsc,
      escapeAttr: miniEsc,
    });
    expect(html).toContain('data-assistant-perm-matrix="1"');
    expect(html).toContain('data-assistant-role="editor"');
    expect(html).toContain('data-assistant-cap="ask"');
    expect(html).toContain('data-assistant-cap="ledgerOps"');
    expect(html).toContain('data-assistant-cap="ownerAdmin"');
  });

  it("disables ownerAdmin for non-owner roles and excludes it from override caps", () => {
    const html = everyPage(DEFAULT_ASSISTANT_POLICY, members, {
      escapeHtml: miniEsc,
      escapeAttr: miniEsc,
    });
    expect(html).toMatch(
      /data-assistant-perm-matrix="1"[^>]*data-assistant-role="editor"[^>]*data-assistant-cap="ownerAdmin"[^>]*disabled/
    );
    expect(html).not.toContain('data-assistant-override-cap="ownerAdmin"');
  });

  it("renders the email alerts, and no pause switch", () => {
    const html = everyPage(DEFAULT_ASSISTANT_POLICY, members, { escapeHtml: miniEsc, escapeAttr: miniEsc });
    expect(html).toContain('data-assistant-alert="alertEmailLiveAgent"');
    expect(html).not.toContain("data-assistant-lockdown");
  });

  it("renders per-member override editor", () => {
    const html = everyPage(DEFAULT_ASSISTANT_POLICY, members, {
      escapeHtml: miniEsc,
      escapeAttr: miniEsc,
    });
    expect(html).toContain('data-assistant-override-member="1"');
    expect(html).toContain('value="e1"');
    expect(html).toContain('data-assistant-override-cap="add"');
  });
});
describe("what a household owner's save carries", () => {
  it("carries only the family's own options", async () => {
    const { assistantPolicyPatchFromDom } = await import("../src/assistant/siteControlsUi.js");
    const html = renderAssistantSiteControls(DEFAULT_ASSISTANT_POLICY, members, { part: "features", escapeHtml: miniEsc, escapeAttr: miniEsc });
    // A small stand-in for the page: each <input> becomes an element with its attributes.
    const inputs = [...html.matchAll(/<input\b([^>]*)>/g)].map(([, attrs]) => {
      const named = Object.fromEntries([...attrs.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(([, k, v]) => [k, v ?? ""]));
      return { getAttribute: (k) => named[k] ?? null, checked: "checked" in named, disabled: "disabled" in named, value: named.value ?? "" };
    });
    const panel = {
      getAttribute: () => null,
      querySelector: () => null,
      querySelectorAll: (sel) => {
        const attr = sel.match(/^\[([\w-]+)\]$/)?.[1];
        return attr ? inputs.filter((el) => el.getAttribute(attr) !== null) : [];
      },
    };
    const patch = assistantPolicyPatchFromDom(panel);
    expect(Object.keys(patch).sort()).toEqual(["chatOfferLiveAgent", "chatShowSuggestions", "enableLiveReplyInbox"]);
  });
});
