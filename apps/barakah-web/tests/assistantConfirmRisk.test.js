import { describe, expect, it } from "vitest";
import { renderAssistantConfirmCard, writeRiskForIntent } from "../src/assistant/confirmCard.js";

const esc = {
  escapeHtml: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"),
  escapeAttr: (s) => String(s).replace(/"/g, "&quot;"),
};

describe("writeRiskForIntent", () => {
  it.each([
    ["txn_add", "low"],
    ["category_add", "low"],
    ["zakat_asset_add", "low"],
    ["year_add", "low"],
    ["backup_download", "low"],
    ["export_trigger", "low"],
    ["txn_edit", "medium"],
    ["fx_set", "medium"],
    ["fx_fetch", "medium"],
    ["fx_freeze", "medium"],
    ["zakat_asset_edit", "medium"],
    ["bring_from_prior", "medium"],
    ["invest_target_set", "medium"],
    ["year_switch", "medium"],
    ["invite_create", "medium"],
    ["access_approve", "medium"],
    ["access_deny", "medium"],
    ["txn_delete", "high"],
    ["category_remove", "high"],
    ["year_delete", "high"],
    ["zakat_asset_delete", "high"],
    ["member_remove", "high"],
    ["member_set_role", "high"],
    ["member_revoke_sessions", "high"],
    ["reset_ledger", "high"],
    ["restore_backup", "high"],
  ])("%s is %s risk", (action, level) => {
    expect(writeRiskForIntent({ action }).level).toBe(level);
  });

  it("treats unknown actions as medium so nothing looks safer than it is", () => {
    expect(writeRiskForIntent({ action: "something_new" }).level).toBe("medium");
    expect(writeRiskForIntent(null).level).toBe("medium");
  });
});

describe("confirm card risk badge", () => {
  const draft = (action) => ({
    id: "d1",
    checksum: "c1",
    intent: { action },
    details: { title: "Change", rows: [{ label: "Amount", value: "$5" }] },
  });

  it.each([
    ["txn_add", "low", "Low risk"],
    ["txn_edit", "medium", "Medium risk"],
    ["txn_delete", "high", "High risk"],
  ])("%s card shows a %s badge", (action, level, label) => {
    const html = renderAssistantConfirmCard(draft(action), esc);
    expect(html).toContain(`assistant-confirm-card--risk-${level}`);
    expect(html).toContain(`data-assistant-risk="${level}"`);
    expect(html).toContain(label);
  });

  it("high risk confirm button is styled as danger", () => {
    const html = renderAssistantConfirmCard(draft("reset_ledger"), esc);
    expect(html).toMatch(/data-assistant-confirm="1"[^>]*class="[^"]*danger|class="[^"]*danger[^"]*"[^>]*data-assistant-confirm="1"/);
  });
});
