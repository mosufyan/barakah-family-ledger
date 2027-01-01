import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import * as fx from "../src/fx.js";
import { sql } from "../lib/db.js";
import { confirmAssistantWriteDraft, proposeAssistantWriteDraft } from "../lib/assistant/draftFlow.js";
import { createDraft, loadDraft } from "../lib/assistant/drafts.js";
import {
  applyWriteIntent,
  canConfirmWriteIntent,
  validateWriteIntent,
} from "../lib/assistant/ledgerWrite.js";
import { effectiveAssistantCaps } from "../lib/assistant/permissions.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { emptyYear } from "../src/seed.js";
import { putLedger, savedLedger } from "./helpers/ledger.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function minimalLedger(overrides = {}) {
  return {
    activeYear: "2026",
    years: {
      "2026": {
        ...emptyYear(2026),
        items: [{ id: "txn1", label: "Tea", amount: 12, category: "other" }],
      },
    },
    customCategories: {
      expense: [{ id: "custom-pet", label: "Pet care", color: "#165456", icon: "✨", custom: true }],
      income: [],
      invest: [],
      fixed: [],
      zakat: [],
    },
    ...overrides,
  };
}

describe("write intent permissions", () => {
  const policy = DEFAULT_ASSISTANT_POLICY;

  it("editor with ledgerOps can confirm year_switch; viewer cannot", () => {
    const editorCaps = effectiveAssistantCaps({ id: "e1", role: "editor" }, policy);
    const viewerCaps = effectiveAssistantCaps({ id: "v1", role: "viewer" }, policy);
    expect(canConfirmWriteIntent(editorCaps, "year_switch")).toBe(true);
    expect(canConfirmWriteIntent(viewerCaps, "year_switch")).toBe(false);
    expect(canConfirmWriteIntent(viewerCaps, "fx_set")).toBe(false);
  });

  it("editor can confirm add, cannot confirm delete; owner can delete", () => {
    const editorCaps = effectiveAssistantCaps({ id: "e1", role: "editor" }, policy);
    const ownerCaps = effectiveAssistantCaps({ id: "o1", role: "owner" }, policy);
    expect(canConfirmWriteIntent(editorCaps, "txn_add")).toBe(true);
    expect(canConfirmWriteIntent(editorCaps, "txn_delete")).toBe(false);
    expect(canConfirmWriteIntent(ownerCaps, "txn_delete")).toBe(true);
  });

  it("category_remove rejects built-in catalog ids", () => {
    const ledger = minimalLedger();
    const builtin = validateWriteIntent(
      { action: "category_remove", payload: { type: "expense", id: "shopping" } },
      { ledger }
    );
    expect(builtin.ok).toBe(false);
    expect(builtin.error).toMatch(/you added|built-in/i);

    const custom = validateWriteIntent(
      { action: "category_remove", payload: { type: "expense", id: "custom-pet" } },
      { ledger }
    );
    expect(custom.ok).toBe(true);
  });
});

