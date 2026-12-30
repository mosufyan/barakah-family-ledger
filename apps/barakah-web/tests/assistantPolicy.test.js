// tests/assistantPolicy.test.js
import { describe, expect, it } from "vitest";
import {
  DEFAULT_ASSISTANT_POLICY,
  sanitizeAssistantPolicy,
  publicAssistantStatus,
  siteLockdownBanner,
} from "../lib/assistant/policy.js";

describe("assistant policy", () => {
  it("defaults disable voice and LLM until owner enables", () => {
    expect(DEFAULT_ASSISTANT_POLICY.enableAssistant).toBe(true);
    expect(DEFAULT_ASSISTANT_POLICY.enableChatLlm).toBe(false);
    expect(DEFAULT_ASSISTANT_POLICY.enableVoicePtt).toBe(false);
    expect(DEFAULT_ASSISTANT_POLICY.enableVoiceS2s).toBe(false);
    expect(DEFAULT_ASSISTANT_POLICY.chatMaxQuestionsPerMember).toBe(40);
  });

  it("defaults escalate off for owners; on for viewers and editors", () => {
    expect(DEFAULT_ASSISTANT_POLICY.roleDefaults.owner.escalate).toBe(false);
    expect(DEFAULT_ASSISTANT_POLICY.roleDefaults.editor.escalate).toBe(true);
    expect(DEFAULT_ASSISTANT_POLICY.roleDefaults.viewer.escalate).toBe(true);
  });

  it("clamps quotas and strips unsafe model ids", () => {
    const clean = sanitizeAssistantPolicy({
      chatMaxQuestionsPerMember: 9999,
      chatLlmModel: "grok-4.3; DROP TABLE",
      roleDefaults: { editor: { canDelete: true } },
    });
    expect(clean.chatMaxQuestionsPerMember).toBeLessThanOrEqual(200);
    expect(clean.chatLlmModel).toMatch(/^[a-zA-Z0-9._-]{0,64}$/);
    expect(clean.roleDefaults.editor.delete).toBe(true);
    expect(clean.roleDefaults.editor.canDelete).toBeUndefined();
  });

  it("never grants ownerAdmin to editor, viewer, or memberOverrides", () => {
    const clean = sanitizeAssistantPolicy({
      roleDefaults: {
        editor: { ownerAdmin: true, add: true },
        viewer: { ownerAdmin: true },
        owner: { ownerAdmin: false },
      },
      memberOverrides: {
        member_ab12: { ownerAdmin: true, delete: true },
      },
    });
    expect(clean.roleDefaults.owner.ownerAdmin).toBe(true);
    expect(clean.roleDefaults.editor.ownerAdmin).toBe(false);
    expect(clean.roleDefaults.viewer.ownerAdmin).toBe(false);
    expect(clean.memberOverrides.member_ab12.ownerAdmin).toBeUndefined();
    expect(clean.memberOverrides.member_ab12.delete).toBe(true);
  });

  it("memberOverrides stay sparse and keep explicit false revokes", () => {
    const clean = sanitizeAssistantPolicy({
      memberOverrides: {
        member_e1: { add: false },
        member_e2: { ownerAdmin: true, delete: true },
      },
    });
    expect(clean.memberOverrides.member_e1).toEqual({ add: false });
    expect(clean.memberOverrides.member_e2).toEqual({ delete: true });
    expect(clean.memberOverrides.member_e2.ownerAdmin).toBeUndefined();
  });

  it("maps can* aliases to canonical cap keys only on output", () => {
    const clean = sanitizeAssistantPolicy({
      roleDefaults: { editor: { canAdd: true, canDelete: false } },
    });
    expect(clean.roleDefaults.editor.add).toBe(true);
    expect(clean.roleDefaults.editor.delete).toBe(false);
    expect(clean.roleDefaults.editor.canAdd).toBeUndefined();
    expect(clean.roleDefaults.editor.canDelete).toBeUndefined();
  });

  it("public status omits model ids and alert internals", () => {
    const status = publicAssistantStatus(DEFAULT_ASSISTANT_POLICY);
    expect(status.enableAssistant).toBe(true);
    expect(status.chatLlmModel).toBeUndefined();
    expect(status.alertEmailLiveAgent).toBeUndefined();
  });

  it("siteLockdownBanner prefers incident over maintenance", () => {
    expect(siteLockdownBanner(DEFAULT_ASSISTANT_POLICY).active).toBe(false);
    const maintenance = siteLockdownBanner({
      ...DEFAULT_ASSISTANT_POLICY,
      maintenanceMode: true,
      maintenanceMessage: "Ledger tune-up tonight.",
    });
    expect(maintenance).toMatchObject({
      active: true,
      kind: "maintenance",
      label: "Being looked after",
      message: "Ledger tune-up tonight.",
    });
    const incident = siteLockdownBanner({
      ...DEFAULT_ASSISTANT_POLICY,
      incidentMode: true,
      maintenanceMode: true,
      incidentMessage: "Security review in progress.",
      maintenanceMessage: "ignored while incident is on",
    });
    expect(incident).toMatchObject({
      active: true,
      kind: "incident",
      label: "Something is being fixed",
      message: "Security review in progress.",
      maintenanceMode: true,
    });
  });
});