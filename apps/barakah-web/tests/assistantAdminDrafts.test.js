import { describe, expect, it } from "vitest";
import { sql } from "../lib/db.js";
import { emptyYear } from "../src/seed.js";
import {
  confirmAssistantAdminDraft,
  proposeAssistantAdminDraft,
} from "../lib/assistant/draftFlow.js";
import { createDraft } from "../lib/assistant/drafts.js";
import { canConfirmAdminIntent } from "../lib/assistant/adminTools.js";
import { effectiveAssistantCaps } from "../lib/assistant/permissions.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { putLedger, savedLedger } from "./helpers/ledger.js";

function backupLedgerMarker() {
  return {
    activeYear: "2026",
    years: {
      "2026": {
        ...emptyYear(2026),
        items: [{ id: "restore-marker", label: "Restored", amount: 1, category: "other" }],
      },
    },
    customCategories: { expense: [], income: [], invest: [], fixed: [], zakat: [] },
    audit: [],
  };
}

describe("owner-admin draft permissions", () => {
  const policy = DEFAULT_ASSISTANT_POLICY;

  it("editor cannot confirm admin intents (invite_create)", () => {
    const caps = effectiveAssistantCaps({ id: "ed1", role: "editor" }, policy);
    expect(canConfirmAdminIntent(caps, "invite_create")).toBe(false);
  });

  it("owner has ownerAdmin for admin intents", () => {
    const caps = effectiveAssistantCaps({ id: "ow1", role: "owner" }, policy);
    expect(canConfirmAdminIntent(caps, "invite_create")).toBe(true);
    expect(canConfirmAdminIntent(caps, "restore_backup")).toBe(true);
  });
});

describe("assistant admin draft confirm flow", () => {
  const policy = DEFAULT_ASSISTANT_POLICY;

  it("editor propose and confirm invite_create returns 403", async () => {
    await sql(
      `insert into household_members (id, email, name, password_hash, role)
       values ($1, $2, $3, $4, $5)
       on conflict (id) do update set role = excluded.role`,
      ["ed-admin", "ed-admin@test.local", "Editor", "x", "editor"]
    );
    const editor = { id: "ed-admin", role: "editor", email: "ed-admin@test.local", name: "Editor" };
    const intent = {
      action: "invite_create",
      payload: { email: "guest@example.com", name: "Guest", role: "viewer" },
    };
    const proposed = await proposeAssistantAdminDraft({ member: editor, policy, intent });
    expect(proposed.ok).toBe(false);
    expect(proposed.status).toBe(403);

    await sql(
      `insert into household_members (id, email, name, password_hash, role)
       values ($1, $2, $3, $4, $5)
       on conflict (id) do update set role = excluded.role`,
      ["ow-admin", "ow-admin@test.local", "Owner", "x", "owner"]
    );
    const owner = { id: "ow-admin", role: "owner", email: "ow-admin@test.local", name: "Owner" };
    const ownerProposed = await proposeAssistantAdminDraft({ member: owner, policy, intent });
    expect(ownerProposed.ok).toBe(true);

    const editorDraft = await createDraft({
      memberId: editor.id,
      intent,
    });
    const denied = await confirmAssistantAdminDraft({
      member: editor,
      policy,
      id: editorDraft.id,
      checksum: editorDraft.checksum,
    });
    expect(denied.ok).toBe(false);
    expect(denied.status).toBe(403);
  });

  it("owner restore_backup without typed RESTORE returns 400; with RESTORE persists ledger", async () => {
    const owner = { id: "ow-admin", role: "owner", email: "ow-admin@test.local", name: "Owner" };
    const backup = backupLedgerMarker();
    await putLedger({ activeYear: "2026", years: { "2026": emptyYear(2026) }, audit: [] });

    const proposed = await proposeAssistantAdminDraft({
      member: owner,
      policy,
      intent: { action: "restore_backup", payload: { ledger: backup } },
    });
    expect(proposed.ok).toBe(true);

    const missingTyped = await confirmAssistantAdminDraft({
      member: owner,
      policy,
      id: proposed.draft.id,
      checksum: proposed.draft.checksum,
    });
    expect(missingTyped.ok).toBe(false);
    expect(missingTyped.status).toBe(400);

    const proposed2 = await proposeAssistantAdminDraft({
      member: owner,
      policy,
      intent: { action: "restore_backup", payload: { ledger: backup } },
    });
    const confirmed = await confirmAssistantAdminDraft({
      member: owner,
      policy,
      id: proposed2.draft.id,
      checksum: proposed2.draft.checksum,
      typedConfirm: "RESTORE",
    });
    expect(confirmed.ok).toBe(true);

    const saved = await savedLedger();
    expect(saved.years["2026"].items.some((i) => i.label === "Restored")).toBe(true);
  });
});