describe("applyWriteIntent ledger ops", () => {
  it("year_add starts empty, without the old fixed costs, and leaves them where they are", async () => {
    const ledger = minimalLedger({
      years: {
        "2026": { ...emptyYear(2026), indiaFixed: [{ id: "f1", label: "Rent", amount: 1000, category: "housing" }] },
      },
    });
    const applied = await applyWriteIntent(ledger, {
      action: "year_add",
      payload: { yearId: "2027" },
    });
    expect(applied.ok).toBe(true);
    expect(applied.ledger.years["2027"]).toBeTruthy();
    expect(applied.ledger.years["2027"].indiaFixed).toEqual([]);
    expect(applied.ledger.years["2026"].indiaFixed.map((i) => i.label)).toEqual(["Rent"]);
    expect(applied.ledger.activeYear).toBe("2027");
  });

  it("bring_from_prior clones selected lines without amounts by default", async () => {
    const ledger = minimalLedger({
      years: {
        "2025": {
          ...emptyYear(2025),
          items: [{ id: "old1", label: "Gym", amount: 50, category: "other" }],
        },
        "2026": { ...emptyYear(2026), items: [] },
      },
      activeYear: "2026",
    });
    const applied = await applyWriteIntent(ledger, {
      action: "bring_from_prior",
      yearId: "2026",
      kind: "expense",
      payload: { sourceYearId: "2025", lineIds: ["old1"] },
    });
    expect(applied.ok).toBe(true);
    const row = applied.ledger.years["2026"].items.find((i) => i.label === "Gym");
    expect(row).toBeTruthy();
    expect(row.amount).toBe(0);
    expect(row.id).not.toBe("old1");
  });

  it("fx_set rejected when year FX is frozen", () => {
    const ledger = minimalLedger({
      years: { "2026": { ...emptyYear(2026), fxFrozen: true, summary: { fxRate: 90 } } },
    });
    const v = validateWriteIntent(
      { action: "fx_set", yearId: "2026", payload: { fxRate: 95 } },
      { ledger }
    );
    expect(v.ok).toBe(false);
    expect(v.error).toMatch(/frozen/i);
  });

  it("invest_target_set updates monthly targets", async () => {
    const ledger = minimalLedger();
    const applied = await applyWriteIntent(ledger, {
      action: "invest_target_set",
      yearId: "2026",
      payload: { monthlyInvestInr: 5000, monthlyInvestUsd: 200 },
    });
    expect(applied.ok).toBe(true);
    expect(applied.ledger.years["2026"].monthlyInvestInr).toBe(5000);
    expect(applied.ledger.years["2026"].monthlyInvestUsd).toBe(200);
  });

  it("zakat_asset_add upserts manual asset", async () => {
    const ledger = minimalLedger();
    const applied = await applyWriteIntent(ledger, {
      action: "zakat_asset_add",
      yearId: "2026",
      payload: { category: "cash", amount: 1200, currency: "USD", country: "US", label: "Savings" },
    });
    expect(applied.ok).toBe(true);
    const assets = applied.ledger.years["2026"].zakatAssets;
    expect(assets.some((a) => a.category === "cash" && a.amount === 1200 && a.manual)).toBe(true);
  });

  it("year_delete validate rejects last year; apply removes year", async () => {
    const solo = minimalLedger();
    expect(
      validateWriteIntent({ action: "year_delete", payload: { yearId: "2026" } }, { ledger: solo }).ok
    ).toBe(false);

    const ledger = minimalLedger({
      years: {
        "2025": { ...emptyYear(2025), items: [] },
        "2026": minimalLedger().years["2026"],
      },
      activeYear: "2026",
    });
    const intent = { action: "year_delete", payload: { yearId: "2025" } };
    expect(validateWriteIntent(intent, { ledger }).ok).toBe(true);
    const applied = await applyWriteIntent(ledger, intent);
    expect(applied.ok).toBe(true);
    expect(applied.ledger.years["2025"]).toBeUndefined();
    expect(applied.ledger.activeYear).toBe("2026");
  });

  it("year_switch apply sets active year", async () => {
    const ledger = minimalLedger({
      years: {
        "2025": { ...emptyYear(2025), items: [] },
        "2026": minimalLedger().years["2026"],
      },
      activeYear: "2026",
    });
    const applied = await applyWriteIntent(ledger, {
      action: "year_switch",
      payload: { yearId: "2025" },
    });
    expect(applied.ok).toBe(true);
    expect(applied.ledger.activeYear).toBe("2025");
  });

  it("fx_freeze validate and apply toggles frozen flag", async () => {
    const ledger = minimalLedger();
    const intent = { action: "fx_freeze", yearId: "2026", payload: { frozen: true } };
    const validated = validateWriteIntent(intent, { ledger });
    expect(validated.ok).toBe(true);
    expect(validated.preview).toMatch(/freeze/i);
    const applied = await applyWriteIntent(ledger, intent);
    expect(applied.ok).toBe(true);
    expect(applied.ledger.years["2026"].fxFrozen).toBe(true);
  });

  it("fx_fetch rejects past year via canFetchLiveFx", () => {
    vi.spyOn(fx, "currentCalendarYearId").mockReturnValue("2026");
    try {
      const ledger = minimalLedger({
        years: { "2024": { ...emptyYear(2024) }, "2026": emptyYear(2026) },
        activeYear: "2024",
      });
      const result = validateWriteIntent(
        { action: "fx_fetch", yearId: "2024", payload: {} },
        { ledger }
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/this year or later/i);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("zakat_asset_edit and zakat_asset_delete validate and apply", async () => {
    const ledger = minimalLedger({
      years: {
        "2026": {
          ...emptyYear(2026),
          zakatAssets: [
            {
              id: "za1",
              category: "cash",
              label: "Petty cash",
              amount: 100,
              currency: "USD",
              country: "US",
              manual: true,
            },
          ],
        },
      },
    });
    const editIntent = {
      action: "zakat_asset_edit",
      yearId: "2026",
      payload: { id: "za1", category: "cash", amount: 250, label: "Petty cash" },
    };
    expect(validateWriteIntent(editIntent, { ledger }).ok).toBe(true);
    const edited = await applyWriteIntent(ledger, editIntent);
    expect(edited.ok).toBe(true);
    expect(edited.ledger.years["2026"].zakatAssets.find((a) => a.id === "za1").amount).toBe(250);

    const deleteIntent = {
      action: "zakat_asset_delete",
      yearId: "2026",
      payload: { id: "za1", category: "cash" },
    };
    expect(validateWriteIntent(deleteIntent, { ledger: edited.ledger }).ok).toBe(true);
    const deleted = await applyWriteIntent(edited.ledger, deleteIntent);
    expect(deleted.ok).toBe(true);
    expect(deleted.ledger.years["2026"].zakatAssets).toHaveLength(0);
  });
});

describe("editing something in zakat", () => {
  const FIELDS = { label: ["Deposit", "Savings"], currency: ["INR", "USD"], country: ["IN", "US"], notes: ["", "Joint"], counts: [null, 0, 30, 100] };
  const random = (list) => list[Math.floor(Math.random() * list.length)];

  it("keeps everything the edit does not mention, 1,000 random times", async () => {
    for (let round = 0; round < 1000; round++) {
      const row = { id: "za1", category: "cash", amount: 100, manual: true };
      const payload = { id: "za1", category: "cash", amount: 250 };
      for (const [name, values] of Object.entries(FIELDS)) {
        row[name] = random(values);
        if (Math.random() < 0.4) payload[name] = random(values);
      }
      const ledger = minimalLedger({ years: { 2026: { ...emptyYear(2026), zakatAssets: [row] } } });
      const edited = await applyWriteIntent(ledger, { action: "zakat_asset_edit", yearId: "2026", payload });
      const [after] = edited.ledger.years["2026"].zakatAssets;
      expect(after.amount).toBe(250);
      for (const name of Object.keys(FIELDS)) expect(after[name], `${name} ${JSON.stringify(payload)}`).toBe(name in payload ? payload[name] : row[name]);
    }
  });

  it("keeps gold's weight until a new amount is given", async () => {
    const row = { id: "g1", category: "gold", label: "Gold", amount: 9350, currency: "USD", country: "US", grams: 120, karat: "22", liveRatePerGram: 85, manual: true };
    const edit = async (payload) =>
      (await applyWriteIntent(minimalLedger({ years: { 2026: { ...emptyYear(2026), zakatAssets: [row] } } }), { action: "zakat_asset_edit", yearId: "2026", payload: { id: "g1", category: "gold", ...payload } })).ledger.years["2026"].zakatAssets[0];
    expect(await edit({ amount: 9350, notes: "At home" })).toMatchObject({ grams: 120, karat: "22", liveRatePerGram: 85, notes: "At home" });
    expect(await edit({ amount: 5000 })).toMatchObject({ amount: 5000, grams: 0 });
  });
});

describe("applyWriteIntent", () => {
  it("adds a transaction with model normalizers", async () => {
    const ledger = minimalLedger();
    const applied = await applyWriteIntent(ledger, {
      action: "txn_add",
      kind: "expense",
      yearId: "2026",
      payload: { label: "  Milk  ", amount: 45, category: "shopping" },
    });
    expect(applied.ok).toBe(true);
    const items = applied.ledger.years["2026"].items;
    expect(items.some((i) => i.label === "Milk" && i.amount === 45 && i.category === "shopping")).toBe(
      true
    );
  });
});

describe("assistant draft confirm flow", () => {
  const policy = DEFAULT_ASSISTANT_POLICY;

  it("editor confirm add persists ledger; editor delete is denied", async () => {
    const base = minimalLedger();
    await putLedger(base);
    await sql(
      `insert into household_members (id, email, name, password_hash, role)
       values ($1, $2, $3, $4, $5)
       on conflict (id) do update set role = excluded.role`,
      ["ed-write", "ed-write@test.local", "Editor", "x", "editor"]
    );

    const editor = { id: "ed-write", role: "editor" };
    const proposed = await proposeAssistantWriteDraft({
      member: editor,
      policy,
      intent: {
        action: "txn_add",
        kind: "expense",
        yearId: "2026",
        payload: { label: "Bread", amount: 20, category: "other" },
      },
    });
    expect(proposed.ok).toBe(true);

    const confirmed = await confirmAssistantWriteDraft({
      member: editor,
      policy,
      id: proposed.draft.id,
      checksum: proposed.draft.checksum,
    });
    expect(confirmed.ok).toBe(true);

    const saved = await savedLedger();
    expect(saved.years["2026"].items.some((i) => i.label === "Bread")).toBe(true);

    const yearDraft = await proposeAssistantWriteDraft({
      member: editor,
      policy,
      intent: { action: "year_switch", payload: { yearId: "2026" } },
    });
    expect(yearDraft.ok).toBe(true);

    const delDraft = await createDraft({
      memberId: editor.id,
      intent: {
        action: "txn_delete",
        kind: "expense",
        payload: { id: "txn1" },
      },
    });
    const denied = await confirmAssistantWriteDraft({
      member: editor,
      policy,
      id: delDraft.id,
      checksum: delDraft.checksum,
    });
    expect(denied.ok).toBe(false);
    expect(denied.status).toBe(403);
  });

  it("keeps draft after failed save so confirm can be retried", async () => {
    const base = minimalLedger();
    await putLedger(base);
    await sql(
      `insert into household_members (id, email, name, password_hash, role)
       values ($1, $2, $3, $4, $5)
       on conflict (id) do update set role = excluded.role`,
      ["ed-retry", "ed-retry@test.local", "Editor", "x", "editor"]
    );
    const editor = { id: "ed-retry", role: "editor" };
    const proposed = await proposeAssistantWriteDraft({
      member: editor,
      policy,
      intent: {
        action: "txn_add",
        kind: "expense",
        yearId: "2026",
        payload: { label: "Retry", amount: 1, category: "other" },
      },
    });
    expect(proposed.ok).toBe(true);

    const conflict = await confirmAssistantWriteDraft({
      member: editor,
      policy,
      id: proposed.draft.id,
      checksum: proposed.draft.checksum,
      expectedUpdatedAt: "1970-01-01T00:00:00.000Z",
    });
    expect(conflict.ok).toBe(false);
    expect(conflict.conflict).toBe(true);

    const still = await loadDraft({ id: proposed.draft.id, memberId: editor.id });
    expect(still.ok).toBe(true);
  });

  it("viewer proposeAssistantWriteDraft for ledger-op intent returns 403", async () => {
    await sql(
      `insert into household_members (id, email, name, password_hash, role)
       values ($1, $2, $3, $4, $5)
       on conflict (id) do update set role = excluded.role`,
      ["vw-ledger", "vw-ledger@test.local", "Viewer", "x", "viewer"]
    );
    const viewer = { id: "vw-ledger", role: "viewer" };
    const proposed = await proposeAssistantWriteDraft({
      member: viewer,
      policy,
      intent: { action: "fx_freeze", yearId: "2026", payload: { frozen: true } },
    });
    expect(proposed.ok).toBe(false);
    expect(proposed.status).toBe(403);
  });
});

describe("assistant draft API routes", () => {
  it("draft routes use CSRF, rate limits, and draft flow helpers", () => {
    const propose = readFileSync(join(root, "api/assistant/draft.js"), "utf8");
    const confirm = readFileSync(join(root, "api/assistant/draft/confirm.js"), "utf8");
    const cancel = readFileSync(join(root, "api/assistant/draft/cancel.js"), "utf8");
    expect(propose).toMatch(/rejectCrossOrigin/);
    expect(propose).toMatch(/proposeAssistantWriteDraft/);
    expect(confirm).toMatch(/confirmAssistantWriteDraft/);
    expect(confirm).toMatch(/expectedUpdatedAt/);
    expect(confirm).toMatch(/assistantFollowUpSuggestions/);
    expect(confirm).toMatch(/writeStage:\s*["']applied["']/);
    expect(cancel).toMatch(/cancelDraft/);
    expect(cancel).toMatch(/assistantFollowUpSuggestions/);
    expect(cancel).toMatch(/writeStage:\s*["']cancelled["']/);
  });
});