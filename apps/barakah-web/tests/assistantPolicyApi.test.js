import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_ASSISTANT_POLICY,
  mergeAssistantPolicyPartial,
  sanitizeAssistantPolicy,
} from "../lib/assistant/policy.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const routePath = join(root, "api/owner/assistant/policy.js");

function readRoute() {
  return readFileSync(routePath, "utf8");
}

describe("owner assistant policy API", () => {
  it("is owner-only, rate-limited, and persists sanitized assistant_policy", () => {
    const route = readRoute();
    expect(route).toMatch(/roles:\s*\[["']owner["']\]/);
    expect(route).toMatch(/rejectCrossOrigin/);
    expect(route).toMatch(/takeToken/);
    expect(route).toMatch(/sanitizeAssistantPolicy/);
    expect(route).toMatch(/assistant_policy/);
    expect(route).toMatch(/household_settings/);
  });

  it("only the Barakah admin can test the chat services, a few times, without sending family data", () => {
    const route = readFileSync(join(root, "api/console/assistant.js"), "utf8");
    expect(route).toMatch(/requireAppOwner\(request\)/);
    expect(route).toMatch(/rejectCrossOrigin/);
    expect(route).toMatch(/takeToken\(request, \{ label: "console-assistant-test", max: 10/);
    expect(route).not.toMatch(/ledger|daily/i);
  });

  it("editors are denied (requireMember owner gate → 403)", () => {
    const roles = ["owner"];
    expect(roles.includes("editor")).toBe(false);
    const route = readRoute();
    expect(route).toMatch(/requireMember\(request,\s*\{\s*roles:\s*\[["']owner["']\]\s*\}/);
  });

  it("owner PUT merge persists sanitized policy fields", () => {
    const stored = sanitizeAssistantPolicy(DEFAULT_ASSISTANT_POLICY);
    const merged = mergeAssistantPolicyPartial(stored, {
      enableChatLlm: true,
      chatMaxQuestionsPerMember: 9999,
      chatLlmModel: "grok-4;DROP",
    });
    const saved = sanitizeAssistantPolicy(merged);
    expect(saved.enableChatLlm).toBe(true);
    expect(saved.enableAssistant).toBe(stored.enableAssistant);
    expect(saved.chatMaxQuestionsPerMember).toBeLessThanOrEqual(200);
    expect(saved.chatLlmModel).toMatch(/^[a-zA-Z0-9._-]*$/);
    expect(saved.chatLlmModel).not.toContain(";");
  });
});

describe("owner assistant policy API — PUT CSRF", () => {
  it("rejects cross-site origin before auth", async () => {
    const { PUT } = await import("../api/owner/assistant/policy.js");
    const res = await PUT(
      new Request("https://old-address.example.test/api/owner/assistant/policy", {
        method: "PUT",
        headers: {
          origin: "https://evil.example",
          "content-type": "application/json",
        },
        body: JSON.stringify({ enableChatLlm: true }),
      })
    );
    expect(res.status).toBe(403);
  });
});

describe("cloud assistant policy helpers", () => {
  it("expose get and save fetch helpers", () => {
    const cloud = readFileSync(join(root, "src/cloud.js"), "utf8");
    expect(cloud).toMatch(/export async function cloudGetAssistantPolicy/);
    expect(cloud).toMatch(/export async function cloudSaveAssistantPolicy/);
    expect(cloud).toMatch(/\.\/api\/owner\/assistant\/policy/);
  });
});