import { describe, expect, it } from "vitest";
import { sql } from "../lib/db.js";
import {
  claimDraft,
  createDraft,
  consumeDraft,
  reinsertDraft,
} from "../lib/assistant/drafts.js";
import { appendAssistantAudit } from "../lib/assistant/audit.js";
import { open, openText } from "../lib/dataCrypto.js";

describe("assistant drafts", () => {
  it("create then consume returns intent and deletes draft", async () => {
    const intent = { action: "txn_add", payload: { desc: "milk" } };
    const draft = await createDraft({
      memberId: "m1",
      intent,
      ttlMs: 600_000,
    });
    expect(draft.id).toMatch(/^[a-f0-9]{32}$/);
    expect(draft.checksum).toMatch(/^[a-f0-9]{64}$/);
    expect(draft.intent).toEqual(intent);
    expect(new Date(draft.expiresAt).getTime()).toBeGreaterThan(Date.now());

    const consumed = await consumeDraft({
      id: draft.id,
      checksum: draft.checksum,
      memberId: "m1",
    });
    expect(consumed.ok).toBe(true);
    expect(consumed.intent).toEqual(intent);

    const again = await consumeDraft({
      id: draft.id,
      checksum: draft.checksum,
      memberId: "m1",
    });
    expect(again.ok).toBe(false);
    expect(again.reason).toBe("not_found");
  });

  it("rejects mismatched checksum", async () => {
    const draft = await createDraft({
      memberId: "m2",
      intent: { action: "txn_edit", payload: {} },
      ttlMs: 600_000,
    });
    const result = await consumeDraft({
      id: draft.id,
      checksum: "0".repeat(64),
      memberId: "m2",
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("checksum_mismatch");
  });

  it("rejects expired drafts", async () => {
    const draft = await createDraft({
      memberId: "m3",
      intent: { action: "txn_delete", payload: {} },
      ttlMs: 600_000,
    });
    await sql(
      `update assistant_drafts set expires_at = now() - interval '1 minute' where id = $1`,
      [draft.id]
    );
    const result = await consumeDraft({
      id: draft.id,
      checksum: draft.checksum,
      memberId: "m3",
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("expired");
  });

  it("reset_ledger requires typed RESET", async () => {
    const draft = await createDraft({
      memberId: "owner1",
      intent: { action: "reset_ledger" },
      ttlMs: 600_000,
    });
    const missing = await consumeDraft({
      id: draft.id,
      checksum: draft.checksum,
      memberId: "owner1",
    });
    expect(missing.ok).toBe(false);
    expect(missing.reason).toBe("typed_confirm_required");

    const wrong = await consumeDraft({
      id: draft.id,
      checksum: draft.checksum,
      memberId: "owner1",
      typedConfirm: "CONFIRM",
    });
    expect(wrong.ok).toBe(false);
    expect(wrong.reason).toBe("typed_confirm_invalid");

    const ok = await consumeDraft({
      id: draft.id,
      checksum: draft.checksum,
      memberId: "owner1",
      typedConfirm: "RESET",
    });
    expect(ok.ok).toBe(true);
    expect(ok.intent.action).toBe("reset_ledger");
  });

  it("restore_backup requires typed RESTORE", async () => {
    const draft = await createDraft({
      memberId: "owner1",
      intent: { action: "restore_backup", backupId: "b1" },
      ttlMs: 600_000,
    });
    const missing = await consumeDraft({
      id: draft.id,
      checksum: draft.checksum,
      memberId: "owner1",
    });
    expect(missing.ok).toBe(false);
    expect(missing.reason).toBe("typed_confirm_required");

    const ok = await consumeDraft({
      id: draft.id,
      checksum: draft.checksum,
      memberId: "owner1",
      typedConfirm: "RESTORE",
    });
    expect(ok.ok).toBe(true);
  });

  it("member_remove requires typed CONFIRM", async () => {
    const draft = await createDraft({
      memberId: "owner1",
      intent: { action: "member_remove", memberId: "e1" },
      ttlMs: 600_000,
    });
    const missing = await consumeDraft({
      id: draft.id,
      checksum: draft.checksum,
      memberId: "owner1",
    });
    expect(missing.ok).toBe(false);
    expect(missing.reason).toBe("typed_confirm_required");

    const ok = await consumeDraft({
      id: draft.id,
      checksum: draft.checksum,
      memberId: "owner1",
      typedConfirm: "CONFIRM",
    });
    expect(ok.ok).toBe(true);
  });

  it("claimDraft atomically consumes; second claim loses race", async () => {
    const draft = await createDraft({
      memberId: "race1",
      intent: { action: "txn_add", payload: {} },
      ttlMs: 600_000,
    });
    const first = await claimDraft({
      id: draft.id,
      checksum: draft.checksum,
      memberId: "race1",
    });
    expect(first.ok).toBe(true);
    expect(first.intent.action).toBe("txn_add");
    const second = await claimDraft({
      id: draft.id,
      checksum: draft.checksum,
      memberId: "race1",
    });
    expect(second.ok).toBe(false);
    expect(second.reason).toBe("not_found");
  });

  it("reinsertDraft restores a claimed draft", async () => {
    const draft = await createDraft({
      memberId: "re1",
      intent: { action: "year_switch", payload: { yearId: "2026" } },
      ttlMs: 600_000,
    });
    const claimed = await claimDraft({
      id: draft.id,
      checksum: draft.checksum,
      memberId: "re1",
    });
    expect(claimed.ok).toBe(true);
    await reinsertDraft({
      id: draft.id,
      memberId: "re1",
      checksum: draft.checksum,
      intent: claimed.intent,
      expiresAt: claimed.expiresAt,
    });
    const again = await claimDraft({
      id: draft.id,
      checksum: draft.checksum,
      memberId: "re1",
    });
    expect(again.ok).toBe(true);
  });
});

describe("assistant audit", () => {
  it("appendAssistantAudit persists a row", async () => {
    const row = await appendAssistantAudit({
      memberId: "m-audit",
      action: "draft_confirmed",
      summary: "Confirmed txn add",
      meta: { draftId: "d1" },
    });
    expect(row.id).toBeGreaterThan(0);

    const rows = await sql(
      `select member_id, action, summary, meta from assistant_audit where id = $1`,
      [row.id]
    );
    expect(rows[0].member_id).toBe("m-audit");
    expect(rows[0].action).toBe("draft_confirmed");
    expect(JSON.stringify(rows)).not.toContain("Confirmed txn add");
    expect(openText("audit:m-audit", rows[0].summary)).toBe("Confirmed txn add");
    expect(open("audit:m-audit", rows[0].meta)).toEqual({ draftId: "d1" });
  });
});